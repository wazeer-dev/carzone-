"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Pencil,
  ShieldAlert,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { UpiQrCode } from "@/components/accounts/UpiQrCode";
import {
  buildUpiUri,
  DEFAULT_PAYEE_NAME,
  DEFAULT_UPI_ID,
  isValidUpiId,
} from "@/lib/upi";
import { formatINR } from "@/lib/format";

export interface UpiSettingsDTO {
  upiId: string;
  payeeName: string;
}

export function UpiQrModal({
  open,
  onClose,
  amount,
  reference,
  customerName,
  note,
  settings,
  demoMode = false,
  onSettingsUpdated,
  onConfirmPaid,
  confirmLabel = "Mark Payment Received & Complete",
}: {
  open: boolean;
  onClose: () => void;
  amount: number;
  reference: string;
  customerName?: string;
  note?: string;
  settings?: UpiSettingsDTO | null;
  demoMode?: boolean;
  onSettingsUpdated?: (next: UpiSettingsDTO) => void;
  onConfirmPaid: (info: { utr?: string; simulated: boolean }) => Promise<void>;
  confirmLabel?: string;
}) {
  const { showToast } = useToast();

  const [upiId, setUpiId] = useState(settings?.upiId || DEFAULT_UPI_ID);
  const [payeeName, setPayeeName] = useState(
    settings?.payeeName || DEFAULT_PAYEE_NAME
  );
  const [isDemoBackend, setIsDemoBackend] = useState(demoMode);
  const [editingUpi, setEditingUpi] = useState(false);
  const [draftUpiId, setDraftUpiId] = useState("");
  const [draftPayee, setDraftPayee] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  const [copied, setCopied] = useState(false);
  const [utr, setUtr] = useState("");
  const [phase, setPhase] = useState<"WAITING" | "VERIFYING" | "PAID">("WAITING");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPhase("WAITING");
    setSubmitting(false);
    setUtr("");
    setEditingUpi(false);

    if (settings?.upiId) {
      setUpiId(settings.upiId);
      setPayeeName(settings.payeeName || DEFAULT_PAYEE_NAME);
    }

    let active = true;
    fetch("/api/accounts/settings", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.settings?.upiId) {
          setUpiId(data.settings.upiId);
          setPayeeName(data.settings.payeeName || DEFAULT_PAYEE_NAME);
        }
        if (typeof data.demoMode === "boolean") {
          setIsDemoBackend(data.demoMode);
        }
      })
      .catch(() => {
        // Keep current defaults
      });

    return () => {
      active = false;
    };
  }, [open, settings?.upiId, settings?.payeeName]);

  const upiUri = useMemo(
    () =>
      buildUpiUri({
        upiId,
        payeeName,
        amount,
        transactionRef: reference,
        note: note || `CarZone ${reference}`,
      }),
    [upiId, payeeName, amount, reference, note]
  );

  async function handleCopyUpi() {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopied(true);
      showToast("UPI ID copied", "success");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(`UPI ID: ${upiId}`, "info");
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidUpiId(draftUpiId)) {
      showToast("Enter a valid UPI ID (e.g. yourshop@okaxis)", "error");
      return;
    }
    setSavingSettings(true);
    try {
      const res = await fetch("/api/accounts/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          upiId: draftUpiId.trim(),
          payeeName: draftPayee.trim() || DEFAULT_PAYEE_NAME,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not save UPI ID", "error");
        return;
      }
      setUpiId(data.settings.upiId);
      setPayeeName(data.settings.payeeName);
      onSettingsUpdated?.({
        upiId: data.settings.upiId,
        payeeName: data.settings.payeeName,
      });
      setEditingUpi(false);
      showToast("Shop UPI ID updated", "success");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSimulatePaid() {
    setPhase("VERIFYING");
    setSubmitting(true);
    try {
      await new Promise((r) => setTimeout(r, 900));
      const simRef = `SIM${Date.now().toString().slice(-8)}`;
      await onConfirmPaid({ utr: simRef, simulated: true });
      setPhase("PAID");
      await new Promise((r) => setTimeout(r, 850));
      onClose();
    } catch {
      setPhase("WAITING");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleManualConfirm() {
    setPhase("VERIFYING");
    setSubmitting(true);
    try {
      await onConfirmPaid({ utr: utr.trim() || undefined, simulated: false });
      setPhase("PAID");
      await new Promise((r) => setTimeout(r, 700));
      onClose();
    } catch {
      setPhase("WAITING");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={submitting ? () => undefined : onClose}
      title="Scan & Pay via UPI"
      subtitle={`${reference}${customerName ? ` · ${customerName}` : ""}`}
      maxWidth="md"
    >
      {phase === "PAID" ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h3 className="mt-4 text-lg font-bold text-slate-900">
            Payment Received!
          </h3>
          <p className="mt-1 font-mono text-xl font-bold text-emerald-700">
            {formatINR(amount)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Updating invoice, ledger &amp; daily UPI collections...
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* QR Card */}
          <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {payeeName}
            </p>
            <p className="mt-0.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {formatINR(amount)}
            </p>

            <div className="mt-3 rounded-xl bg-white p-2 shadow-sm">
              <UpiQrCode uri={upiUri} size={208} />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-700">
                {upiId}
              </span>
              <button
                type="button"
                onClick={handleCopyUpi}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftUpiId(upiId);
                  setDraftPayee(payeeName);
                  setEditingUpi((v) => !v);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900"
              >
                <Pencil className="h-3 w-3" />
                Edit UPI
              </button>
            </div>

            {editingUpi && (
              <form
                onSubmit={handleSaveSettings}
                className="mt-3 w-full space-y-2 rounded-lg border border-slate-200 bg-white p-3 text-left"
              >
                <p className="text-[11px] font-semibold text-slate-700">
                  Set Your Shop UPI ID
                </p>
                <input
                  type="text"
                  required
                  value={draftUpiId}
                  onChange={(e) => setDraftUpiId(e.target.value)}
                  placeholder="yourshop@okaxis"
                  className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-900"
                />
                <input
                  type="text"
                  required
                  value={draftPayee}
                  onChange={(e) => setDraftPayee(e.target.value)}
                  placeholder="CarZone Auto Accessories"
                  className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900"
                />
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingUpi(false)}
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="rounded-md bg-slate-900 px-3 py-1 text-[11px] font-medium text-white"
                  >
                    {savingSettings ? "Saving..." : "Save UPI ID"}
                  </button>
                </div>
              </form>
            )}

            <a
              href={upiUri}
              className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <Smartphone className="h-3.5 w-3.5" />
              Open GPay / PhonePe / Paytm
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          {/* Waiting Status Banner */}
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] leading-snug text-amber-900">
            {phase === "VERIFYING" ? (
              <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-amber-700" />
            ) : (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            )}
            <div>
              <p className="font-semibold">
                {phase === "VERIFYING"
                  ? "Verifying payment & completing order..."
                  : "Waiting for customer UPI payment"}
              </p>
              <p className="mt-0.5 text-amber-800">
                Real automatic bank confirmation requires a payment gateway webhook (Razorpay / Cashfree / PhonePe PG).
                {isDemoBackend
                  ? " In Demo Mode, tap Simulate Paid below to test auto-completion."
                  : " Confirm below once payment arrives on your UPI app."}
              </p>
            </div>
          </div>

          {/* Demo Auto-Complete Button */}
          {isDemoBackend && (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSimulatePaid}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {phase === "VERIFYING"
                ? "Auto-Completing Payment..."
                : `Simulate Customer Paid · Auto-Complete ${formatINR(amount, false)}`}
            </button>
          )}

          {/* Real/Manual Confirmation */}
          <div className="space-y-2 border-t border-slate-200 pt-3">
            <label className="block text-[11px] font-medium text-slate-600">
              UTR / Transaction Ref # (optional)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={utr}
                onChange={(e) => setUtr(e.target.value)}
                placeholder="e.g. 435912345678"
                className="h-10 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={handleManualConfirm}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
