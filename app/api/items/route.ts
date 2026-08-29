import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createItemSchema } from "@/lib/types";
import { generateItemId } from "@/lib/id-generator";
import { isItemLowStock, sendLowStockEmail } from "@/lib/alerts";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const subteamId = searchParams.get("subteamId");
  const inventoryType = searchParams.get("inventoryType");
  const category = searchParams.get("category");
  const search = searchParams.get("search");
  const lowStockOnly = searchParams.get("lowStockOnly") === "true";

  const where: Prisma.ItemWhereInput = {};
  if (subteamId) where.subteamId = subteamId;
  if (inventoryType === "COUNTABLE" || inventoryType === "BULK") {
    where.inventoryType = inventoryType;
  }
  if (category === "PART" || category === "TOOL") {
    where.category = category;
  }
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { itemId: { contains: search, mode: "insensitive" } },
      { location: { contains: search, mode: "insensitive" } },
    ];
  }

  const items = await prisma.item.findMany({
    where,
    include: { subteam: true },
    orderBy: [{ subteamId: "asc" }, { itemId: "asc" }],
  });

  // lowStockOnly is filtered in-memory because "low" for COUNTABLE items is a
  // computed comparison (quantity <= threshold), not a stored column.
  const filtered = lowStockOnly ? items.filter((item) => isItemLowStock(item)) : items;

  return NextResponse.json(filtered);
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = createItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const data = parsed.data;

  const subteam = await prisma.subteam.findUnique({ where: { id: data.subteamId } });
  if (!subteam) {
    return NextResponse.json({ error: `Unknown subteam "${data.subteamId}"` }, { status: 400 });
  }

  const itemId = await generateItemId(data.subteamId, data.category);

  const item = await prisma.item.create({
    data: {
      itemId,
      name: data.name,
      subteamId: data.subteamId,
      category: data.category,
      inventoryType: data.inventoryType,
      quantity: data.inventoryType === "COUNTABLE" ? data.quantity ?? 0 : null,
      lowStockThreshold: data.inventoryType === "COUNTABLE" ? data.lowStockThreshold ?? 0 : null,
      bulkStatus: data.inventoryType === "BULK" ? data.bulkStatus ?? "ENOUGH" : null,
      location: data.location || null,
      notes: data.notes || null,
      lastUpdatedBy: data.updatedBy,
    },
    include: { subteam: true },
  });

  await prisma.log.create({
    data: {
      itemId: item.itemId,
      itemName: item.name,
      qtyOrAvailability:
        item.inventoryType === "COUNTABLE" ? String(item.quantity) : String(item.bulkStatus),
      inventoryType: item.inventoryType,
      action: "CREATED",
      lowStockThreshold: item.lowStockThreshold,
      subteamId: item.subteamId,
      updatedBy: data.updatedBy,
    },
  });

  // A brand-new item can already be created below threshold (e.g. logging
  // stock that's already running out) — check immediately.
  if (isItemLowStock(item)) {
    const result = await sendLowStockEmail(item);
    if (result.sent) {
      await prisma.item.update({ where: { id: item.id }, data: { lastAlertSentAt: new Date() } });
      await prisma.log.create({
        data: {
          itemId: item.itemId,
          itemName: item.name,
          qtyOrAvailability:
            item.inventoryType === "COUNTABLE" ? String(item.quantity) : String(item.bulkStatus),
          inventoryType: item.inventoryType,
          action: "ALERT_SENT",
          lowStockThreshold: item.lowStockThreshold,
          subteamId: item.subteamId,
          updatedBy: "system",
        },
      });
    }
  }

  return NextResponse.json(item, { status: 201 });
}
