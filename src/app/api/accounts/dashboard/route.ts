import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { toISTDateKey } from "@/lib/format";

export async function GET() {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  const now = new Date();
  const todayKey = toISTDateKey(now);
  const currentMonthKey = todayKey.slice(0, 7);

  const [invoices, expenses, ledgerEntries, readyWorks] = await Promise.all([
    prisma.invoice.findMany({
      orderBy: { invoiceDate: "desc" },
      include: { workJob: { select: { jobNumber: true } } },
    }),
    prisma.expense.findMany({
      orderBy: { expenseDate: "desc" },
    }),
    prisma.ledgerEntry.findMany({
      orderBy: { entryDate: "desc" },
    }),
    prisma.workJob.findMany({
      where: { status: "COMPLETED", invoice: null },
      orderBy: { completedAt: "desc" },
      include: { items: true },
    }),
  ]);

  // Receivables & Payables from Ledger
  const custMap = new Map<string, number>();
  const supMap = new Map<string, number>();

  let todayCash = 0;
  let todayUpi = 0;
  let todayBank = 0;

  for (const e of ledgerEntries) {
    const key = e.partyName.trim().toLowerCase();
    if (e.partyType === "CUSTOMER") {
      const delta = e.entryType === "DEBIT" ? e.amount : -e.amount;
      custMap.set(key, (custMap.get(key) ?? 0) + delta);

      if (
        e.entryType === "CREDIT" &&
        e.transactionKind === "CUSTOMER_PAYMENT" &&
        toISTDateKey(e.entryDate) === todayKey
      ) {
        if (e.paymentMode === "CASH") todayCash += e.amount;
        else if (e.paymentMode === "UPI") todayUpi += e.amount;
        else if (e.paymentMode === "BANK_TRANSFER") todayBank += e.amount;
      }
    } else if (e.partyType === "SUPPLIER") {
      const delta = e.entryType === "CREDIT" ? e.amount : -e.amount;
      supMap.set(key, (supMap.get(key) ?? 0) + delta);
    }
  }

  const totalReceivables = Array.from(custMap.values())
    .filter((v) => v > 0.01)
    .reduce((s, v) => s + v, 0);

  const totalPayables = Array.from(supMap.values())
    .filter((v) => v > 0.01)
    .reduce((s, v) => s + v, 0);

  let monthlyRevenue = 0;
  let monthlyGstCollected = 0;
  let monthlyCgst = 0;
  let monthlySgst = 0;
  let monthlyIgst = 0;

  for (const inv of invoices) {
    if (toISTDateKey(inv.invoiceDate).startsWith(currentMonthKey)) {
      monthlyRevenue += inv.grandTotal;
      monthlyGstCollected += inv.totalGst;
      monthlyCgst += inv.cgstAmount;
      monthlySgst += inv.sgstAmount;
      monthlyIgst += inv.igstAmount;
    }
  }

  let monthlyExpenses = 0;
  for (const exp of expenses) {
    if (toISTDateKey(exp.expenseDate).startsWith(currentMonthKey)) {
      monthlyExpenses += exp.totalAmount;
    }
  }

  const netProfitLoss = monthlyRevenue - monthlyExpenses;

  // Collection mode breakdown across all customer payments this month
  const monthlyModeMap = { CASH: 0, UPI: 0, BANK_TRANSFER: 0 };
  for (const e of ledgerEntries) {
    if (
      e.partyType === "CUSTOMER" &&
      e.entryType === "CREDIT" &&
      e.transactionKind === "CUSTOMER_PAYMENT" &&
      toISTDateKey(e.entryDate).startsWith(currentMonthKey)
    ) {
      if (e.paymentMode === "CASH") monthlyModeMap.CASH += e.amount;
      else if (e.paymentMode === "UPI") monthlyModeMap.UPI += e.amount;
      else if (e.paymentMode === "BANK_TRANSFER") monthlyModeMap.BANK_TRANSFER += e.amount;
    }
  }

  // Last 7 days daily collections chart
  const dailySeries: Array<{
    dateKey: string;
    label: string;
    cash: number;
    upi: number;
    bank: number;
  }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const dk = toISTDateKey(d);
    const label = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
    dailySeries.push({ dateKey: dk, label, cash: 0, upi: 0, bank: 0 });
  }
  const dayMap = new Map(dailySeries.map((d) => [d.dateKey, d]));
  for (const e of ledgerEntries) {
    if (
      e.partyType === "CUSTOMER" &&
      e.entryType === "CREDIT" &&
      e.transactionKind === "CUSTOMER_PAYMENT"
    ) {
      const b = dayMap.get(toISTDateKey(e.entryDate));
      if (b) {
        if (e.paymentMode === "CASH") b.cash += e.amount;
        else if (e.paymentMode === "UPI") b.upi += e.amount;
        else if (e.paymentMode === "BANK_TRANSFER") b.bank += e.amount;
      }
    }
  }

  return NextResponse.json({
    kpis: {
      totalReceivables: Math.round(totalReceivables),
      totalPayables: Math.round(totalPayables),
      todayCash: Math.round(todayCash),
      todayUpi: Math.round(todayUpi),
      todayBank: Math.round(todayBank),
      todayTotalCollected: Math.round(todayCash + todayUpi + todayBank),
      monthlyGstCollected: Math.round(monthlyGstCollected),
      monthlyCgst: Math.round(monthlyCgst),
      monthlySgst: Math.round(monthlySgst),
      monthlyIgst: Math.round(monthlyIgst),
      monthlyRevenue: Math.round(monthlyRevenue),
      monthlyExpenses: Math.round(monthlyExpenses),
      netProfitLoss: Math.round(netProfitLoss),
      readyToBillCount: readyWorks.length,
    },
    charts: {
      dailyCollections: dailySeries.map((d) => ({
        ...d,
        cash: Math.round(d.cash),
        upi: Math.round(d.upi),
        bank: Math.round(d.bank),
      })),
      monthlyModeBreakdown: [
        { name: "Cash", value: Math.round(monthlyModeMap.CASH), color: "#10B981" },
        { name: "UPI", value: Math.round(monthlyModeMap.UPI), color: "#3B82F6" },
        { name: "Bank Transfer", value: Math.round(monthlyModeMap.BANK_TRANSFER), color: "#8B5CF6" },
      ],
    },
    readyWorks: readyWorks.slice(0, 5),
    recentInvoices: invoices.slice(0, 6),
    recentExpenses: expenses.slice(0, 5),
  });
}

