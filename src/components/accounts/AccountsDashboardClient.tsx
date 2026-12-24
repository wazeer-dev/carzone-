"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Banknote,
  Building2,
  HandCoins,
  Landmark,
  QrCode,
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
import { Modal } from "@/components/ui/Modal";
import { PaymentStatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { UpiQrModal } from "@/components/accounts/UpiQrModal";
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
  const { showToast } = useToast();
  const [data, setData] = useState<AccountsDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [quickUpiOpen, setQuickUpiOpen] = useState(false);
  const [quickAmount, setQuickAmount] = useState("500");
  const [quickName, setQuickName] = useState("Walk-in Customer");
  const [upiModal, setUpiModal] = useState<{
    amount: number;
    reference: string;
    customerName: string;
    invoiceId?: string;
  } | null>(null);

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
          <button
            type="button"
            onClick={() => setQuickUpiOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            <QrCode className="h-3.5 w-3.5" />
            Receive UPI QR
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

          <button
            type="button"
            onClick={() => setQuickUpiOpen(true)}
            className="flex w-full items-center justify-between rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-left transition-colors hover:border-blue-300 hover:bg-blue-100/70"
          >
            <div>
              <p className="text-xs font-medium text-blue-800">
                UPI Collected Today <span className="ml-1 text-[10px] font-semibold underline">Tap for QR</span>
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {formatINR(kpis.todayUpi, false)}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <Smartphone className="h-5 w-5" />
            </div>
          </button>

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
                  {inv.balanceDue > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setUpiModal({
                          amount: inv.balanceDue,
                          reference: inv.invoiceNumber,
                          customerName: inv.customerName,
                          invoiceId: inv.id,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      <QrCode className="h-3 w-3" /> QR
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Receive UPI Setup Modal */}
      <Modal
        open={quickUpiOpen}
        onClose={() => setQuickUpiOpen(false)}
        title="Receive UPI Payment"
        subtitle="Enter an amount or tap an unpaid invoice to show a live scannable UPI QR code."
        maxWidth="md"
      >
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = Number(quickAmount);
              if (!Number.isFinite(amt) || amt <= 0) {
                showToast("Enter a valid amount greater than ₹0", "error");
                return;
              }
              setQuickUpiOpen(false);
              setUpiModal({
                amount: amt,
                reference: `UPI-${Date.now().toString().slice(-5)}`,
                customerName: quickName.trim() || "Walk-in Customer",
              });
            }}
            className="space-y-3"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Customer Name
              </label>
              <input
                type="text"
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
                placeholder="Walk-in Customer"
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Amount to Receive (₹) *
              </label>
              <input
                type="number"
                min={1}
                step="0.01"
                required
                value={quickAmount}
                onChange={(e) => setQuickAmount(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
              />
            </div>
            <button
              type="submit"
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <QrCode className="h-4 w-4" />
              Show UPI QR Code
            </button>
          </form>

          {recentInvoices.some((inv) => inv.balanceDue > 0) && (
            <div className="border-t border-slate-200 pt-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Or Collect Open Invoice
              </p>
              <div className="space-y-1.5">
                {recentInvoices
                  .filter((inv) => inv.balanceDue > 0)
                  .map((inv) => (
                    <button
                      key={inv.id}
                      type="button"
                      onClick={() => {
                        setQuickUpiOpen(false);
                        setUpiModal({
                          amount: inv.balanceDue,
                          reference: inv.invoiceNumber,
                          customerName: inv.customerName,
                          invoiceId: inv.id,
                        });
                      }}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs hover:border-blue-300 hover:bg-blue-50"
                    >
                      <span>
                        <strong className="font-mono">{inv.invoiceNumber}</strong> · {inv.customerName}
                      </span>
                      <span className="font-mono font-bold text-blue-700">
                        {formatINR(inv.balanceDue, false)}
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      </Modal>

      <UpiQrModal
        open={Boolean(upiModal)}
        onClose={() => setUpiModal(null)}
        amount={upiModal?.amount ?? 0}
        reference={upiModal?.reference ?? "CARZONE-UPI"}
        customerName={upiModal?.customerName}
        note={
          upiModal?.invoiceId
            ? `Payment for ${upiModal.reference}`
            : `UPI receipt from ${upiModal?.customerName ?? "Customer"}`
        }
        confirmLabel={
          upiModal?.invoiceId ? "Mark Invoice Paid" : "Record UPI Receipt"
        }
        onConfirmPaid={async ({ utr, simulated }) => {
          if (!upiModal) return;
          const refText = utr
            ? simulated
              ? `UPI Demo Ref: ${utr}`
              : `UPI UTR: ${utr}`
            : "UPI QR confirmed";

          if (upiModal.invoiceId) {
            const res = await fetch(`/api/accounts/invoices/${upiModal.invoiceId}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                amount: upiModal.amount,
                paymentMode: "UPI",
                notes: refText,
              }),
            });
            const json = await res.json();
            if (!res.ok) {
              showToast(json.error || "Failed to update invoice", "error");
              throw new Error(json.error || "Failed to update invoice");
            }
            showToast(`Paid ${upiModal.reference} via UPI`, "success");
          } else {
            const res = await fetch("/api/accounts/ledgers", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "SETTLE_CUSTOMER",
                partyType: "CUSTOMER",
                partyName: upiModal.customerName,
                amount: upiModal.amount,
                paymentMode: "UPI",
                reference: utr || upiModal.reference,
                notes: refText,
              }),
            });
            const json = await res.json();
            if (!res.ok) {
              showToast(json.error || "Failed to record UPI receipt", "error");
              throw new Error(json.error || "Failed to record UPI receipt");
            }
            showToast(
              `Received ${formatINR(upiModal.amount, false)} via UPI`,
              "success"
            );
          }
          await loadData();
        }}
      />
    </div>
  );
}
