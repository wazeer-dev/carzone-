"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Building2,
  CheckCircle2,
  HandCoins,
  Landmark,
  Plus,
  QrCode,
  Scale,
  Smartphone,
} from "lucide-react";
import { KpiCard } from "@/components/ui/KpiCard";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { UpiQrModal } from "@/components/accounts/UpiQrModal";
import {
  formatDateTime,
  formatINR,
  formatPaymentMode,
  toISTDateKey,
} from "@/lib/format";

interface PartyAccount {
  partyName: string;
  partyPhone: string | null;
  totalBilled: number;
  totalPaid: number;
  balance: number;
  lastActivity: string;
  openInvoices?: Array<{
    id: string;
    invoiceNumber: string;
    balanceDue: number;
  }>;
  openBills?: Array<{
    id: string;
    expenseNumber: string;
    billNumber: string | null;
    totalAmount: number;
    paidAmount: number;
  }>;
}

interface LedgerEntryDTO {
  id: string;
  entryDate: string;
  partyType: string;
  partyName: string;
  entryType: string;
  transactionKind: string;
  amount: number;
  paymentMode: string;
  reference: string | null;
  notes: string | null;
}

interface ReconciliationData {
  dateKey: string;
  inflows: { cash: number; upi: number; bank: number; total: number };
  outflows: { cash: number; upi: number; bank: number; total: number };
  net: { cash: number; upi: number; bank: number; total: number };
  savedSignOff: {
    physicalCash: number;
    variance: number;
    status: string;
    notes: string | null;
    reconciledByName: string | null;
    updatedAt: string;
  } | null;
}

type LedgerTab = "CUSTOMERS" | "SUPPLIERS" | "RECONCILIATION";

export function LedgersClient() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<LedgerTab>("CUSTOMERS");
  const [dateKey, setDateKey] = useState(() => toISTDateKey(new Date()));
  const [customers, setCustomers] = useState<PartyAccount[]>([]);
  const [suppliers, setSuppliers] = useState<PartyAccount[]>([]);
  const [entries, setEntries] = useState<LedgerEntryDTO[]>([]);
  const [recon, setRecon] = useState<ReconciliationData | null>(null);
  const [loading, setLoading] = useState(true);

  // Reconciliation Form
  const [physicalCash, setPhysicalCash] = useState("");
  const [reconNotes, setReconNotes] = useState("");
  const [savingRecon, setSavingRecon] = useState(false);

  // Settle Payment Modal
  const [settleModal, setSettleModal] = useState<{
    action: "SETTLE_CUSTOMER" | "SETTLE_SUPPLIER";
    party: PartyAccount;
  } | null>(null);
  const [settleAmount, setSettleAmount] = useState("");
  const [settleMode, setSettleMode] = useState<"CASH" | "UPI" | "BANK_TRANSFER">("UPI");
  const [settleRef, setSettleRef] = useState("");
  const [settleNotes, setSettleNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [upiTarget, setUpiTarget] = useState<{
    party: PartyAccount;
    amount: number;
    reference?: string;
    notes?: string;
  } | null>(null);

  // Manual Entry Modal
  const [manualOpen, setManualOpen] = useState(false);
  const [manualPartyType, setManualPartyType] = useState<"CUSTOMER" | "SUPPLIER">("CUSTOMER");
  const [manualPartyName, setManualPartyName] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const [manualEntryType, setManualEntryType] = useState<"DEBIT" | "CREDIT">("DEBIT");
  const [manualAmount, setManualAmount] = useState("");
  const [manualNotes, setManualNotes] = useState("");

  const loadLedgers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/accounts/ledgers?date=${dateKey}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setCustomers(data.customers || []);
        setSuppliers(data.suppliers || []);
        setEntries(data.entries || []);
        setRecon(data.reconciliation || null);
        if (data.reconciliation?.savedSignOff) {
          setPhysicalCash(String(data.reconciliation.savedSignOff.physicalCash));
          setReconNotes(data.reconciliation.savedSignOff.notes || "");
        } else if (data.reconciliation) {
          setPhysicalCash(String(Math.max(0, data.reconciliation.net.cash)));
          setReconNotes("");
        }
      }
    } finally {
      setLoading(false);
    }
  }, [dateKey]);

  useEffect(() => {
    loadLedgers();
  }, [loadLedgers]);

  const totalReceivable = customers
    .filter((c) => c.balance > 0)
    .reduce((s, c) => s + c.balance, 0);
  const totalPayable = suppliers
    .filter((sup) => sup.balance > 0)
    .reduce((s, sup) => s + sup.balance, 0);

  async function submitSettlement(params: {
    action: "SETTLE_CUSTOMER" | "SETTLE_SUPPLIER";
    party: PartyAccount;
    amount: number;
    mode: "CASH" | "UPI" | "BANK_TRANSFER";
    reference?: string | null;
    notes?: string | null;
  }) {
    setSubmitting(true);
    try {
      const res = await fetch("/api/accounts/ledgers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: params.action,
          partyName: params.party.partyName,
          partyPhone: params.party.partyPhone,
          amount: params.amount,
          paymentMode: params.mode,
          reference: params.reference || null,
          notes: params.notes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Settlement failed", "error");
        throw new Error(data.error || "Settlement failed");
      }
      showToast(
        `Recorded ${formatINR(params.amount, false)} for ${params.party.partyName}`,
        "success"
      );
      setSettleModal(null);
      await loadLedgers();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSettleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!settleModal) return;
    try {
      await submitSettlement({
        action: settleModal.action,
        party: settleModal.party,
        amount: Number(settleAmount),
        mode: settleMode,
        reference: settleRef || null,
        notes: settleNotes || null,
      });
    } catch {
      // Toast already shown
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/accounts/ledgers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "MANUAL_ENTRY",
          partyType: manualPartyType,
          partyName: manualPartyName,
          partyPhone: manualPhone || null,
          entryType: manualEntryType,
          amount: Number(manualAmount),
          paymentMode: "CREDIT",
          notes: manualNotes || "Opening / manual balance adjustment",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to save ledger entry", "error");
        return;
      }
      showToast("Manual ledger entry saved", "success");
      setManualOpen(false);
      setManualPartyName("");
      setManualPhone("");
      setManualAmount("");
      setManualNotes("");
      await loadLedgers();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveReconciliation(e: React.FormEvent) {
    e.preventDefault();
    if (!recon) return;
    setSavingRecon(true);
    try {
      const res = await fetch("/api/accounts/ledgers/reconciliation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateKey: recon.dateKey,
          systemCash: recon.net.cash,
          systemUpi: recon.net.upi,
          systemBank: recon.net.bank,
          physicalCash: Number(physicalCash) || 0,
          notes: reconNotes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not save reconciliation", "error");
        return;
      }
      showToast(
        `Handover ${data.reconciliation.status} saved for ${recon.dateKey}`,
        data.reconciliation.status === "RECONCILED" ? "success" : "info"
      );
      await loadLedgers();
    } finally {
      setSavingRecon(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Credit / Udhaar Ledgers &amp; Handover Reconciliation
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Track customer credit dues, supplier payables, and reconcile daily Cash / UPI / Bank counters
          </p>
        </div>

        <button
          type="button"
          onClick={() => setManualOpen(true)}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
        >
          <Plus className="h-4 w-4" />
          Add Opening / Manual Entry
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          title="Customer Receivables (Udhaar)"
          value={formatINR(totalReceivable, false)}
          subtitle={`${customers.filter((c) => c.balance > 0).length} customer(s) with balance due`}
          icon={HandCoins}
          accent={totalReceivable > 0 ? "amber" : "emerald"}
        />
        <KpiCard
          title="Supplier Payables Due"
          value={formatINR(totalPayable, false)}
          subtitle={`${suppliers.filter((s) => s.balance > 0).length} vendor(s) awaiting payout`}
          icon={Building2}
          accent={totalPayable > 0 ? "rose" : "emerald"}
        />
        <KpiCard
          title="Selected Day Net Cashflow"
          value={formatINR(recon?.net.total ?? 0, false)}
          subtitle={`Date: ${dateKey} · Net Cash ${formatINR(recon?.net.cash ?? 0, false)}`}
          icon={Scale}
          accent="emerald"
        />
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2">
        {[
          {
            key: "CUSTOMERS" as const,
            label: `Customer Credit / Udhaar (${customers.filter((c) => c.balance > 0).length})`,
          },
          {
            key: "SUPPLIERS" as const,
            label: `Supplier Payables (${suppliers.filter((s) => s.balance > 0).length})`,
          },
          {
            key: "RECONCILIATION" as const,
            label: "Daily Cash / UPI / Bank Handover",
          },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === tab.key
                ? "bg-emerald-600 text-white"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Customer Receivables */}
      {activeTab === "CUSTOMERS" && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3.5">Customer</th>
                  <th className="px-5 py-3.5 text-right">Total Billed</th>
                  <th className="px-5 py-3.5 text-right">Total Paid</th>
                  <th className="px-5 py-3.5 text-right">Udhaar Balance</th>
                  <th className="px-5 py-3.5">Open Invoices</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && customers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-xs text-slate-400">
                      Loading customer balances...
                    </td>
                  </tr>
                ) : customers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-xs text-slate-400">
                      No customer ledger records found.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c.partyName} className="hover:bg-slate-50">
                      <td className="px-5 py-3.5">
                        <p className="text-xs font-semibold text-slate-900">{c.partyName}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {c.partyPhone || "—"}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {formatINR(c.totalBilled, false)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-emerald-700 tabular-nums">
                        {formatINR(c.totalPaid, false)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs font-bold tabular-nums">
                        <span
                          className={
                            c.balance > 0 ? "text-amber-700" : "text-emerald-700"
                          }
                        >
                          {formatINR(c.balance, false)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {(c.openInvoices || []).map((oi) => (
                            <span
                              key={oi.id}
                              className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[10px] text-amber-800"
                            >
                              {oi.invoiceNumber} ({formatINR(oi.balanceDue, false)})
                            </span>
                          ))}
                          {(!c.openInvoices || c.openInvoices.length === 0) && (
                            <span className="text-[11px] text-slate-400">Settled</span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {c.balance > 0 && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setUpiTarget({
                                  party: c,
                                  amount: c.balance,
                                  reference: c.openInvoices?.[0]?.invoiceNumber || "UDHAAR",
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              <QrCode className="h-3.5 w-3.5" /> UPI QR
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSettleModal({ action: "SETTLE_CUSTOMER", party: c });
                                setSettleAmount(String(c.balance));
                                setSettleMode("UPI");
                                setSettleRef("");
                                setSettleNotes("");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <ArrowDownLeft className="h-3.5 w-3.5" /> Record Receipt
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Supplier Payables */}
      {activeTab === "SUPPLIERS" && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3.5">Supplier / Vendor</th>
                  <th className="px-5 py-3.5 text-right">Total Billed</th>
                  <th className="px-5 py-3.5 text-right">Paid to Vendor</th>
                  <th className="px-5 py-3.5 text-right">Payable Balance</th>
                  <th className="px-5 py-3.5">Open Bills</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-xs text-slate-400">
                      No supplier payable entries yet.
                    </td>
                  </tr>
                ) : (
                  suppliers.map((s) => (
                    <tr key={s.partyName} className="hover:bg-slate-50">
                      <td className="px-5 py-3.5">
                        <p className="text-xs font-semibold text-slate-900">{s.partyName}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {s.partyPhone || "Vendor Account"}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {formatINR(s.totalBilled, false)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-emerald-700 tabular-nums">
                        {formatINR(s.totalPaid, false)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs font-bold tabular-nums">
                        <span
                          className={
                            s.balance > 0 ? "text-rose-700" : "text-emerald-700"
                          }
                        >
                          {formatINR(s.balance, false)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {(s.openBills || []).map((ob) => (
                            <span
                              key={ob.id}
                              className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[10px] text-rose-700"
                            >
                              {ob.billNumber || ob.expenseNumber} (
                              {formatINR(ob.totalAmount - ob.paidAmount, false)})
                            </span>
                          ))}
                          {(!s.openBills || s.openBills.length === 0) && (
                            <span className="text-[11px] text-slate-400">All Paid</span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {s.balance > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSettleModal({ action: "SETTLE_SUPPLIER", party: s });
                              setSettleAmount(String(s.balance));
                              setSettleMode("BANK_TRANSFER");
                              setSettleRef("");
                              setSettleNotes("");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" /> Pay Supplier
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Daily Cash / UPI / Bank Reconciliation */}
      {activeTab === "RECONCILIATION" && recon && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Daily Counter Summary ({recon.dateKey})
                </h2>
                <p className="text-xs text-slate-500">
                  Receipts minus cash/UPI/bank expenses &amp; supplier payouts
                </p>
              </div>
              <input
                type="date"
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div className="flex items-center justify-between text-emerald-700">
                  <span className="text-xs font-semibold">Cash Drawer</span>
                  <Banknote className="h-4 w-4" />
                </div>
                <p className="mt-2 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {formatINR(recon.net.cash, false)}
                </p>
                <p className="mt-1 text-[11px] text-slate-600">
                  In: {formatINR(recon.inflows.cash, false)} · Out:{" "}
                  {formatINR(recon.outflows.cash, false)}
                </p>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                <div className="flex items-center justify-between text-blue-700">
                  <span className="text-xs font-semibold">UPI Settlement</span>
                  <Smartphone className="h-4 w-4" />
                </div>
                <p className="mt-2 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {formatINR(recon.net.upi, false)}
                </p>
                <p className="mt-1 text-[11px] text-slate-600">
                  In: {formatINR(recon.inflows.upi, false)} · Out:{" "}
                  {formatINR(recon.outflows.upi, false)}
                </p>
              </div>

              <div className="rounded-xl border border-violet-200 bg-violet-50/70 p-4">
                <div className="flex items-center justify-between text-violet-700">
                  <span className="text-xs font-semibold">Bank Transfer</span>
                  <Landmark className="h-4 w-4" />
                </div>
                <p className="mt-2 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {formatINR(recon.net.bank, false)}
                </p>
                <p className="mt-1 text-[11px] text-slate-600">
                  In: {formatINR(recon.inflows.bank, false)} · Out:{" "}
                  {formatINR(recon.outflows.bank, false)}
                </p>
              </div>
            </div>
          </div>

          {/* Physical Cash Handover Sign-Off */}
          <form
            onSubmit={handleSaveReconciliation}
            className="space-y-4 rounded-xl border border-emerald-200 bg-white p-5"
          >
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Cash Handover Sign-Off
              </h3>
              <p className="text-xs text-slate-500">
                Verify physical drawer cash against system expected{" "}
                <strong className="font-mono text-emerald-700">
                  {formatINR(recon.net.cash, false)}
                </strong>
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Physical Cash Counted (₹) *
              </label>
              <input
                type="number"
                required
                min={0}
                step="1"
                value={physicalCash}
                onChange={(e) => setPhysicalCash(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <span className="text-slate-500">Variance (Physical - System)</span>
              <span
                className={`font-mono font-bold ${
                  Math.abs((Number(physicalCash) || 0) - recon.net.cash) < 1
                    ? "text-emerald-700"
                    : "text-amber-700"
                }`}
              >
                {formatINR((Number(physicalCash) || 0) - recon.net.cash, false)}
              </span>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Handover Notes
              </label>
              <textarea
                rows={2}
                value={reconNotes}
                onChange={(e) => setReconNotes(e.target.value)}
                placeholder="Denomination summary or variance remark..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={savingRecon}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {savingRecon ? "Saving..." : "Confirm & Save Handover"}
            </button>

            {recon.savedSignOff && (
              <p className="text-[11px] text-emerald-700">
                Last signed off by {recon.savedSignOff.reconciledByName || "Accountant"} ·{" "}
                {recon.savedSignOff.status}
              </p>
            )}
          </form>
        </div>
      )}

      {/* Recent Ledger Transactions */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Recent Party Ledger Transactions
          </h2>
        </div>
        <div className="max-h-96 overflow-y-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Party</th>
                <th className="px-4 py-2.5">Transaction</th>
                <th className="px-4 py-2.5">Mode &amp; Ref</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-500">
                    {formatDateTime(e.entryDate)}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="font-semibold text-slate-900">{e.partyName}</span>
                    <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                      {e.partyType}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">
                    {e.transactionKind.replace(/_/g, " ")} ({e.entryType})
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-500">
                    {formatPaymentMode(e.paymentMode)} · {e.reference || "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                    {formatINR(e.amount, false)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Settle Payment Modal */}
      <Modal
        open={Boolean(settleModal)}
        onClose={() => setSettleModal(null)}
        title={
          settleModal?.action === "SETTLE_CUSTOMER"
            ? `Collect Udhaar — ${settleModal.party.partyName}`
            : `Pay Supplier — ${settleModal?.party.partyName ?? ""}`
        }
        subtitle={`Outstanding Balance: ${formatINR(settleModal?.party.balance ?? 0, false)}`}
        maxWidth="md"
      >
        <form onSubmit={handleSettleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Amount (₹) *
            </label>
            <input
              type="number"
              required
              min={1}
              step="0.01"
              value={settleAmount}
              onChange={(e) => setSettleAmount(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Payment Mode *
            </label>
            <select
              value={settleMode}
              onChange={(e) =>
                setSettleMode(e.target.value as "CASH" | "UPI" | "BANK_TRANSFER")
              }
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            >
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Reference / UTR No
            </label>
            <input
              type="text"
              value={settleRef}
              onChange={(e) => setSettleRef(e.target.value)}
              placeholder="Optional reference"
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Notes
            </label>
            <input
              type="text"
              value={settleNotes}
              onChange={(e) => setSettleNotes(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            />
          </div>
          <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setSettleModal(null)}
              className="h-10 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            {settleModal?.action === "SETTLE_CUSTOMER" && settleMode === "UPI" && (
              <button
                type="button"
                disabled={submitting || Number(settleAmount) <= 0}
                onClick={() =>
                  setUpiTarget({
                    party: settleModal.party,
                    amount: Number(settleAmount) || settleModal.party.balance,
                    reference:
                      settleRef ||
                      settleModal.party.openInvoices?.[0]?.invoiceNumber ||
                      "UDHAAR",
                    notes: settleNotes,
                  })
                }
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <QrCode className="h-3.5 w-3.5" />
                Show UPI QR
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="h-10 rounded-lg bg-emerald-600 px-5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              {submitting ? "Saving..." : "Confirm Payment"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Manual Ledger Entry Modal */}
      <Modal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="Add Opening Balance / Manual Ledger Entry"
        maxWidth="md"
      >
        <form onSubmit={handleManualSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Party Type
              </label>
              <select
                value={manualPartyType}
                onChange={(e) => {
                  const pt = e.target.value as "CUSTOMER" | "SUPPLIER";
                  setManualPartyType(pt);
                  setManualEntryType(pt === "CUSTOMER" ? "DEBIT" : "CREDIT");
                }}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
              >
                <option value="CUSTOMER">Customer</option>
                <option value="SUPPLIER">Supplier</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Entry Side
              </label>
              <select
                value={manualEntryType}
                onChange={(e) =>
                  setManualEntryType(e.target.value as "DEBIT" | "CREDIT")
                }
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
              >
                <option value="DEBIT">Debit</option>
                <option value="CREDIT">Credit</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Party Name *
            </label>
            <input
              type="text"
              required
              value={manualPartyName}
              onChange={(e) => setManualPartyName(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Phone
              </label>
              <input
                type="tel"
                value={manualPhone}
                onChange={(e) => setManualPhone(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Amount (₹) *
              </label>
              <input
                type="number"
                required
                min={1}
                value={manualAmount}
                onChange={(e) => setManualAmount(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Notes
            </label>
            <input
              type="text"
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
              placeholder="Opening balance brought forward"
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setManualOpen(false)}
              className="h-10 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 rounded-lg bg-emerald-600 px-5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Save Entry
            </button>
          </div>
        </form>
      </Modal>

      <UpiQrModal
        open={Boolean(upiTarget)}
        onClose={() => setUpiTarget(null)}
        amount={upiTarget?.amount ?? 0}
        reference={upiTarget?.reference || "UDHAAR"}
        customerName={upiTarget?.party.partyName}
        note={`Udhaar settlement - ${upiTarget?.party.partyName ?? ""}`}
        confirmLabel="Mark Paid & Settle Udhaar"
        onConfirmPaid={async ({ utr, simulated }) => {
          if (!upiTarget) return;
          const refText = utr || upiTarget.reference || null;
          const noteText = [
            upiTarget.notes?.trim(),
            utr
              ? simulated
                ? `UPI Demo Ref: ${utr}`
                : `UPI UTR: ${utr}`
              : "UPI QR confirmed",
          ]
            .filter(Boolean)
            .join(" · ");
          await submitSettlement({
            action: "SETTLE_CUSTOMER",
            party: upiTarget.party,
            amount: upiTarget.amount,
            mode: "UPI",
            reference: refText,
            notes: noteText,
          });
        }}
      />
    </div>
  );
}

