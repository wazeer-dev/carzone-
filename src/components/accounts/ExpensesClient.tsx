"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Building2, Plus, Receipt, Trash2, Wallet } from "lucide-react";
import { DataColumn, DataTable } from "@/components/ui/DataTable";
import { KpiCard } from "@/components/ui/KpiCard";
import { Modal } from "@/components/ui/Modal";
import { PaymentStatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDate, formatINR, formatPaymentMode, toISTDateKey } from "@/lib/format";
import { EXPENSE_CATEGORIES, type PaymentMode } from "@/types";

interface ExpenseDTO {
  id: string;
  expenseNumber: string;
  expenseDate: string;
  type: "SHOP_EXPENSE" | "SUPPLIER_PURCHASE";
  category: string;
  title: string;
  vendorName: string | null;
  billNumber: string | null;
  amount: number;
  gstAmount: number;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: string;
  paymentMode: string;
}

export function ExpensesClient() {
  const { showToast } = useToast();
  const [expenses, setExpenses] = useState<ExpenseDTO[]>([]);
  const [totals, setTotals] = useState({
    totalAmount: 0,
    shopExpenses: 0,
    supplierBills: 0,
    inputGst: 0,
  });
  const [loading, setLoading] = useState(true);

  // Filters
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [modeFilter, setModeFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  // Modal Form
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [expType, setExpType] = useState<"SHOP_EXPENSE" | "SUPPLIER_PURCHASE">("SHOP_EXPENSE");
  const [expenseDate, setExpenseDate] = useState(() => toISTDateKey(new Date()));
  const [category, setCategory] = useState<string>("Tea & Misc");
  const [title, setTitle] = useState("");
  const [vendorName, setVendorName] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [gstAmount, setGstAmount] = useState("0");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");
  const [paidOption, setPaidOption] = useState<"FULL" | "PARTIAL" | "UNPAID">("FULL");
  const [partialPaid, setPartialPaid] = useState("0");
  const [notes, setNotes] = useState("");

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (startDate) qs.set("startDate", startDate);
      if (endDate) qs.set("endDate", endDate);
      if (categoryFilter !== "ALL") qs.set("category", categoryFilter);
      if (typeFilter !== "ALL") qs.set("type", typeFilter);
      if (modeFilter !== "ALL") qs.set("paymentMode", modeFilter);

      const res = await fetch(`/api/accounts/expenses?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setExpenses(data.expenses || []);
        if (data.totals) setTotals(data.totals);
      }
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, categoryFilter, typeFilter, modeFilter]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  async function handleCreateExpense(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const baseAmt = Number(amount) || 0;
      const gstAmt = Number(gstAmount) || 0;
      const total = baseAmt + gstAmt;
      const paidAmt =
        paymentMode === "CREDIT" || paidOption === "UNPAID"
          ? 0
          : paidOption === "FULL"
            ? total
            : Math.min(Number(partialPaid) || 0, total);

      const res = await fetch("/api/accounts/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expenseDate: new Date(`${expenseDate}T12:00:00+05:30`).toISOString(),
          type: expType,
          category,
          title,
          vendorName: vendorName || null,
          billNumber: billNumber || null,
          amount: baseAmt,
          gstAmount: gstAmt,
          paidAmount: paidAmt,
          paymentMode: paidOption === "UNPAID" ? "CREDIT" : paymentMode,
          notes: notes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to save entry", "error");
        return;
      }

      showToast(`Recorded ${data.expense.expenseNumber}`, "success");
      setModalOpen(false);
      setTitle("");
      setVendorName("");
      setBillNumber("");
      setAmount("");
      setGstAmount("0");
      setNotes("");
      await loadExpenses();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(exp: ExpenseDTO) {
    if (!window.confirm(`Delete ${exp.expenseNumber} (${exp.title})?`)) return;
    const res = await fetch(`/api/accounts/expenses/${exp.id}`, { method: "DELETE" });
    if (!res.ok) {
      showToast("Failed to delete expense", "error");
      return;
    }
    showToast(`Deleted ${exp.expenseNumber}`, "info");
    await loadExpenses();
  }

  const columns: DataColumn<ExpenseDTO>[] = [
    {
      key: "expenseNumber",
      header: "Ref & Date",
      sortable: true,
      sortValue: (e) => e.expenseDate,
      render: (e) => (
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-slate-900">
              {e.expenseNumber}
            </span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                e.type === "SUPPLIER_PURCHASE"
                  ? "bg-violet-50 text-violet-700"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {e.type === "SUPPLIER_PURCHASE" ? "Supplier Bill" : "Shop Expense"}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {formatDate(e.expenseDate)}
          </p>
        </div>
      ),
    },
    {
      key: "title",
      header: "Description & Vendor",
      render: (e) => (
        <div className="max-w-xs">
          <p className="text-xs font-semibold text-slate-900">{e.title}</p>
          <p className="text-[11px] text-slate-500">
            {e.category}
            {e.vendorName ? ` · ${e.vendorName}` : ""}
            {e.billNumber ? ` (${e.billNumber})` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "totalAmount",
      header: "Amount",
      align: "right",
      sortable: true,
      sortValue: (e) => e.totalAmount,
      render: (e) => (
        <div className="text-right font-mono tabular-nums">
          <div className="text-xs font-bold text-slate-900">
            {formatINR(e.totalAmount, false)}
          </div>
          {e.gstAmount > 0 && (
            <div className="text-[10px] text-emerald-700">
              Incl. GST {formatINR(e.gstAmount, false)}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status & Mode",
      align: "center",
      render: (e) => (
        <div className="inline-flex flex-col items-center gap-1">
          <PaymentStatusBadge status={e.paymentStatus} />
          <span className="text-[10px] text-slate-500">
            {formatPaymentMode(e.paymentMode)}
          </span>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (e) => (
        <button
          type="button"
          onClick={() => handleDelete(e)}
          aria-label={`Delete ${e.expenseNumber}`}
          className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Expenses &amp; Supplier Purchase Bills
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Record daily showroom overheads, salaries, tools, and vendor inventory purchase bills
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Add Expense / Purchase Bill
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Filtered Total Outflow"
          value={formatINR(totals.totalAmount, false)}
          subtitle={`${expenses.length} recorded entries`}
          icon={Wallet}
          accent="amber"
        />
        <KpiCard
          title="Shop Operating Expenses"
          value={formatINR(totals.shopExpenses, false)}
          subtitle="Rent, power, salary, tools, tea"
          icon={Receipt}
          accent="blue"
        />
        <KpiCard
          title="Supplier Purchase Bills"
          value={formatINR(totals.supplierBills, false)}
          subtitle="Stock restock vendor bills"
          icon={Building2}
          accent="violet"
        />
        <KpiCard
          title="Input GST Credit"
          value={formatINR(totals.inputGst, false)}
          subtitle="GST paid on bills"
          icon={Receipt}
          accent="emerald"
        />
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-500">
            From Date
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-500">
            To Date
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-500">
            Type
          </label>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
          >
            <option value="ALL">All Types</option>
            <option value="SHOP_EXPENSE">Shop Expense</option>
            <option value="SUPPLIER_PURCHASE">Supplier Purchase</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-500">
            Category
          </label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
          >
            <option value="ALL">All Categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-500">
            Payment Mode
          </label>
          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
          >
            <option value="ALL">All Modes</option>
            <option value="CASH">Cash</option>
            <option value="UPI">UPI</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
            <option value="CREDIT">Credit</option>
          </select>
        </div>
        {(startDate || endDate || categoryFilter !== "ALL" || typeFilter !== "ALL" || modeFilter !== "ALL") && (
          <button
            type="button"
            onClick={() => {
              setStartDate("");
              setEndDate("");
              setCategoryFilter("ALL");
              setTypeFilter("ALL");
              setModeFilter("ALL");
            }}
            className="h-9 rounded-lg border border-slate-200 px-3 text-xs text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            Reset
          </button>
        )}
      </div>

      {loading && expenses.length === 0 ? (
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : (
        <DataTable
          data={expenses}
          columns={columns}
          keyExtractor={(e) => e.id}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search ref, title, vendor, bill #..."
          searchFilter={(e, q) =>
            `${e.expenseNumber} ${e.title} ${e.category} ${e.vendorName ?? ""} ${e.billNumber ?? ""}`
              .toLowerCase()
              .includes(q)
          }
        />
      )}

      {/* Add Expense / Purchase Bill Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Expense or Supplier Purchase Bill"
        subtitle="Supplier Purchase Bills automatically update the Supplier Payable Ledger"
        maxWidth="xl"
      >
        <form onSubmit={handleCreateExpense} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => {
                setExpType("SHOP_EXPENSE");
                setCategory("Tea & Misc");
              }}
              className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                expType === "SHOP_EXPENSE"
                  ? "bg-emerald-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Daily Shop Expense
            </button>
            <button
              type="button"
              onClick={() => {
                setExpType("SUPPLIER_PURCHASE");
                setCategory("Stock Purchase");
              }}
              className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                expType === "SUPPLIER_PURCHASE"
                  ? "bg-emerald-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Supplier Stock Purchase Bill
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Date *
              </label>
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Description / Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                expType === "SUPPLIER_PURCHASE"
                  ? "e.g., Osram LED & Horn Restock Lot #45"
                  : "e.g., Shop Electricity Bill or Staff Tea & Snacks"
              }
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {expType === "SUPPLIER_PURCHASE" ? "Supplier Name *" : "Vendor / Payee"}
              </label>
              <input
                type="text"
                required={expType === "SUPPLIER_PURCHASE"}
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                placeholder="e.g., Kochi Auto Sound Distributors"
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Bill / Invoice No
              </label>
              <input
                type="text"
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value)}
                placeholder="Vendor bill reference"
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Base Amount (₹) *
              </label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Input GST (₹)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={gstAmount}
                onChange={(e) => setGstAmount(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Payment Status
              </label>
              <select
                value={paidOption}
                onChange={(e) =>
                  setPaidOption(e.target.value as "FULL" | "PARTIAL" | "UNPAID")
                }
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
              >
                <option value="FULL">Paid in Full</option>
                <option value="PARTIAL">Partial Paid</option>
                <option value="UNPAID">Unpaid (On Credit)</option>
              </select>
            </div>
          </div>

          {paidOption !== "UNPAID" && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Payment Mode
                </label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                </select>
              </div>
              {paidOption === "PARTIAL" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Paid Amount (₹)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={partialPaid}
                    onChange={(e) => setPartialPaid(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-10 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 rounded-lg bg-emerald-600 px-5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting ? "Saving..." : "Save Record"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

