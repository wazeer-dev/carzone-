import { NextResponse } from "next/server";
import { z } from "zod";
import { createExpense, getErrorStatusAndMessage, listExpenses } from "@/lib/db";
import { requireApiRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { round2 } from "@/lib/gst";
import { toISTDateKey } from "@/lib/format";

const createExpenseSchema = z.object({
  expenseDate: z.string().optional(),
  type: z.enum(["SHOP_EXPENSE", "SUPPLIER_PURCHASE"]).default("SHOP_EXPENSE"),
  category: z.string().min(2, "Category is required"),
  title: z.string().min(2, "Title / description is required"),
  vendorName: z.string().nullable().optional(),
  billNumber: z.string().nullable().optional(),
  amount: z.number().positive("Amount must be greater than 0"),
  gstAmount: z.number().min(0).default(0),
  paidAmount: z.number().min(0).optional(),
  paymentMode: z.enum(["CASH", "UPI", "BANK_TRANSFER", "CREDIT"]).default("CASH"),
  notes: z.string().nullable().optional(),
});

export async function GET(request: Request) {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const startDate = searchParams.get("startDate") || "";
  const endDate = searchParams.get("endDate") || "";
  const category = searchParams.get("category") || "ALL";
  const type = searchParams.get("type") || "ALL";
  const paymentMode = searchParams.get("paymentMode") || "ALL";
  const search = (searchParams.get("search") || "").trim().toLowerCase();

  const expenses = await listExpenses("desc");

  const filtered = expenses.filter((e) => {
    const dk = toISTDateKey(e.expenseDate);
    if (startDate && dk < startDate) return false;
    if (endDate && dk > endDate) return false;
    if (category !== "ALL" && e.category !== category) return false;
    if (type !== "ALL" && e.type !== type) return false;
    if (paymentMode !== "ALL" && e.paymentMode !== paymentMode) return false;
    if (search) {
      const hay = `${e.expenseNumber} ${e.title} ${e.category} ${e.vendorName ?? ""} ${e.billNumber ?? ""}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const totals = {
    totalAmount: Math.round(filtered.reduce((s, e) => s + e.totalAmount, 0)),
    shopExpenses: Math.round(
      filtered
        .filter((e) => e.type === "SHOP_EXPENSE")
        .reduce((s, e) => s + e.totalAmount, 0)
    ),
    supplierBills: Math.round(
      filtered
        .filter((e) => e.type === "SUPPLIER_PURCHASE")
        .reduce((s, e) => s + e.totalAmount, 0)
    ),
    inputGst: Math.round(filtered.reduce((s, e) => s + e.gstAmount, 0)),
  };

  return NextResponse.json({ expenses: filtered, totals });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = createExpenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid expense entry" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const totalAmount = round2(d.amount + d.gstAmount);
    const paidAmount =
      d.paymentMode === "CREDIT"
        ? 0
        : d.paidAmount !== undefined
          ? round2(Math.min(Math.max(0, d.paidAmount), totalAmount))
          : totalAmount;

    const paymentStatus =
      paidAmount >= totalAmount ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID";

    const expenseDate = d.expenseDate ? new Date(d.expenseDate) : new Date();
    if (Number.isNaN(expenseDate.getTime())) {
      return NextResponse.json({ error: "Invalid expense date" }, { status: 400 });
    }

    const created = await createExpense({
      expenseDate,
      type: d.type,
      category: d.category,
      title: d.title,
      vendorName: d.vendorName,
      billNumber: d.billNumber,
      amount: d.amount,
      gstAmount: d.gstAmount,
      paidAmount,
      totalAmount,
      paymentStatus,
      paymentMode: d.paymentMode,
      notes: d.notes,
      createdById: auth.user.id,
    });

    await logAudit({
      user: auth.user,
      action: "EXPENSE_CREATED",
      entityType: "Expense",
      entityId: created.id,
      details: `Recorded ${created.type} ${created.expenseNumber}: ${created.title} (₹${created.totalAmount})`,
    });

    return NextResponse.json({ expense: created }, { status: 201 });
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(
      err,
      "Failed to save expense"
    );
    return NextResponse.json({ error: message }, { status });
  }
}

