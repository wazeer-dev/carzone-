"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  IndianRupee,
  PackageOpen,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Wrench,
} from "lucide-react";
import {
  Area,
  AreaChart,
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
import { DeadlineAlertBadge, WorkStatusBadge } from "@/components/ui/StatusBadge";
import { formatCompactINR, formatDateTime, formatINR } from "@/lib/format";

interface DashboardData {
  kpis: {
    todaySales: number;
    todayInvoicesCount: number;
    monthlyRevenue: number;
    monthlyExpenses: number;
    netProfit: number;
    activeWorksCount: number;
    overdueWorksCount: number;
    dueSoonWorksCount: number;
    lowStockCount: number;
    totalProductsCount: number;
  };
  charts: {
    revenueVsExpenses: Array<{
      key: string;
      label: string;
      revenue: number;
      expenses: number;
      profit: number;
    }>;
    topAccessories: Array<{
      name: string;
      shortName: string;
      sku: string;
      units: number;
      revenue: number;
    }>;
    workStatusBreakdown: Array<{
      name: string;
      value: number;
      color: string;
    }>;
  };
  alerts: {
    urgentWorks: Array<{
      id: string;
      jobNumber: string;
      vehicleNumber: string;
      customerName: string;
      carMakeModel: string;
      assignedTechnician: string;
      status: string;
      deadline: string;
    }>;
    lowStockProducts: Array<{
      id: string;
      sku: string;
      name: string;
      category: string;
      stock: number;
      lowStockThreshold: number;
      unit: string;
    }>;
  };
}

export function AdminDashboardClient() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/dashboard", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    loadDashboard();
  }, [loadDashboard]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-800/70" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/70"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
        Unable to load dashboard analytics. Please refresh the page.
      </div>
    );
  }

  const { kpis, charts, alerts } = data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-white">
            Admin Overview
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Sales, fitment deadlines, and catalog stock health
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0F1623] px-3 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link
            href="/admin/inventory"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0F1623] px-3.5 text-xs font-medium text-slate-200 hover:border-slate-700 hover:text-white"
          >
            Manage Products &amp; Prices
          </Link>
          <Link
            href="/admin/works"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-500"
          >
            <Wrench className="h-3.5 w-3.5" />
            Work Pipeline
          </Link>
        </div>
      </div>

      {/* 7 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Today's Sales"
          value={formatINR(kpis.todaySales, false)}
          subtitle={`${kpis.todayInvoicesCount} GST invoice(s) issued today`}
          icon={IndianRupee}
          accent="blue"
        />
        <KpiCard
          title="Monthly Revenue"
          value={formatINR(kpis.monthlyRevenue, false)}
          subtitle="Gross billed revenue this month"
          icon={TrendingUp}
          accent="emerald"
        />
        <KpiCard
          title="Monthly Expenses"
          value={formatINR(kpis.monthlyExpenses, false)}
          subtitle="Shop expenses & supplier bills"
          icon={TrendingDown}
          accent="amber"
        />
        <KpiCard
          title="Net Profit (Month)"
          value={formatINR(kpis.netProfit, false)}
          subtitle={kpis.netProfit >= 0 ? "Positive operating margin" : "Operating deficit"}
          icon={IndianRupee}
          accent={kpis.netProfit >= 0 ? "emerald" : "rose"}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          title="Active Works"
          value={String(kpis.activeWorksCount)}
          subtitle={`${kpis.dueSoonWorksCount} due within 2 hours`}
          icon={Wrench}
          accent="blue"
        />
        <KpiCard
          title="Overdue Works"
          value={String(kpis.overdueWorksCount)}
          subtitle={
            kpis.overdueWorksCount > 0
              ? "Requires immediate bay priority"
              : "All active jobs are on schedule"
          }
          icon={AlertTriangle}
          accent={kpis.overdueWorksCount > 0 ? "rose" : "emerald"}
        />
        <KpiCard
          title="Low Stock Items"
          value={String(kpis.lowStockCount)}
          subtitle={`Out of ${kpis.totalProductsCount} active catalog SKUs`}
          icon={PackageOpen}
          accent={kpis.lowStockCount > 0 ? "amber" : "emerald"}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Revenue vs Expenses Chart */}
        <div className="rounded-xl border border-slate-800/90 bg-[#0F1623] p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">
                Revenue vs. Expenses (6 Months)
              </h2>
              <p className="text-xs text-slate-400">
                Monthly gross billing compared against shop &amp; purchase outflows
              </p>
            </div>
          </div>
          <div className="h-72 w-full">
            {mounted && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={charts.revenueVsExpenses}
                  margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#F59E0B" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="label" stroke="#94A3B8" fontSize={12} />
                  <YAxis
                    stroke="#94A3B8"
                    fontSize={12}
                    tickFormatter={(v) => formatCompactINR(Number(v))}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0F172A",
                      borderColor: "#334155",
                      borderRadius: "12px",
                      color: "#F8FAFC",
                    }}
                    formatter={(value) => formatINR(Number(value ?? 0), false)}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue"
                    stroke="#3B82F6"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#revGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="expenses"
                    name="Expenses"
                    stroke="#F59E0B"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#expGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Work Completion Breakdown */}
        <div className="rounded-xl border border-slate-800/90 bg-[#0F1623] p-5">
          <div className="mb-3">
            <h2 className="text-base font-semibold text-white">
              Work Completion Status
            </h2>
            <p className="text-xs text-slate-400">
              Live fitment pipeline breakdown
            </p>
          </div>
          <div className="h-56 w-full">
            {mounted && (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.workStatusBreakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={4}
                  >
                    {charts.workStatusBreakdown.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0F172A",
                      borderColor: "#334155",
                      borderRadius: "12px",
                      color: "#F8FAFC",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {charts.workStatusBreakdown.map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs"
              >
                <span className="flex items-center gap-2 text-slate-300">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  {item.name}
                </span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top Selling Accessories + Urgent Alerts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Top-Selling Car Accessories */}
        <div className="rounded-xl border border-slate-800/90 bg-[#0F1623] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">
                Top-Selling Car Accessories
              </h2>
              <p className="text-xs text-slate-400">
                Ranked by invoiced sales value (INR)
              </p>
            </div>
            <Link
              href="/admin/inventory"
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              Catalog <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {charts.topAccessories.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-400">
              No accessory sales recorded yet.
            </p>
          ) : (
            <div className="h-72 w-full">
              {mounted && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={charts.topAccessories}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
                    <XAxis
                      type="number"
                      stroke="#94A3B8"
                      fontSize={11}
                      tickFormatter={(v) => formatCompactINR(Number(v))}
                    />
                    <YAxis
                      type="category"
                      dataKey="shortName"
                      width={150}
                      stroke="#CBD5E1"
                      fontSize={11}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0F172A",
                        borderColor: "#334155",
                        borderRadius: "12px",
                        color: "#F8FAFC",
                      }}
                      formatter={(val) => formatINR(Number(val ?? 0), false)}
                    />
                    <Bar
                      dataKey="revenue"
                      name="Sales Value"
                      fill="#3B82F6"
                      radius={[0, 6, 6, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          )}
        </div>

        {/* Urgent Works & Low Stock Watchlist */}
        <div className="space-y-6">
          {/* Deadline Watchlist */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0F1623] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-rose-400" />
                <h2 className="text-base font-semibold text-white">
                  Urgent &amp; Overdue Deadlines
                </h2>
              </div>
              <Link
                href="/admin/works"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
              >
                Open Pipeline <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {alerts.urgentWorks.length === 0 ? (
              <p className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-4 text-xs text-emerald-300">
                All active vehicles are comfortably ahead of deadline.
              </p>
            ) : (
              <div className="space-y-2.5">
                {alerts.urgentWorks.map((w) => (
                  <div
                    key={w.id}
                    className="flex flex-col gap-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-white">
                          {w.vehicleNumber}
                        </span>
                        <span className="text-xs text-slate-400">· {w.carMakeModel}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {w.customerName} · Tech: {w.assignedTechnician} · Due{" "}
                        {formatDateTime(w.deadline)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <WorkStatusBadge status={w.status} />
                      <DeadlineAlertBadge deadline={w.deadline} status={w.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Low Stock Watchlist */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0F1623] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PackageOpen className="h-4 w-4 text-amber-400" />
                <h2 className="text-base font-semibold text-white">
                  Low Stock SKU Alerts
                </h2>
              </div>
              <Link
                href="/admin/inventory"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
              >
                Restock Catalog <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {alerts.lowStockProducts.length === 0 ? (
              <p className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-4 text-xs text-emerald-300">
                All SKUs are above low-stock thresholds.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {alerts.lowStockProducts.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-amber-500/20 bg-amber-500/5 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate text-xs font-semibold text-slate-100">
                        {p.name}
                      </p>
                      <p className="font-mono text-[11px] text-slate-400">{p.sku}</p>
                    </div>
                    <span className="shrink-0 rounded-lg border border-amber-500/35 bg-amber-500/15 px-2 py-1 font-mono text-xs font-bold text-amber-300">
                      {p.stock} {p.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

