import { PrismaClient } from "@prisma/client";

// Standard Next.js + Prisma singleton pattern. On Vercel each serverless
// invocation is its own process, but this still prevents Prisma from
// spawning a fresh client (and connection) on every hot-reload in dev.
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
