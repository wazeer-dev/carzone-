import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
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

  const expenses = await prisma.expense.findMany({
    orderBy: { expenseDate: "desc" },
  });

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
    const year = new Date().getFullYear();
    const count = await prisma.expense.count();
    const expenseNumber = `EXP-${year}-${String(count + 82).padStart(3, "0")}`;

    const created = await prisma.$transaction(async (tx) => {
      const exp = await tx.expense.create({
        data: {
          expenseNumber,
          expenseDate,
          type: d.type,
          category: d.category.trim(),
          title: d.title.trim(),
          vendorName: d.vendorName?.trim() || null,
          billNumber: d.billNumber?.trim() || null,
          amount: round2(d.amount),
          gstAmount: round2(d.gstAmount),
          totalAmount,
          paidAmount,
          paymentStatus,
          paymentMode: d.paymentMode,
          notes: d.notes?.trim() || null,
          createdById: auth.user.id,
        },
      });

      if (d.type === "SUPPLIER_PURCHASE" && exp.vendorName) {
        await tx.ledgerEntry.create({
          data: {
            entryDate: expenseDate,
            partyType: "SUPPLIER",
            partyName: exp.vendorName,
            entryType: "CREDIT",
            transactionKind: "PURCHASE_BILL",
            amount: totalAmount,
            paymentMode: "CREDIT",
            reference: exp.billNumber || exp.expenseNumber,
            notes: exp.title,
            expenseId: exp.id,
          },
        });

        if (paidAmount > 0) {
          await tx.ledgerEntry.create({
            data: {
              entryDate: expenseDate,
              partyType: "SUPPLIER",
              partyName: exp.vendorName,
              entryType: "DEBIT",
              transactionKind: "SUPPLIER_PAYMENT",
              amount: paidAmount,
              paymentMode: d.paymentMode === "CREDIT" ? "BANK_TRANSFER" : d.paymentMode,
              reference: exp.billNumber || exp.expenseNumber,
              notes: `Paid against ${exp.billNumber || exp.expenseNumber}`,
              expenseId: exp.id,
            },
          });
        }
      }

      return exp;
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
    const message = err instanceof Error ? err.message : "Failed to save expense";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

