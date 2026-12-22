import { NextResponse } from "next/server";
import { deleteExpense, getErrorStatusAndMessage } from "@/lib/db";
import { requireApiRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  try {
    const existing = await deleteExpense(id);

    await logAudit({
      user: auth.user,
      action: "EXPENSE_DELETED",
      entityType: "Expense",
      entityId: id,
      details: `Deleted expense ${existing.expenseNumber} (${existing.title})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(
      err,
      "Failed to delete expense"
    );
    return NextResponse.json({ error: message }, { status });
  }
}

