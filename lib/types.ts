import { z } from "zod";

export const createItemSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    subteamId: z.string().trim().min(1, "Subteam is required"),
    category: z.enum(["PART", "TOOL"]),
    inventoryType: z.enum(["COUNTABLE", "BULK"]),
    quantity: z.number().int().min(0).nullable().optional(),
    lowStockThreshold: z.number().int().min(0).nullable().optional(),
    bulkStatus: z.enum(["ENOUGH", "LOW", "RESTOCK"]).nullable().optional(),
    location: z.string().trim().max(120).nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
    updatedBy: z.string().trim().min(1, "Your name is required").max(80),
  })
  .superRefine((data, ctx) => {
    if (data.inventoryType === "COUNTABLE") {
      if (data.quantity === null || data.quantity === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["quantity"],
          message: "Quantity is required for countable items",
        });
      }
      if (data.lowStockThreshold === null || data.lowStockThreshold === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["lowStockThreshold"],
          message: "Low stock threshold is required for countable items",
        });
      }
    } else {
      if (!data.bulkStatus) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["bulkStatus"],
          message: "Availability is required for bulk items",
        });
      }
    }
  });

export type CreateItemInput = z.infer<typeof createItemSchema>;

// PATCH allows partial edits from the spreadsheet-style grid. `updatedBy` is
// always required so every change is attributable in the log.
export const updateItemSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  subteamId: z.string().trim().min(1).optional(),
  category: z.enum(["PART", "TOOL"]).optional(),
  quantity: z.number().int().min(0).nullable().optional(),
  lowStockThreshold: z.number().int().min(0).nullable().optional(),
  bulkStatus: z.enum(["ENOUGH", "LOW", "RESTOCK"]).nullable().optional(),
  location: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  updatedBy: z.string().trim().min(1, "Your name is required").max(80),
});

export type UpdateItemInput = z.infer<typeof updateItemSchema>;

export const createSubteamSchema = z.object({
  id: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,10}$/, "2-10 letters/numbers, e.g. MECH"),
  name: z.string().trim().min(1).max(60),
});

// Item shape as returned by the API (Date fields serialize to ISO strings over JSON).
export interface ItemDTO {
  id: string;
  itemId: string;
  name: string;
  subteamId: string;
  subteam: { id: string; name: string };
  category: "PART" | "TOOL";
  inventoryType: "COUNTABLE" | "BULK";
  quantity: number | null;
  lowStockThreshold: number | null;
  bulkStatus: "ENOUGH" | "LOW" | "RESTOCK" | null;
  location: string | null;
  notes: string | null;
  lastUpdated: string;
  lastUpdatedBy: string;
  createdAt: string;
}

// Converts a Prisma Item (with `subteam` included) into the plain,
// JSON-serializable shape passed from Server Components to Client Components.
export function toItemDTO(item: {
  id: string;
  itemId: string;
  name: string;
  subteamId: string;
  subteam: { id: string; name: string };
  category: "PART" | "TOOL";
  inventoryType: "COUNTABLE" | "BULK";
  quantity: number | null;
  lowStockThreshold: number | null;
  bulkStatus: "ENOUGH" | "LOW" | "RESTOCK" | null;
  location: string | null;
  notes: string | null;
  lastUpdated: Date;
  lastUpdatedBy: string;
  createdAt: Date;
}): ItemDTO {
  return {
    ...item,
    subteam: { id: item.subteam.id, name: item.subteam.name },
    lastUpdated: item.lastUpdated.toISOString(),
    createdAt: item.createdAt.toISOString(),
  };
}

