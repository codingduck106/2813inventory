import { prisma } from "@/lib/db";
import AddItemForm from "@/components/AddItemForm";

export const dynamic = "force-dynamic";

export default async function AddItemPage() {
  const subteams = await prisma.subteam.findMany({ orderBy: { id: "asc" } });

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-semibold text-ink">Add item</h1>
        <p className="text-sm text-subtle">
          A new ID is generated automatically — [SUBTEAM]-[PART/TOOL]-[NUMBER].
        </p>
      </div>
      <AddItemForm subteams={subteams} />
    </div>
  );
}
