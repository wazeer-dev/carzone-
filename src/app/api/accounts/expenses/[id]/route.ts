import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.expense.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Expense record not found" }, { status: 404 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.ledgerEntry.deleteMany({ where: { expenseId: id } });
    await tx.expense.delete({ where: { id } });
  });

  await logAudit({
    user: auth.user,
    action: "EXPENSE_DELETED",
    entityType: "Expense",
    entityId: id,
    details: `Deleted expense ${existing.expenseNumber} (${existing.title})`,
  });

  return NextResponse.json({ ok: true });
}

