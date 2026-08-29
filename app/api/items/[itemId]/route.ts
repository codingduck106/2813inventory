import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { updateItemSchema } from "@/lib/types";
import { isItemLowStock, sendLowStockEmail } from "@/lib/alerts";

export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ itemId: string }>;
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const { itemId } = await params;
  const body = await req.json().catch(() => null);
  const parsed = updateItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const data = parsed.data;

  const existing = await prisma.item.findUnique({ where: { itemId } });
  if (!existing) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }

  if (data.subteamId && data.subteamId !== existing.subteamId) {
    const subteam = await prisma.subteam.findUnique({ where: { id: data.subteamId } });
    if (!subteam) {
      return NextResponse.json({ error: `Unknown subteam "${data.subteamId}"` }, { status: 400 });
    }
  }

  const wasLow = isItemLowStock(existing);

  const updated = await prisma.item.update({
    where: { itemId },
    data: {
      name: data.name ?? undefined,
      subteamId: data.subteamId ?? undefined,
      category: data.category ?? undefined,
      quantity: data.quantity !== undefined ? data.quantity : undefined,
      lowStockThreshold: data.lowStockThreshold !== undefined ? data.lowStockThreshold : undefined,
      bulkStatus: data.bulkStatus !== undefined ? data.bulkStatus : undefined,
      location: data.location !== undefined ? data.location : undefined,
      notes: data.notes !== undefined ? data.notes : undefined,
      lastUpdatedBy: data.updatedBy,
      // Reset the alert cooldown once an item climbs back out of low stock,
      // so the next dip triggers a fresh alert instead of staying silent.
      lastAlertSentAt: wasLow && !isItemLowStock({ ...existing, ...data }) ? null : undefined,
    },
    include: { subteam: true },
  });

  await prisma.log.create({
    data: {
      itemId: updated.itemId,
      itemName: updated.name,
      qtyOrAvailability:
        updated.inventoryType === "COUNTABLE" ? String(updated.quantity) : String(updated.bulkStatus),
      inventoryType: updated.inventoryType,
      action: "UPDATED",
      lowStockThreshold: updated.lowStockThreshold,
      subteamId: updated.subteamId,
      updatedBy: data.updatedBy,
    },
  });

  const nowLow = isItemLowStock(updated);
  if (nowLow && !updated.lastAlertSentAt) {
    const result = await sendLowStockEmail(updated);
    if (result.sent) {
      await prisma.item.update({ where: { id: updated.id }, data: { lastAlertSentAt: new Date() } });
      await prisma.log.create({
        data: {
          itemId: updated.itemId,
          itemName: updated.name,
          qtyOrAvailability:
            updated.inventoryType === "COUNTABLE" ? String(updated.quantity) : String(updated.bulkStatus),
          inventoryType: updated.inventoryType,
          action: "ALERT_SENT",
          lowStockThreshold: updated.lowStockThreshold,
          subteamId: updated.subteamId,
          updatedBy: "system",
        },
      });
    }
  }

  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const { itemId } = await params;
  const { searchParams } = new URL(req.url);
  const updatedBy = searchParams.get("updatedBy")?.trim();
  if (!updatedBy) {
    return NextResponse.json({ error: "updatedBy is required to delete an item" }, { status: 400 });
  }

  const existing = await prisma.item.findUnique({ where: { itemId } });
  if (!existing) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }

  await prisma.item.delete({ where: { itemId } });

  await prisma.log.create({
    data: {
      itemId: existing.itemId,
      itemName: existing.name,
      qtyOrAvailability:
        existing.inventoryType === "COUNTABLE" ? String(existing.quantity) : String(existing.bulkStatus),
      inventoryType: existing.inventoryType,
      action: "DELETED",
      lowStockThreshold: existing.lowStockThreshold,
      subteamId: existing.subteamId,
      updatedBy,
    },
  });

  return NextResponse.json({ ok: true });
}
