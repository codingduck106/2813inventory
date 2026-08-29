import { NextRequest, NextResponse } from "next/server";
import Papa from "papaparse";
import { prisma } from "@/lib/db";
import { isItemLowStock, sendLowStockEmail } from "@/lib/alerts";

export const dynamic = "force-dynamic";

const CSV_COLUMNS = [
  "itemId",
  "name",
  "subteamId",
  "category",
  "inventoryType",
  "quantity",
  "lowStockThreshold",
  "bulkStatus",
  "location",
  "notes",
  "lastUpdated",
  "lastUpdatedBy",
] as const;

// GET /api/items/csv — download the full inventory as a spreadsheet.
export async function GET() {
  const items = await prisma.item.findMany({ orderBy: [{ subteamId: "asc" }, { itemId: "asc" }] });

  const rows = items.map((item) => ({
    itemId: item.itemId,
    name: item.name,
    subteamId: item.subteamId,
    category: item.category,
    inventoryType: item.inventoryType,
    quantity: item.quantity ?? "",
    lowStockThreshold: item.lowStockThreshold ?? "",
    bulkStatus: item.bulkStatus ?? "",
    location: item.location ?? "",
    notes: item.notes ?? "",
    lastUpdated: item.lastUpdated.toISOString(),
    lastUpdatedBy: item.lastUpdatedBy,
  }));

  const csv = Papa.unparse({ fields: [...CSV_COLUMNS], data: rows });

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="inventory-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}

// POST /api/items/csv — bulk-update existing items from an edited CSV.
// Only edits items that already exist (matched by itemId); it never creates
// new items, so the [SUBTEAM]-[TYPE]-[NUMBER] ID scheme can't be bypassed —
// new items must go through the Add Item page so IDs stay sequential.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const csvText: unknown = body?.csv;
  const updatedBy: unknown = body?.updatedBy;

  if (typeof csvText !== "string" || !csvText.trim()) {
    return NextResponse.json({ error: "csv text is required" }, { status: 400 });
  }
  if (typeof updatedBy !== "string" || !updatedBy.trim()) {
    return NextResponse.json({ error: "updatedBy is required" }, { status: 400 });
  }

  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
  });

  if (parsed.errors.length > 0) {
    return NextResponse.json({ error: "Could not parse CSV", details: parsed.errors }, { status: 400 });
  }

  const results: { itemId: string; status: "updated" | "skipped" | "error"; reason?: string }[] = [];

  for (const row of parsed.data) {
    const itemId = row.itemId?.trim();
    if (!itemId) {
      results.push({ itemId: "(blank)", status: "skipped", reason: "no itemId in row" });
      continue;
    }

    const existing = await prisma.item.findUnique({ where: { itemId } });
    if (!existing) {
      results.push({ itemId, status: "error", reason: "no matching item — add new items via the Add Item page" });
      continue;
    }

    const wasLow = isItemLowStock(existing);

    const nextQuantity =
      existing.inventoryType === "COUNTABLE" && row.quantity !== undefined && row.quantity !== ""
        ? Number(row.quantity)
        : existing.quantity;
    const nextThreshold =
      existing.inventoryType === "COUNTABLE" && row.lowStockThreshold !== undefined && row.lowStockThreshold !== ""
        ? Number(row.lowStockThreshold)
        : existing.lowStockThreshold;
    const nextBulkStatus =
      existing.inventoryType === "BULK" && row.bulkStatus
        ? (row.bulkStatus.trim().toUpperCase() as "ENOUGH" | "LOW" | "RESTOCK")
        : existing.bulkStatus;

    if (
      existing.inventoryType === "COUNTABLE" &&
      (Number.isNaN(nextQuantity) || Number.isNaN(nextThreshold))
    ) {
      results.push({ itemId, status: "error", reason: "quantity/threshold must be numbers" });
      continue;
    }
    if (
      existing.inventoryType === "BULK" &&
      nextBulkStatus &&
      !["ENOUGH", "LOW", "RESTOCK"].includes(nextBulkStatus)
    ) {
      results.push({ itemId, status: "error", reason: "bulkStatus must be ENOUGH, LOW, or RESTOCK" });
      continue;
    }

    const updated = await prisma.item.update({
      where: { itemId },
      data: {
        name: row.name?.trim() || existing.name,
        quantity: nextQuantity,
        lowStockThreshold: nextThreshold,
        bulkStatus: nextBulkStatus,
        location: row.location !== undefined ? row.location.trim() || null : existing.location,
        notes: row.notes !== undefined ? row.notes.trim() || null : existing.notes,
        lastUpdatedBy: updatedBy,
        lastAlertSentAt:
          wasLow && !isItemLowStock({ ...existing, quantity: nextQuantity, lowStockThreshold: nextThreshold, bulkStatus: nextBulkStatus })
            ? null
            : undefined,
      },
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
        updatedBy,
        note: "Bulk update via CSV import",
      },
    });

    if (isItemLowStock(updated) && !updated.lastAlertSentAt) {
      const result = await sendLowStockEmail(updated);
      if (result.sent) {
        await prisma.item.update({ where: { id: updated.id }, data: { lastAlertSentAt: new Date() } });
      }
    }

    results.push({ itemId, status: "updated" });
  }

  return NextResponse.json({ results });
}
