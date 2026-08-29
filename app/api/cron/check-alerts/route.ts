import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isItemLowStock, sendLowStockEmail } from "@/lib/alerts";

export const dynamic = "force-dynamic";

/**
 * Scheduled sweep (see vercel.json for the cron schedule) that catches any
 * item sitting at/below its threshold that hasn't been alerted on yet —
 * a safety net in case an item was imported via CSV or otherwise changed
 * without going through the PATCH endpoint's inline alert check.
 *
 * Protected by CRON_SECRET: Vercel Cron sends this automatically as a
 * Bearer token when the env var is set. If you call this manually, pass
 * `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const items = await prisma.item.findMany({ where: { lastAlertSentAt: null } });
  const dueForAlert = items.filter((item) => isItemLowStock(item));

  const results = [];
  for (const item of dueForAlert) {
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
    results.push({ itemId: item.itemId, ...result });
  }

  return NextResponse.json({ checked: items.length, alertsDue: dueForAlert.length, results });
}
