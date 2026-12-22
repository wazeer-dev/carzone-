import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { round2 } from "@/lib/gst";

const recordPaymentSchema = z.object({
  amount: z.number().positive("Payment amount must be greater than 0"),
  paymentMode: z.enum(["CASH", "UPI", "BANK_TRANSFER"]),
  notes: z.string().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: {
      items: true,
      workJob: true,
      ledgerEntries: { orderBy: { entryDate: "desc" } },
    },
  });

  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  return NextResponse.json({ invoice });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.invoice.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  const body = await request.json();
  const parsed = recordPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payment data" },
      { status: 400 }
    );
  }

  if (existing.balanceDue <= 0) {
    return NextResponse.json(
      { error: "This invoice is already fully paid" },
      { status: 400 }
    );
  }

  const payAmt = round2(Math.min(parsed.data.amount, existing.balanceDue));
  const newPaid = round2(existing.paidAmount + payAmt);
  const newBalance = round2(Math.max(0, existing.grandTotal - newPaid));
  const newStatus = newBalance <= 0 ? "PAID" : "PARTIAL";

  const updated = await prisma.$transaction(async (tx) => {
    const inv = await tx.invoice.update({
      where: { id },
      data: {
        paidAmount: newPaid,
        balanceDue: newBalance,
        paymentStatus: newStatus,
        paymentMode: parsed.data.paymentMode,
      },
      include: { items: true, workJob: true },
    });

    await tx.ledgerEntry.create({
      data: {
        entryDate: new Date(),
        partyType: "CUSTOMER",
        partyName: existing.customerName,
        partyPhone: existing.customerPhone,
        entryType: "CREDIT",
        transactionKind: "CUSTOMER_PAYMENT",
        amount: payAmt,
        paymentMode: parsed.data.paymentMode,
        reference: existing.invoiceNumber,
        notes:
          parsed.data.notes?.trim() ||
          `Balance payment against ${existing.invoiceNumber}`,
        invoiceId: existing.id,
      },
    });

    return inv;
  });

  await logAudit({
    user: auth.user,
    action: "INVOICE_PAYMENT_RECORDED",
    entityType: "Invoice",
    entityId: updated.id,
    details: `Collected ₹${payAmt} via ${parsed.data.paymentMode} for ${updated.invoiceNumber} (Status: ${updated.paymentStatus})`,
  });

  return NextResponse.json({ invoice: updated });
}

