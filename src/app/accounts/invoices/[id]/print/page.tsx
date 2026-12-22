import React from "react";
import { notFound } from "next/navigation";
import { getInvoiceById } from "@/lib/db";
import { PrintableInvoice } from "@/components/accounts/PrintableInvoice";

export const dynamic = "force-dynamic";

export default async function PrintInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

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

