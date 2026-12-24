"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import {
  PrintableInvoice,
  type PrintableInvoiceProps,
} from "@/components/accounts/PrintableInvoice";

export function DemoPrintableInvoice({ invoiceId }: { invoiceId: string }) {
  const [invoice, setInvoice] = useState<PrintableInvoiceProps["invoice"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(`/api/accounts/invoices/${encodeURIComponent(invoiceId)}`);
        if (!res.ok) {
          if (active) setError("Invoice not found on this device.");
          return;
        }
        const data = (await res.json()) as { invoice?: PrintableInvoiceProps["invoice"] };
        if (active) {
          if (data.invoice) setInvoice(data.invoice);
          else setError("Invoice not found.");
        }
      } catch {
        if (active) setError("Unable to load invoice.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [invoiceId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white text-sm text-slate-500">
        Loading invoice...
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white px-4 text-center text-slate-800">
        <p className="text-sm font-medium">{error || "Invoice not found."}</p>
        <Link
          href="/accounts/invoices"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Invoices
        </Link>
      </div>
    );
  }

  return <PrintableInvoice invoice={invoice} />;
}
