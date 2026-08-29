import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const itemId = searchParams.get("itemId");
  const take = Math.min(Number(searchParams.get("take") ?? 100), 500);

  const logs = await prisma.log.findMany({
    where: itemId ? { itemId } : undefined,
    orderBy: { updatedAt: "desc" },
    take,
  });

  return NextResponse.json(logs);
}
