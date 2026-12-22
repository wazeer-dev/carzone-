import React from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PrintableInvoice } from "@/components/accounts/PrintableInvoice";

export default async function PrintInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: {
      items: true,
      workJob: { select: { jobNumber: true, assignedTechnician: true } },
    },
  });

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

