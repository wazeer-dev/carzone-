import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { round2 } from "@/lib/gst";
import { toISTDateKey } from "@/lib/format";

const ledgerPostSchema = z.object({
  action: z.enum(["SETTLE_CUSTOMER", "SETTLE_SUPPLIER", "MANUAL_ENTRY"]),
  partyType: z.enum(["CUSTOMER", "SUPPLIER"]).optional(),
  partyName: z.string().min(2, "Party name is required"),
  partyPhone: z.string().nullable().optional(),
  entryType: z.enum(["DEBIT", "CREDIT"]).optional(),
  amount: z.number().positive("Amount must be greater than 0"),
  paymentMode: z.enum(["CASH", "UPI", "BANK_TRANSFER", "CREDIT"]).default("CASH"),
  invoiceId: z.string().nullable().optional(),
  expenseId: z.string().nullable().optional(),
  reference: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export async function GET(request: Request) {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const dateKey = searchParams.get("date") || toISTDateKey(new Date());

  const [entries, openInvoices, openSupplierBills, expenses, reconciliation] =
    await Promise.all([
      prisma.ledgerEntry.findMany({
        orderBy: { entryDate: "desc" },
      }),
      prisma.invoice.findMany({
        where: { balanceDue: { gt: 0 } },
        orderBy: { invoiceDate: "asc" },
      }),
      prisma.expense.findMany({
        where: {
          type: "SUPPLIER_PURCHASE",
          paymentStatus: { in: ["UNPAID", "PARTIAL"] },
        },
        orderBy: { expenseDate: "asc" },
      }),
      prisma.expense.findMany({
        where: { type: "SHOP_EXPENSE" },
        orderBy: { expenseDate: "desc" },
      }),
      prisma.dailyReconciliation.findUnique({
        where: { dateKey },
      }),
    ]);

  // Aggregate Customers
  const custMap = new Map<
    string,
    {
      partyName: string;
      partyPhone: string | null;
      totalBilled: number;
      totalPaid: number;
      balance: number;
      lastActivity: Date;
    }
  >();

  // Aggregate Suppliers
  const supMap = new Map<
    string,
    {
      partyName: string;
      partyPhone: string | null;
      totalBilled: number;
      totalPaid: number;
      balance: number;
      lastActivity: Date;
    }
  >();

  const dailyInflows = { CASH: 0, UPI: 0, BANK_TRANSFER: 0 };
  const dailyOutflows = { CASH: 0, UPI: 0, BANK_TRANSFER: 0 };

  for (const e of entries) {
    const key = e.partyName.trim().toLowerCase();
    const isTargetDate = toISTDateKey(e.entryDate) === dateKey;

    if (e.partyType === "CUSTOMER") {
      const rec = custMap.get(key) ?? {
        partyName: e.partyName,
        partyPhone: e.partyPhone,
        totalBilled: 0,
        totalPaid: 0,
        balance: 0,
        lastActivity: e.entryDate,
      };
      if (e.entryType === "DEBIT") rec.totalBilled += e.amount;
      else rec.totalPaid += e.amount;
      rec.balance = round2(rec.totalBilled - rec.totalPaid);
      if (e.partyPhone && !rec.partyPhone) rec.partyPhone = e.partyPhone;
      if (e.entryDate > rec.lastActivity) rec.lastActivity = e.entryDate;
      custMap.set(key, rec);

      if (
        isTargetDate &&
        e.entryType === "CREDIT" &&
        e.transactionKind === "CUSTOMER_PAYMENT"
      ) {
        if (e.paymentMode === "CASH") dailyInflows.CASH += e.amount;
        else if (e.paymentMode === "UPI") dailyInflows.UPI += e.amount;
        else if (e.paymentMode === "BANK_TRANSFER") dailyInflows.BANK_TRANSFER += e.amount;
      }
    } else if (e.partyType === "SUPPLIER") {
      const rec = supMap.get(key) ?? {
        partyName: e.partyName,
        partyPhone: e.partyPhone,
        totalBilled: 0,
        totalPaid: 0,
        balance: 0,
        lastActivity: e.entryDate,
      };
      if (e.entryType === "CREDIT") rec.totalBilled += e.amount;
      else rec.totalPaid += e.amount;
      rec.balance = round2(rec.totalBilled - rec.totalPaid);
      if (e.partyPhone && !rec.partyPhone) rec.partyPhone = e.partyPhone;
      if (e.entryDate > rec.lastActivity) rec.lastActivity = e.entryDate;
      supMap.set(key, rec);

      if (
        isTargetDate &&
        e.entryType === "DEBIT" &&
        e.transactionKind === "SUPPLIER_PAYMENT"
      ) {
        if (e.paymentMode === "CASH") dailyOutflows.CASH += e.amount;
        else if (e.paymentMode === "UPI") dailyOutflows.UPI += e.amount;
        else if (e.paymentMode === "BANK_TRANSFER") dailyOutflows.BANK_TRANSFER += e.amount;
      }
    }
  }

  for (const exp of expenses) {
    if (toISTDateKey(exp.expenseDate) === dateKey && exp.paidAmount > 0) {
      if (exp.paymentMode === "CASH") dailyOutflows.CASH += exp.paidAmount;
      else if (exp.paymentMode === "UPI") dailyOutflows.UPI += exp.paidAmount;
      else if (exp.paymentMode === "BANK_TRANSFER") dailyOutflows.BANK_TRANSFER += exp.paidAmount;
    }
  }

  const customers = Array.from(custMap.values())
    .map((c) => ({
      ...c,
      totalBilled: round2(c.totalBilled),
      totalPaid: round2(c.totalPaid),
      balance: round2(c.balance),
      openInvoices: openInvoices.filter(
        (i) => i.customerName.trim().toLowerCase() === c.partyName.trim().toLowerCase()
      ),
    }))
    .sort((a, b) => b.balance - a.balance);

  const suppliers = Array.from(supMap.values())
    .map((s) => ({
      ...s,
      totalBilled: round2(s.totalBilled),
      totalPaid: round2(s.totalPaid),
      balance: round2(s.balance),
      openBills: openSupplierBills.filter(
        (b) => (b.vendorName ?? "").trim().toLowerCase() === s.partyName.trim().toLowerCase()
      ),
    }))
    .sort((a, b) => b.balance - a.balance);

  const netCash = round2(dailyInflows.CASH - dailyOutflows.CASH);
  const netUpi = round2(dailyInflows.UPI - dailyOutflows.UPI);
  const netBank = round2(dailyInflows.BANK_TRANSFER - dailyOutflows.BANK_TRANSFER);

  return NextResponse.json({
    customers,
    suppliers,
    entries: entries.slice(0, 120),
    reconciliation: {
      dateKey,
      inflows: {
        cash: round2(dailyInflows.CASH),
        upi: round2(dailyInflows.UPI),
        bank: round2(dailyInflows.BANK_TRANSFER),
        total: round2(dailyInflows.CASH + dailyInflows.UPI + dailyInflows.BANK_TRANSFER),
      },
      outflows: {
        cash: round2(dailyOutflows.CASH),
        upi: round2(dailyOutflows.UPI),
        bank: round2(dailyOutflows.BANK_TRANSFER),
        total: round2(dailyOutflows.CASH + dailyOutflows.UPI + dailyOutflows.BANK_TRANSFER),
      },
      net: {
        cash: netCash,
        upi: netUpi,
        bank: netBank,
        total: round2(netCash + netUpi + netBank),
      },
      savedSignOff: reconciliation,
    },
  });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = ledgerPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid ledger entry" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const payAmount = round2(d.amount);

    const result = await prisma.$transaction(async (tx) => {
      if (d.action === "SETTLE_CUSTOMER") {
        // Settle specific invoice or apply FIFO across customer's open invoices
        let remaining = payAmount;
        const targetInvoices = d.invoiceId
          ? await tx.invoice.findMany({ where: { id: d.invoiceId } })
          : await tx.invoice.findMany({
              where: { balanceDue: { gt: 0 } },
              orderBy: { invoiceDate: "asc" },
            });

        const matchingInvoices = targetInvoices.filter(
          (i) =>
            i.customerName.trim().toLowerCase() === d.partyName.trim().toLowerCase() &&
            i.balanceDue > 0
        );

        let firstInvoiceId: string | null = null;
        let firstRef: string | null = d.reference ?? null;

        for (const inv of matchingInvoices) {
          if (remaining <= 0) break;
          const apply = round2(Math.min(remaining, inv.balanceDue));
          const newPaid = round2(inv.paidAmount + apply);
          const newBalance = round2(Math.max(0, inv.grandTotal - newPaid));
          const newStatus = newBalance <= 0 ? "PAID" : "PARTIAL";

          await tx.invoice.update({
            where: { id: inv.id },
            data: {
              paidAmount: newPaid,
              balanceDue: newBalance,
              paymentStatus: newStatus,
              paymentMode: d.paymentMode,
            },
          });

          if (!firstInvoiceId) {
            firstInvoiceId = inv.id;
            if (!firstRef) firstRef = inv.invoiceNumber;
          }
          remaining = round2(remaining - apply);
        }

        return tx.ledgerEntry.create({
          data: {
            entryDate: new Date(),
            partyType: "CUSTOMER",
            partyName: d.partyName.trim(),
            partyPhone: d.partyPhone?.trim() || null,
            entryType: "CREDIT",
            transactionKind: "CUSTOMER_PAYMENT",
            amount: payAmount,
            paymentMode: d.paymentMode === "CREDIT" ? "CASH" : d.paymentMode,
            reference: firstRef || "UDHAAR-SETTLEMENT",
            notes: d.notes?.trim() || `Customer credit payment received`,
            invoiceId: firstInvoiceId,
          },
        });
      }

      if (d.action === "SETTLE_SUPPLIER") {
        // Apply FIFO to unpaid/partial supplier purchase bills
        let remaining = payAmount;
        const openBills = d.expenseId
          ? await tx.expense.findMany({ where: { id: d.expenseId } })
          : await tx.expense.findMany({
              where: {
                type: "SUPPLIER_PURCHASE",
                paymentStatus: { in: ["UNPAID", "PARTIAL"] },
              },
              orderBy: { expenseDate: "asc" },
            });

        const matchingBills = openBills.filter(
          (b) =>
            (b.vendorName ?? "").trim().toLowerCase() ===
            d.partyName.trim().toLowerCase()
        );

        let firstExpenseId: string | null = null;
        let firstRef: string | null = d.reference ?? null;

        for (const bill of matchingBills) {
          if (remaining <= 0) break;
          const due = round2(Math.max(0, bill.totalAmount - bill.paidAmount));
          if (due <= 0) continue;
          const apply = round2(Math.min(remaining, due));
          const newPaid = round2(bill.paidAmount + apply);
          const newStatus = newPaid >= bill.totalAmount ? "PAID" : "PARTIAL";

          await tx.expense.update({
            where: { id: bill.id },
            data: {
              paidAmount: newPaid,
              paymentStatus: newStatus,
            },
          });

          if (!firstExpenseId) {
            firstExpenseId = bill.id;
            if (!firstRef) firstRef = bill.billNumber || bill.expenseNumber;
          }
          remaining = round2(remaining - apply);
        }

        return tx.ledgerEntry.create({
          data: {
            entryDate: new Date(),
            partyType: "SUPPLIER",
            partyName: d.partyName.trim(),
            partyPhone: d.partyPhone?.trim() || null,
            entryType: "DEBIT",
            transactionKind: "SUPPLIER_PAYMENT",
            amount: payAmount,
            paymentMode: d.paymentMode === "CREDIT" ? "BANK_TRANSFER" : d.paymentMode,
            reference: firstRef || "SUPPLIER-PAYOUT",
            notes: d.notes?.trim() || `Paid to supplier ${d.partyName.trim()}`,
            expenseId: firstExpenseId,
          },
        });
      }

      // MANUAL_ENTRY (Opening balance / manual debit or credit)
      const partyType = d.partyType ?? "CUSTOMER";
      const entryType = d.entryType ?? (partyType === "CUSTOMER" ? "DEBIT" : "CREDIT");

      return tx.ledgerEntry.create({
        data: {
          entryDate: new Date(),
          partyType,
          partyName: d.partyName.trim(),
          partyPhone: d.partyPhone?.trim() || null,
          entryType,
          transactionKind: "OPENING_BALANCE",
          amount: payAmount,
          paymentMode: d.paymentMode,
          reference: d.reference?.trim() || "MANUAL-ENTRY",
          notes: d.notes?.trim() || "Manual ledger adjustment",
        },
      });
    });

    await logAudit({
      user: auth.user,
      action: `LEDGER_${d.action}`,
      entityType: "LedgerEntry",
      entityId: result.id,
      details: `${d.action} for ${result.partyName}: ₹${result.amount} (${result.paymentMode})`,
    });

    return NextResponse.json({ entry: result }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save ledger entry";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

