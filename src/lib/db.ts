import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    // Vercel + Neon: POSTGRES_PRISMA_URL (gepoolt, pgbouncer=true für Prisma).
    // Netlify Database: NETLIFY_DB_URL. Lokal: DATABASE_URL.
    datasourceUrl:
      process.env.POSTGRES_PRISMA_URL || process.env.NETLIFY_DB_URL || process.env.DATABASE_URL,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"] });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
