import { prisma } from "@/lib/db";
import { toItemDTO } from "@/lib/types";
import InventoryTable from "@/components/InventoryTable";
import AlertBanner from "@/components/AlertBanner";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [items, subteams] = await Promise.all([
    prisma.item.findMany({
      include: { subteam: true },
      orderBy: [{ subteamId: "asc" }, { itemId: "asc" }],
    }),
    prisma.subteam.findMany({ orderBy: { id: "asc" } }),
  ]);

  const itemDTOs = items.map(toItemDTO);

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-semibold text-ink">Inventory</h1>
        <p className="text-sm text-subtle">
          Edit any cell directly — changes save automatically and are logged.
        </p>
      </div>
      <AlertBanner items={itemDTOs} />
      {subteams.length === 0 ? (
        <div className="rounded-sm border border-dashed border-line bg-surface p-8 text-center text-sm text-subtle">
          No subteams set up yet.{" "}
          <a href="/add" className="font-medium text-action hover:underline">
            Add your first item
          </a>{" "}
          to create one.
        </div>
      ) : (
        <InventoryTable initialItems={itemDTOs} subteams={subteams} />
      )}
    </div>
  );
}
