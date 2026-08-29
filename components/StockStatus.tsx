export type StockLevel = "enough" | "low" | "restock";

export function stockLevelOf(item: {
  inventoryType: "COUNTABLE" | "BULK";
  quantity: number | null;
  lowStockThreshold: number | null;
  bulkStatus: "ENOUGH" | "LOW" | "RESTOCK" | null;
}): StockLevel {
  if (item.inventoryType === "BULK") {
    if (item.bulkStatus === "RESTOCK") return "restock";
    if (item.bulkStatus === "LOW") return "low";
    return "enough";
  }
  if (item.quantity === null || item.lowStockThreshold === null) return "enough";
  if (item.quantity <= 0) return "restock";
  if (item.quantity <= item.lowStockThreshold) return "low";
  return "enough";
}

const LABELS: Record<StockLevel, string> = {
  enough: "Enough",
  low: "Low",
  restock: "Restock",
};

const DOT_CLASSES: Record<StockLevel, string> = {
  enough: "bg-rail-enough",
  low: "bg-rail-low",
  restock: "bg-rail-restock",
};

const TEXT_CLASSES: Record<StockLevel, string> = {
  enough: "text-rail-enough",
  low: "text-rail-low",
  restock: "text-rail-restock",
};

export function StatusRail({ level }: { level: StockLevel }) {
  return <span className={`inline-block h-full w-1 shrink-0 rounded-full ${DOT_CLASSES[level]}`} aria-hidden />;
}

export function StatusChip({ level }: { level: StockLevel }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${TEXT_CLASSES[level]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[level]}`} aria-hidden />
      {LABELS[level]}
    </span>
  );
}
