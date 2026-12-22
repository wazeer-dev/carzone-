import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const RUNTIME_SQLITE_PATH = "/tmp/carzone.db";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function ensureWritableSqliteUrl(): string {
  if (!fs.existsSync(RUNTIME_SQLITE_PATH)) {
    const candidates = [
      path.join(process.cwd(), "prisma", "template.db"),
      path.join(process.cwd(), "prisma", "dev.db"),
    ];
    const sourcePath = candidates.find((candidate) => fs.existsSync(candidate));
    if (!sourcePath) {
      throw new Error(
        `SQLite template database not found. Searched: ${candidates.join(", ")}`
      );
    }

    const tempPath = `${RUNTIME_SQLITE_PATH}.${process.pid}.${Date.now()}.tmp`;
    try {
      fs.copyFileSync(sourcePath, tempPath);
      fs.chmodSync(tempPath, 0o600);
      fs.renameSync(tempPath, RUNTIME_SQLITE_PATH);
    } catch (err) {
      if (fs.existsSync(tempPath)) {
        fs.rmSync(tempPath, { force: true });
      }
      if (!fs.existsSync(RUNTIME_SQLITE_PATH)) {
        throw err;
      }
    }
  }

  return `file:${RUNTIME_SQLITE_PATH}`;
}

function createPrismaClient(): PrismaClient {
  const logs: Array<"error" | "warn"> =
    process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"];
  const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
  const databaseUrl = process.env.DATABASE_URL;
  const shouldUseTmpSqlite =
    Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) ||
    !databaseUrl;

  if (shouldUseTmpSqlite && !isBuildPhase) {
    return new PrismaClient({
      datasources: { db: { url: ensureWritableSqliteUrl() } },
      log: logs,
    });
  }

  if (shouldUseTmpSqlite && isBuildPhase) {
    return new PrismaClient({
      datasources: { db: { url: "file:./template.db" } },
      log: logs,
    });
  }

  return new PrismaClient({ log: logs });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

globalForPrisma.prisma = prisma;

