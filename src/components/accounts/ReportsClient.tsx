"use client";

import React, { useState } from "react";
import {
  BookOpenCheck,
  CalendarRange,
  Download,
  FileSpreadsheet,
  Package,
  ReceiptIndianRupee,
  TrendingUp,
  Wrench,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { toISTDateKey } from "@/lib/format";

interface ReportDef {
  id: string;
  title: string;
  subtitle: string;
  sheetsInfo: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  usesDateRange: boolean;
}

const REPORTS: ReportDef[] = [
  {
    id: "sales-gst-register",
    title: "1. Sales & GST Register (GSTR-1 Style)",
    subtitle:
      "Invoice number, date, customer GSTIN, vehicle no, taxable value, CGST/SGST/IGST, total, payment status & mode.",
    sheetsInfo: "2 Sheets: GSTR-1 Sales Register + HSN Summary",
    icon: ReceiptIndianRupee,
    accent: "text-emerald-700 bg-emerald-50 border-emerald-200",
    usesDateRange: true,
  },
  {
    id: "profit-loss-expenses",
    title: "2. Monthly Profit & Loss & Expenses Sheet",
    subtitle:
      "Executive P&L summary (revenue, GST, purchases, shop expenses, net profit margin) plus itemized expense register.",
    sheetsInfo: "3 Sheets: P&L Summary + Category Breakdown + Expenses",
    icon: TrendingUp,
    accent: "text-blue-700 bg-blue-50 border-blue-200",
    usesDateRange: true,
  },
  {
    id: "inventory-valuation",
    title: "3. Inventory Stock Valuation Report",
    subtitle:
      "Complete car accessories catalog with stock levels, purchase cost valuation, retail valuation, and low-stock flags.",
    sheetsInfo: "1 Sheet: Full Active SKU Stock Valuation",
    icon: Package,
    accent: "text-amber-700 bg-amber-50 border-amber-200",
    usesDateRange: false,
  },
  {
    id: "work-pipeline",
    title: "4. Work Pipeline & Completion Report",
    subtitle:
      "All fitment jobs with vehicle number, customer, technician, exact deadline, completed timestamp, SLA status, and invoice link.",
    sheetsInfo: "1 Sheet: Work Pipeline & Deadline SLA Report",
    icon: Wrench,
    accent: "text-violet-700 bg-violet-50 border-violet-200",
    usesDateRange: true,
  },
  {
    id: "ledger-statement",
    title: "5. Customer & Supplier Ledger Statement",
    subtitle:
      "Outstanding Customer Udhaar receivables, Supplier payable balances, and detailed Debit/Credit ledger transactions.",
    sheetsInfo: "3 Sheets: Receivables + Payables + Detailed Ledger",
    icon: BookOpenCheck,
    accent: "text-cyan-700 bg-cyan-50 border-cyan-200",
    usesDateRange: true,
  },
];

export function ReportsClient() {
  const { showToast } = useToast();
  const today = toISTDateKey(new Date());
  const firstOfMonth = `${today.slice(0, 8)}01`;

  const [startDate, setStartDate] = useState(firstOfMonth);
  const [endDate, setEndDate] = useState(today);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  function applyPreset(preset: "TODAY" | "THIS_MONTH" | "LAST_MONTH" | "ALL") {
    const now = new Date();
    if (preset === "TODAY") {
      const k = toISTDateKey(now);
      setStartDate(k);
      setEndDate(k);
      return;
    }
    if (preset === "THIS_MONTH") {
      const k = toISTDateKey(now);
      setStartDate(`${k.slice(0, 8)}01`);
      setEndDate(k);
      return;
    }
    if (preset === "LAST_MONTH") {
      const firstLast = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const endLast = new Date(now.getFullYear(), now.getMonth(), 0);
      setStartDate(toISTDateKey(firstLast));
      setEndDate(toISTDateKey(endLast));
      return;
    }
    setStartDate("");
    setEndDate("");
  }

  async function handleDownload(report: ReportDef) {
    setDownloadingId(report.id);
    try {
      const params = new URLSearchParams();
      if (report.usesDateRange) {
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
      }

      const url = `/api/accounts/reports/${report.id}?${params.toString()}`;
      const res = await fetch(url);
      if (!res.ok) {
        showToast("Failed to generate Excel workbook", "error");
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] || `CarZone-${report.id}.xlsx`;

      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

      showToast(`Downloaded ${filename}`, "success");
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          1-Click Excel (.xlsx) Export Center
        </h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Generate CA-ready GSTR-1 registers, P&amp;L sheets, stock valuations, SLA pipelines, and ledger statements
        </p>
      </div>

      {/* Date Range Selector */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <CalendarRange className="h-3.5 w-3.5 text-emerald-600" />
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs text-slate-500">Presets:</span>
            {[
              { key: "TODAY" as const, label: "Today" },
              { key: "THIS_MONTH" as const, label: "This Month" },
              { key: "LAST_MONTH" as const, label: "Last Month" },
              { key: "ALL" as const, label: "All History" },
            ].map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => applyPreset(p.key)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 5 Report Export Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {REPORTS.map((report) => {
          const Icon = report.icon;
          const isBusy = downloadingId === report.id;
          return (
            <div
              key={report.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-all hover:border-emerald-300"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border ${report.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                    <FileSpreadsheet className="h-3 w-3 text-emerald-600" />
                    .XLSX
                  </span>
                </div>

                <h2 className="mt-4 text-base font-semibold text-slate-900">
                  {report.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  {report.subtitle}
                </p>
              </div>

              <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <span className="text-[11px] font-medium text-slate-500">
                  {report.sheetsInfo}
                </span>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleDownload(report)}
                  className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  {isBusy ? "Exporting..." : "Download .xlsx"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
