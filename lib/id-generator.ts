import { prisma } from "@/lib/db";
import type { ItemCategory } from "@prisma/client";

/**
 * Generates the next item ID in the form [SUBTEAM_ID]-[PART/TOOL]-[NUMBER],
 * e.g. "MECH-PART-001".
 *
 * The number is padded to 3 digits up to 999, then grows naturally
 * (1000, 1001, ...) rather than truncating — so a subteam can never
 * silently wrap around or collide once it passes 999 items.
 *
 * Concurrency safety: this uses a single atomic UPSERT against the Counter
 * table. Postgres row-locks the counter row for the duration of the
 * upsert, so two "Add Item" requests arriving at the same instant for the
 * same subteam+category will always be serialized and get distinct,
 * sequential numbers — never a duplicate ID.
 */
export async function generateItemId(
  subteamId: string,
  category: ItemCategory
): Promise<string> {
  const key = `${subteamId}-${category}`;

  const counter = await prisma.counter.upsert({
    where: { key },
    create: { key, value: 1 },
    update: { value: { increment: 1 } },
  });

  const padded = String(counter.value).padStart(3, "0");
  return `${subteamId}-${category}-${padded}`;
}
