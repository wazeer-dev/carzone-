"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Banknote,
  Building2,
  HandCoins,
  Landmark,
  ReceiptIndianRupee,
  RefreshCw,
  Smartphone,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { KpiCard } from "@/components/ui/KpiCard";
import { PaymentStatusBadge } from "@/components/ui/StatusBadge";
import { formatCompactINR, formatDate, formatINR, formatPaymentMode } from "@/lib/format";

interface AccountsDashboardData {
  kpis: {
    totalReceivables: number;
    totalPayables: number;
    todayCash: number;
    todayUpi: number;
    todayBank: number;
    todayTotalCollected: number;
    monthlyGstCollected: number;
    monthlyCgst: number;
    monthlySgst: number;
    monthlyIgst: number;
    monthlyRevenue: number;
    monthlyExpenses: number;
    netProfitLoss: number;
    readyToBillCount: number;
  };
  charts: {
    dailyCollections: Array<{
      dateKey: string;
      label: string;
      cash: number;
      upi: number;
      bank: number;
    }>;
    monthlyModeBreakdown: Array<{
      name: string;
      value: number;
      color: string;
    }>;
  };
  readyWorks: Array<{
    id: string;
    jobNumber: string;
    vehicleNumber: string;
    customerName: string;
    carMakeModel: string;
    laborCharge: number;
    items: Array<{ quantity: number; unitPrice: number }>;
  }>;
  recentInvoices: Array<{
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    customerName: string;
    grandTotal: number;
    balanceDue: number;
    paymentStatus: string;
    paymentMode: string;
  }>;
  recentExpenses: Array<{
    id: string;
    expenseNumber: string;
    expenseDate: string;
    title: string;
    category: string;
    totalAmount: number;
    paymentMode: string;
  }>;
}

export function AccountsDashboardClient() {
  const [data, setData] = useState<AccountsDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/accounts/dashboard", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    loadData();
  }, [loadData]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-200" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        Failed to load accounts overview.
      </div>
    );
  }

  const { kpis, charts, readyWorks, recentInvoices } = data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Accounts Overview
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Collections, GST summary, Udhaar receivables, and supplier payables
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:border-slate-300 hover:text-slate-900"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link
            href="/accounts/products"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:border-slate-300 hover:text-slate-900"
          >
            Products &amp; Prices
          </Link>
          <Link
            href="/accounts/invoices"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <ReceiptIndianRupee className="h-3.5 w-3.5" />
            Open POS ({kpis.readyToBillCount} Ready)
          </Link>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total Receivables (Udhaar)"
          value={formatINR(kpis.totalReceivables, false)}
          subtitle="Pending customer credit balances"
          icon={HandCoins}
          accent={kpis.totalReceivables > 0 ? "amber" : "emerald"}
        />
        <KpiCard
          title="Total Payables (Suppliers)"
          value={formatINR(kpis.totalPayables, false)}
          subtitle="Outstanding vendor purchase bills"
          icon={Building2}
          accent={kpis.totalPayables > 0 ? "rose" : "emerald"}
        />
        <KpiCard
          title="Monthly GST Collected"
          value={formatINR(kpis.monthlyGstCollected, false)}
          subtitle={`CGST ${formatCompactINR(kpis.monthlyCgst)} · SGST ${formatCompactINR(kpis.monthlySgst)} · IGST ${formatCompactINR(kpis.monthlyIgst)}`}
          icon={Landmark}
          accent="emerald"
        />
        <KpiCard
          title="Monthly Net Profit / Loss"
          value={formatINR(kpis.netProfitLoss, false)}
          subtitle={`Rev ${formatCompactINR(kpis.monthlyRevenue)} vs Exp ${formatCompactINR(kpis.monthlyExpenses)}`}
          icon={TrendingUp}
          accent={kpis.netProfitLoss >= 0 ? "emerald" : "rose"}
        />
      </div>

      {/* Today's Cash vs UPI vs Bank Collections */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Today&apos;s Collections Breakdown (Cash vs. UPI vs. Bank)
            </h2>
            <p className="text-xs text-slate-500">
              Total received today across all invoices and Udhaar settlements:{" "}
              <strong className="font-mono text-emerald-700">
                {formatINR(kpis.todayTotalCollected, false)}
              </strong>
            </p>
          </div>
          <Link
            href="/accounts/ledgers"
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Daily Handover Reconciliation <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <div>
              <p className="text-xs font-medium text-emerald-800">Cash Collected Today</p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {formatINR(kpis.todayCash, false)}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Banknote className="h-5 w-5" />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50/70 p-4">
            <div>
              <p className="text-xs font-medium text-blue-800">UPI Collected Today</p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {formatINR(kpis.todayUpi, false)}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <Smartphone className="h-5 w-5" />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-violet-200 bg-violet-50/70 p-4">
            <div>
              <p className="text-xs font-medium text-violet-800">Bank Transfer Today</p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {formatINR(kpis.todayBank, false)}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
              <Wallet className="h-5 w-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-2">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              7-Day Collections by Payment Mode
            </h2>
            <p className="text-xs text-slate-500">
              Daily Cash, UPI, and Bank Transfer receipts
            </p>
          </div>
          <div className="h-64 w-full">
            {mounted && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.dailyCollections}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" stroke="#64748B" fontSize={12} />
                  <YAxis
                    stroke="#64748B"
                    fontSize={12}
                    tickFormatter={(v) => formatCompactINR(Number(v))}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#E2E8F0",
                      borderRadius: "10px",
                      color: "#0F172A",
                    }}
                    formatter={(val) => formatINR(Number(val ?? 0), false)}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="cash" name="Cash" stackId="a" fill="#10B981" />
                  <Bar dataKey="upi" name="UPI" stackId="a" fill="#3B82F6" />
                  <Bar
                    dataKey="bank"
                    name="Bank Transfer"
                    stackId="a"
                    fill="#8B5CF6"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Monthly Receipt Mix
            </h2>
            <p className="text-xs text-slate-500">
              Share of payments received this month
            </p>
          </div>
          <div className="h-52 w-full">
            {mounted && (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.monthlyModeBreakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={4}
                  >
                    {charts.monthlyModeBreakdown.map((item) => (
                      <Cell key={item.name} fill={item.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#E2E8F0",
                      borderRadius: "10px",
                      color: "#0F172A",
                    }}
                    formatter={(val) => formatINR(Number(val ?? 0), false)}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="space-y-1.5">
            {charts.monthlyModeBreakdown.map((m) => (
              <div
                key={m.name}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              >
                <span className="flex items-center gap-2 text-slate-700">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: m.color }}
                  />
                  {m.name}
                </span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatINR(m.value, false)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Ready-to-Bill Works & Recent Invoices */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Completed Works Ready for Billing
              </h2>
              <p className="text-xs text-slate-500">
                Jobs finished by Admin Fitment Pipeline awaiting GST Invoice
              </p>
            </div>
            <Link
              href="/accounts/invoices"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Convert Now <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {readyWorks.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-500">
              All completed work jobs have already been billed.
            </p>
          ) : (
            <div className="space-y-2.5">
              {readyWorks.map((w) => {
                const estSubtotal =
                  w.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0) +
                  w.laborCharge;
                return (
                  <div
                    key={w.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {w.vehicleNumber}
                        </span>
                        <span className="font-mono text-[11px] font-medium text-emerald-700">
                          {w.jobNumber}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-600">
                        {w.customerName} · {w.carMakeModel}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        ~{formatINR(estSubtotal, false)}
                      </span>
                      <Link
                        href={`/accounts/invoices?billWork=${w.id}`}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Bill Job
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Recent GST Invoices
              </h2>
              <p className="text-xs text-slate-500">Latest retail &amp; fitment bills</p>
            </div>
            <Link
              href="/accounts/invoices"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              View All <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="space-y-2.5">
            {recentInvoices.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {inv.invoiceNumber}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {formatDate(inv.invoiceDate)}
                    </span>
                  </div>
                  <p className="truncate text-xs text-slate-600">
                    {inv.customerName} · {formatPaymentMode(inv.paymentMode)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <div className="text-right">
                    <div className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {formatINR(inv.grandTotal, false)}
                    </div>
                    {inv.balanceDue > 0 && (
                      <div className="font-mono text-[10px] text-amber-700">
                        Due {formatINR(inv.balanceDue, false)}
                      </div>
                    )}
                  </div>
                  <PaymentStatusBadge status={inv.paymentStatus} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
