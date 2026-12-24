import React from "react";
import { notFound } from "next/navigation";
import { getInvoiceById } from "@/lib/db";
import { isDemoMode } from "@/lib/firebase-admin";
import { PrintableInvoice } from "@/components/accounts/PrintableInvoice";
import { DemoPrintableInvoice } from "@/components/accounts/DemoPrintableInvoice";

export const dynamic = "force-dynamic";

export default async function PrintInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (isDemoMode()) {
    return <DemoPrintableInvoice invoiceId={id} />;
  }

  const invoice = await getInvoiceById(id);

  if (!invoice) {
    notFound();
  }

  return (
    <PrintableInvoice
      invoice={{
        ...invoice,
        invoiceDate: invoice.invoiceDate.toISOString(),
      }}
    />
  );
}

