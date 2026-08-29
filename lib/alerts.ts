import type { Item } from "@prisma/client";

/**
 * Whether an item is currently at/below its low-stock threshold.
 *   - COUNTABLE: quantity <= lowStockThreshold
 *   - BULK: status is LOW or RESTOCK (there's no numeric threshold to cross,
 *     the bucket itself IS the threshold)
 */
export function isItemLowStock(item: Pick<Item, "inventoryType" | "quantity" | "lowStockThreshold" | "bulkStatus">) {
  if (item.inventoryType === "COUNTABLE") {
    if (item.quantity === null || item.lowStockThreshold === null) return false;
    return item.quantity <= item.lowStockThreshold;
  }
  return item.bulkStatus === "LOW" || item.bulkStatus === "RESTOCK";
}

/**
 * Sends a low-stock email alert if RESEND_API_KEY and ALERT_EMAIL_TO are
 * configured. Silently no-ops otherwise so the app works fully (with
 * in-app alerts on the dashboard) without any email provider set up.
 *
 * Uses Resend's HTTP API directly (no SDK dependency) — see README for setup.
 */
export async function sendLowStockEmail(item: {
  itemId: string;
  name: string;
  inventoryType: string;
  quantity: number | null;
  lowStockThreshold: number | null;
  bulkStatus: string | null;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.ALERT_EMAIL_TO;
  const from = process.env.ALERT_EMAIL_FROM ?? "Inventory Alerts <alerts@resend.dev>";

  if (!apiKey || !to) {
    return { sent: false, reason: "email not configured" as const };
  }

  const status =
    item.inventoryType === "COUNTABLE"
      ? `${item.quantity} left (threshold: ${item.lowStockThreshold})`
      : item.bulkStatus;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: to.split(",").map((addr) => addr.trim()),
        subject: `Low stock: ${item.name} (${item.itemId})`,
        text: `${item.name} [${item.itemId}] has hit its low stock alert.\n\nStatus: ${status}\n\nRestock it or update the item in the inventory system when it's handled.`,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { sent: false, reason: `email provider error: ${res.status} ${body}` as const };
    }
    return { sent: true as const };
  } catch (err) {
    return { sent: false, reason: `network error: ${(err as Error).message}` as const };
  }
}
