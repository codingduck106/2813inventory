import { prisma } from "@/lib/db";
import ItemIdBadge from "@/components/ItemIdBadge";

export const dynamic = "force-dynamic";

const ACTION_LABELS: Record<string, string> = {
  CREATED: "Created",
  UPDATED: "Updated",
  RESTOCKED: "Restocked",
  DELETED: "Deleted",
  ALERT_SENT: "Alert sent",
};

const ACTION_CLASSES: Record<string, string> = {
  CREATED: "text-rail-enough",
  UPDATED: "text-action",
  RESTOCKED: "text-rail-enough",
  DELETED: "text-rail-restock",
  ALERT_SENT: "text-rail-low",
};

export default async function LogsPage({
  searchParams,
}: {
  searchParams: Promise<{ itemId?: string }>;
}) {
  const { itemId: rawItemId } = await searchParams;
  const itemId = rawItemId?.trim();

  const logs = await prisma.log.findMany({
    where: itemId ? { itemId } : undefined,
    orderBy: { updatedAt: "desc" },
    take: 300,
  });

  return (
    <div>
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-ink">Change log</h1>
          <p className="text-sm text-subtle">Every create, edit, delete, and alert — most recent first.</p>
        </div>
        <form className="flex items-end gap-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-subtle" htmlFor="itemId">
              Filter by item ID
            </label>
            <input
              id="itemId"
              name="itemId"
              defaultValue={itemId}
              placeholder="e.g. MECH-PART-001"
              className="rounded-sm border border-line px-2 py-1.5 text-sm font-mono"
            />
          </div>
          <button
            type="submit"
            className="rounded-sm border border-line bg-surface px-3 py-1.5 text-sm font-medium hover:bg-base"
          >
            Filter
          </button>
          {itemId && (
            <a
              href="/logs"
              className="rounded-sm border border-line bg-surface px-3 py-1.5 text-sm font-medium hover:bg-base"
            >
              Clear
            </a>
          )}
        </form>
      </div>

      <div className="overflow-x-auto rounded-sm border border-line bg-surface">
        <table className="w-full min-w-[800px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-line bg-base text-left text-xs font-semibold uppercase tracking-wide text-subtle">
              <th className="px-3 py-2">When</th>
              <th className="px-3 py-2">Item</th>
              <th className="px-3 py-2">Action</th>
              <th className="px-3 py-2">Qty / availability</th>
              <th className="px-3 py-2">Threshold</th>
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">By</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id} className="border-b border-line last:border-0">
                <td className="whitespace-nowrap px-3 py-2 align-top text-xs text-subtle">
                  {log.updatedAt.toLocaleString()}
                </td>
                <td className="px-3 py-2 align-top">
                  <ItemIdBadge itemId={log.itemId} />
                  <div className="mt-1 text-xs text-subtle">{log.itemName}</div>
                </td>
                <td className={`px-3 py-2 align-top text-xs font-semibold ${ACTION_CLASSES[log.action] ?? ""}`}>
                  {ACTION_LABELS[log.action] ?? log.action}
                </td>
                <td className="px-3 py-2 align-top font-mono text-xs">{log.qtyOrAvailability}</td>
                <td className="px-3 py-2 align-top font-mono text-xs text-subtle">
                  {log.lowStockThreshold ?? "—"}
                </td>
                <td className="px-3 py-2 align-top text-xs text-subtle">
                  {log.inventoryType === "COUNTABLE" ? "Countable" : "Bulk"}
                </td>
                <td className="px-3 py-2 align-top text-xs text-subtle">{log.updatedBy}</td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-sm text-subtle">
                  {itemId ? `No history for ${itemId} yet.` : "No changes logged yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
