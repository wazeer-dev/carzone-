import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { toISTDateKey } from "@/lib/format";

export async function GET() {
  const auth = await requireApiRole(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const now = new Date();
  const todayKey = toISTDateKey(now);
  const currentMonthKey = todayKey.slice(0, 7); // YYYY-MM

  const [invoices, expenses, works, products, invoiceItems] = await Promise.all([
    prisma.invoice.findMany({
      orderBy: { invoiceDate: "asc" },
      select: {
        id: true,
        invoiceNumber: true,
        invoiceDate: true,
        grandTotal: true,
        totalGst: true,
        paymentStatus: true,
      },
    }),
    prisma.expense.findMany({
      orderBy: { expenseDate: "asc" },
      select: {
        id: true,
        expenseDate: true,
        totalAmount: true,
        category: true,
      },
    }),
    prisma.workJob.findMany({
      orderBy: { deadline: "asc" },
      include: { invoice: { select: { id: true, invoiceNumber: true } } },
    }),
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: { stock: "asc" },
    }),
    prisma.invoiceItem.findMany({
      select: {
        name: true,
        sku: true,
        quantity: true,
        total: true,
      },
    }),
  ]);

  let todaySales = 0;
  let todayInvoicesCount = 0;
  let monthlyRevenue = 0;

  for (const inv of invoices) {
    const key = toISTDateKey(inv.invoiceDate);
    if (key === todayKey) {
      todaySales += inv.grandTotal;
      todayInvoicesCount += 1;
    }
    if (key.startsWith(currentMonthKey)) {
      monthlyRevenue += inv.grandTotal;
    }
  }

  let monthlyExpenses = 0;
  for (const exp of expenses) {
    const key = toISTDateKey(exp.expenseDate);
    if (key.startsWith(currentMonthKey)) {
      monthlyExpenses += exp.totalAmount;
    }
  }

  const netProfit = monthlyRevenue - monthlyExpenses;

  const activeWorks = works.filter((w) => w.status !== "COMPLETED");
  const overdueWorks = activeWorks.filter((w) => w.deadline.getTime() < now.getTime());
  const dueSoonWorks = activeWorks.filter((w) => {
    const diff = w.deadline.getTime() - now.getTime();
    return diff >= 0 && diff <= 2 * 60 * 60 * 1000;
  });
  const pendingCount = works.filter(
    (w) => w.status === "PENDING" && w.deadline.getTime() >= now.getTime()
  ).length;
  const inProgressCount = works.filter(
    (w) => w.status === "IN_PROGRESS" && w.deadline.getTime() >= now.getTime()
  ).length;
  const completedCount = works.filter((w) => w.status === "COMPLETED").length;

  const lowStockProducts = products.filter((p) => p.stock <= p.lowStockThreshold);

  // Build last 6 months Revenue vs Expenses chart series
  const monthBuckets: Array<{
    key: string;
    label: string;
    revenue: number;
    expenses: number;
    profit: number;
  }> = [];

  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const key = `${y}-${m}`;
    const label = d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
    monthBuckets.push({ key, label, revenue: 0, expenses: 0, profit: 0 });
  }

  const bucketMap = new Map(monthBuckets.map((b) => [b.key, b]));
  for (const inv of invoices) {
    const mKey = toISTDateKey(inv.invoiceDate).slice(0, 7);
    const bucket = bucketMap.get(mKey);
    if (bucket) bucket.revenue += inv.grandTotal;
  }
  for (const exp of expenses) {
    const mKey = toISTDateKey(exp.expenseDate).slice(0, 7);
    const bucket = bucketMap.get(mKey);
    if (bucket) bucket.expenses += exp.totalAmount;
  }
  for (const b of monthBuckets) {
    b.revenue = Math.round(b.revenue);
    b.expenses = Math.round(b.expenses);
    b.profit = Math.round(b.revenue - b.expenses);
  }

  // Top-selling accessories (excluding labor lines without SKU unless no SKUs)
  const productAgg = new Map<
    string,
    { name: string; sku: string; units: number; revenue: number }
  >();
  for (const item of invoiceItems) {
    if (!item.sku) continue;
    const prev = productAgg.get(item.sku) ?? {
      name: item.name,
      sku: item.sku,
      units: 0,
      revenue: 0,
    };
    prev.units += item.quantity;
    prev.revenue += item.total;
    productAgg.set(item.sku, prev);
  }
  const topAccessories = Array.from(productAgg.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6)
    .map((p) => ({
      ...p,
      shortName: p.name.length > 24 ? `${p.name.slice(0, 22)}…` : p.name,
      revenue: Math.round(p.revenue),
    }));

  const workStatusBreakdown = [
    { name: "Pending", value: pendingCount, color: "#64748B" },
    { name: "In Progress", value: inProgressCount, color: "#3B82F6" },
    { name: "Overdue", value: overdueWorks.length, color: "#EF4444" },
    { name: "Completed", value: completedCount, color: "#10B981" },
  ];

  return NextResponse.json({
    kpis: {
      todaySales: Math.round(todaySales),
      todayInvoicesCount,
      monthlyRevenue: Math.round(monthlyRevenue),
      monthlyExpenses: Math.round(monthlyExpenses),
      netProfit: Math.round(netProfit),
      activeWorksCount: activeWorks.length,
      overdueWorksCount: overdueWorks.length,
      dueSoonWorksCount: dueSoonWorks.length,
      lowStockCount: lowStockProducts.length,
      totalProductsCount: products.length,
    },
    charts: {
      revenueVsExpenses: monthBuckets,
      topAccessories,
      workStatusBreakdown,
    },
    alerts: {
      urgentWorks: [...overdueWorks, ...dueSoonWorks].slice(0, 6),
      lowStockProducts: lowStockProducts.slice(0, 6),
    },
  });
}

