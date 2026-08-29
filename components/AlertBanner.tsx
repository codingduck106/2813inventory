import Link from "next/link";
import type { ItemDTO } from "@/lib/types";
import { stockLevelOf } from "@/components/StockStatus";
import ItemIdBadge from "@/components/ItemIdBadge";

export default function AlertBanner({ items }: { items: ItemDTO[] }) {
  const levelRank: Record<"restock" | "low" | "enough", number> = { restock: 0, low: 1, enough: 2 };
  const flagged = items
    .map((item) => ({ item, level: stockLevelOf(item) }))
    .filter(({ level }) => level !== "enough")
    .sort((a, b) => levelRank[a.level] - levelRank[b.level]);

  if (flagged.length === 0) return null;

  const restockCount = flagged.filter((f) => f.level === "restock").length;
  const lowCount = flagged.length - restockCount;

  return (
    <div className="mb-4 rounded-sm border border-rail-restock/30 bg-rail-restock/[0.06] p-4">
      <p className="text-sm font-semibold text-ink">
        {flagged.length} item{flagged.length === 1 ? "" : "s"} need attention
        {restockCount > 0 && <span className="text-rail-restock"> — {restockCount} need restocking now</span>}
        {lowCount > 0 && restockCount > 0 && <span className="text-subtle">, </span>}
        {lowCount > 0 && <span className="text-rail-low">{restockCount > 0 ? "" : ` — ${lowCount} running low`}</span>}
      </p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {flagged.slice(0, 12).map(({ item, level }) => (
          <li key={item.itemId}>
            <Link
              href={`/logs?itemId=${encodeURIComponent(item.itemId)}`}
              className="inline-flex items-center gap-2 rounded-sm border border-line bg-surface px-2 py-1 text-xs hover:border-action"
              title={`${item.name} — view history`}
            >
              <ItemIdBadge itemId={item.itemId} />
              <span className="text-ink">{item.name}</span>
              <span className={level === "restock" ? "text-rail-restock" : "text-rail-low"}>
                {item.inventoryType === "COUNTABLE" ? `${item.quantity} left` : item.bulkStatus}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {flagged.length > 12 && (
        <p className="mt-2 text-xs text-subtle">+{flagged.length - 12} more — filter the table below to see all.</p>
      )}
    </div>
  );
}
