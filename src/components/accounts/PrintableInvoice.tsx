"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { UpiQrCode } from "@/components/accounts/UpiQrCode";
import { buildUpiUri, DEFAULT_PAYEE_NAME, DEFAULT_UPI_ID } from "@/lib/upi";
import {
  formatDate,
  formatINR,
  formatPaymentMode,
  numberToIndianWords,
} from "@/lib/format";

export interface PrintableInvoiceProps {
  invoice: {
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    customerName: string;
    customerPhone: string;
    customerGstin: string | null;
    vehicleNumber: string | null;
    carMakeModel: string | null;
    taxType: string;
    placeOfSupply: string;
    subtotal: number;
    discount: number;
    taxableAmount: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    totalGst: number;
    roundOff: number;
    grandTotal: number;
    paidAmount: number;
    balanceDue: number;
    paymentStatus: string;
    paymentMode: string;
    notes: string | null;
    workJob: { jobNumber: string; assignedTechnician: string } | null;
    items: Array<{
      id: string;
      sku: string | null;
      name: string;
      hsnCode: string;
      quantity: number;
      unitPrice: number;
      gstRate: number;
      taxableValue: number;
      cgst: number;
      sgst: number;
      igst: number;
      total: number;
    }>;
  };
}

export function PrintableInvoice({ invoice }: PrintableInvoiceProps) {
  const isInterState = invoice.taxType === "INTER_STATE";
  const [upiId, setUpiId] = useState(DEFAULT_UPI_ID);
  const [payeeName, setPayeeName] = useState(DEFAULT_PAYEE_NAME);

  useEffect(() => {
    if (invoice.balanceDue <= 0) return;
    let active = true;
    fetch("/api/accounts/settings", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.settings?.upiId) return;
        setUpiId(data.settings.upiId);
        setPayeeName(data.settings.payeeName || DEFAULT_PAYEE_NAME);
      })
      .catch(() => {
        // Keep defaults
      });
    return () => {
      active = false;
    };
  }, [invoice.balanceDue]);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {/* Top Action Bar (hidden during print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5">
        <Link
          href="/accounts/invoices"
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to GST Invoices
        </Link>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-slate-500">
            A4 Tax Invoice Preview
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Printer className="h-4 w-4" />
            Print / Save A4 PDF
          </button>
        </div>
      </div>

      {/* Printable White A4 Sheet */}
      <div className="print-sheet rounded-2xl border border-slate-300 bg-white p-8 text-slate-900 shadow-xl">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 border-b-2 border-slate-900 pb-5 sm:flex-row sm:items-start">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-950">
              CARZONE AUTO ACCESSORIES &amp; FITMENT STUDIO
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              NH-66 Bypass Road, Edappally, Kochi, Kerala - 682024
            </p>
            <p className="text-xs text-slate-600">
              Phone: +91 98470 54321 · Email: billing@carzonepro.in
            </p>
            <p className="mt-1 font-mono text-xs font-bold text-slate-900">
              GSTIN: 32AABCC9421K1Z8 · State Code: 32 (Kerala)
            </p>
          </div>
          <div className="text-left sm:text-right">
            <span className="inline-block rounded bg-slate-900 px-3 py-1 text-xs font-bold uppercase tracking-widest text-white">
              Tax Invoice
            </span>
            <p className="mt-2 font-mono text-base font-bold text-slate-950">
              {invoice.invoiceNumber}
            </p>
            <p className="text-xs text-slate-600">
              Date: <strong>{formatDate(invoice.invoiceDate)}</strong>
            </p>
            {invoice.workJob && (
              <p className="text-xs text-slate-600">
                Work Job: <strong className="font-mono">{invoice.workJob.jobNumber}</strong>
              </p>
            )}
          </div>
        </div>

        {/* Customer & Vehicle Info */}
        <div className="mt-5 grid grid-cols-1 gap-4 rounded-lg border border-slate-300 bg-slate-50 p-4 sm:grid-cols-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Billed To (Customer)
            </p>
            <p className="mt-1 text-sm font-bold text-slate-950">
              {invoice.customerName}
            </p>
            <p className="font-mono text-xs text-slate-700">
              Phone: {invoice.customerPhone}
            </p>
            <p className="font-mono text-xs text-slate-700">
              GSTIN: {invoice.customerGstin || "Unregistered (B2C)"}
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Vehicle &amp; Supply Details
            </p>
            <p className="mt-1 font-mono text-sm font-bold text-slate-950">
              {invoice.vehicleNumber || "Counter / Retail Sale"}
            </p>
            {invoice.carMakeModel && (
              <p className="text-xs text-slate-700">{invoice.carMakeModel}</p>
            )}
            <p className="text-xs text-slate-700">
              Place of Supply: <strong>{invoice.placeOfSupply}</strong> (
              {isInterState ? "IGST" : "CGST + SGST"})
            </p>
          </div>
        </div>

        {/* Line Items Table */}
        <div className="mt-5 overflow-x-auto">
          <table className="w-full border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-slate-100 text-[11px] font-bold uppercase text-slate-700">
                <th className="border border-slate-300 px-2.5 py-2 text-center">#</th>
                <th className="border border-slate-300 px-3 py-2 text-left">
                  Description of Goods / Service
                </th>
                <th className="border border-slate-300 px-2.5 py-2 text-center">
                  HSN/SAC
                </th>
                <th className="border border-slate-300 px-2 py-2 text-center">Qty</th>
                <th className="border border-slate-300 px-2.5 py-2 text-right">
                  Rate (₹)
                </th>
                <th className="border border-slate-300 px-2.5 py-2 text-right">
                  Taxable (₹)
                </th>
                <th className="border border-slate-300 px-2 py-2 text-center">
                  GST %
                </th>
                {isInterState ? (
                  <th className="border border-slate-300 px-2.5 py-2 text-right">
                    IGST (₹)
                  </th>
                ) : (
                  <>
                    <th className="border border-slate-300 px-2.5 py-2 text-right">
                      CGST (₹)
                    </th>
                    <th className="border border-slate-300 px-2.5 py-2 text-right">
                      SGST (₹)
                    </th>
                  </>
                )}
                <th className="border border-slate-300 px-3 py-2 text-right">
                  Total (₹)
                </th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="border border-slate-300 px-2.5 py-2 text-center font-mono">
                    {idx + 1}
                  </td>
                  <td className="border border-slate-300 px-3 py-2">
                    <div className="font-semibold text-slate-900">{item.name}</div>
                    {item.sku && (
                      <div className="font-mono text-[10px] text-slate-500">
                        SKU: {item.sku}
                      </div>
                    )}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2 text-center font-mono">
                    {item.hsnCode}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center font-mono">
                    {item.quantity}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2 text-right font-mono tabular-nums">
                    {item.unitPrice.toFixed(2)}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2 text-right font-mono tabular-nums">
                    {item.taxableValue.toFixed(2)}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center font-mono">
                    {item.gstRate}%
                  </td>
                  {isInterState ? (
                    <td className="border border-slate-300 px-2.5 py-2 text-right font-mono tabular-nums">
                      {item.igst.toFixed(2)}
                    </td>
                  ) : (
                    <>
                      <td className="border border-slate-300 px-2.5 py-2 text-right font-mono tabular-nums">
                        {item.cgst.toFixed(2)}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2 text-right font-mono tabular-nums">
                        {item.sgst.toFixed(2)}
                      </td>
                    </>
                  )}
                  <td className="border border-slate-300 px-3 py-2 text-right font-mono font-bold tabular-nums">
                    {item.total.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals & Amount in Words */}
        <div className="print-break-inside-avoid mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="space-y-3 rounded-lg border border-slate-300 p-4 text-xs">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Invoice Total (In Words)
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                {numberToIndianWords(invoice.grandTotal)}
              </p>
            </div>
            <div className="border-t border-slate-200 pt-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Payment Details
              </p>
              <p className="mt-1">
                Status: <strong>{invoice.paymentStatus}</strong> · Mode:{" "}
                <strong>{formatPaymentMode(invoice.paymentMode)}</strong>
              </p>
              <p className="mt-0.5 font-mono">
                Paid: {formatINR(invoice.paidAmount)} · Balance Due:{" "}
                <strong>{formatINR(invoice.balanceDue)}</strong>
              </p>
            </div>
            {invoice.balanceDue > 0 && (
              <div className="flex items-center gap-3 border-t border-slate-200 pt-2.5">
                <UpiQrCode
                  uri={buildUpiUri({
                    upiId,
                    payeeName,
                    amount: invoice.balanceDue,
                    transactionRef: invoice.invoiceNumber,
                    note: `Invoice ${invoice.invoiceNumber}`,
                  })}
                  size={84}
                  className="shrink-0"
                />
                <div className="text-[11px] leading-snug text-slate-600">
                  <p className="font-bold text-slate-800">Scan to Pay via UPI</p>
                  <p className="font-mono text-[10px] text-slate-700">{upiId}</p>
                  <p className="mt-0.5 font-mono font-semibold text-slate-900">
                    Due: {formatINR(invoice.balanceDue)}
                  </p>
                </div>
              </div>
            )}
            {invoice.notes && (
              <div className="border-t border-slate-200 pt-2 text-[11px] text-slate-600">
                Notes: {invoice.notes}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-300 p-4 text-xs">
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-600">Gross Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatINR(invoice.subtotal)}
                </span>
              </div>
              {invoice.discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span className="font-mono tabular-nums">
                    - {formatINR(invoice.discount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-1.5 font-medium">
                <span>Taxable Value</span>
                <span className="font-mono tabular-nums">
                  {formatINR(invoice.taxableAmount)}
                </span>
              </div>
              {isInterState ? (
                <div className="flex justify-between">
                  <span className="text-slate-600">IGST</span>
                  <span className="font-mono tabular-nums">
                    {formatINR(invoice.igstAmount)}
                  </span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-600">CGST</span>
                    <span className="font-mono tabular-nums">
                      {formatINR(invoice.cgstAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">SGST</span>
                    <span className="font-mono tabular-nums">
                      {formatINR(invoice.sgstAmount)}
                    </span>
                  </div>
                </>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">Round Off</span>
                <span className="font-mono tabular-nums">
                  {invoice.roundOff >= 0 ? "+" : ""}
                  {invoice.roundOff.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between border-t-2 border-slate-900 pt-2 text-base font-extrabold text-slate-950">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums">
                  {formatINR(invoice.grandTotal)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer & Signatory */}
        <div className="print-break-inside-avoid mt-8 flex flex-col justify-between gap-6 border-t border-slate-300 pt-4 text-[11px] text-slate-600 sm:flex-row sm:items-end">
          <div>
            <p className="font-bold text-slate-800">Terms &amp; Declaration:</p>
            <p>1. Goods once fitted/sold carry manufacturer warranty only.</p>
            <p>2. Subject to Ernakulam / Kochi Jurisdiction.</p>
          </div>
          <div className="text-left sm:text-right">
            <p className="font-semibold text-slate-800">
              For CarZone Auto Accessories &amp; Fitment Studio
            </p>
            <div className="mt-8 border-t border-slate-400 pt-1 text-center font-medium text-slate-700">
              Authorized Signatory
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

