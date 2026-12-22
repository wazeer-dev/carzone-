import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/types";

export async function logAudit(params: {
  user?: SessionUser | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details: string;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.user?.id ?? null,
        userName: params.user?.name ?? "System",
        userRole: params.user?.role ?? "SYSTEM",
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        details: params.details,
      },
    });
  } catch (err) {
    // Non-fatal audit error logging
    console.error("Audit log failed:", err);
  }
}

