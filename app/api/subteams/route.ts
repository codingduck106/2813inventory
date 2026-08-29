import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createSubteamSchema } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const subteams = await prisma.subteam.findMany({ orderBy: { id: "asc" } });
  return NextResponse.json(subteams);
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = createSubteamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const existing = await prisma.subteam.findUnique({ where: { id: parsed.data.id } });
  if (existing) {
    return NextResponse.json({ error: `Subteam code "${parsed.data.id}" already exists` }, { status: 409 });
  }

  const subteam = await prisma.subteam.create({ data: parsed.data });
  return NextResponse.json(subteam, { status: 201 });
}
