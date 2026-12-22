import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getInvoiceById,
  recordInvoicePayment,
} from "@/lib/db";
import { requireApiRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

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
  const invoice = await getInvoiceById(id, true);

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
  const body = await request.json();
  const parsed = recordPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payment data" },
      { status: 400 }
    );
  }

  try {
    const { invoice: updated, payAmt } = await recordInvoicePayment(id, parsed.data);

    await logAudit({
      user: auth.user,
      action: "INVOICE_PAYMENT_RECORDED",
      entityType: "Invoice",
      entityId: updated.id,
      details: `Collected ₹${payAmt} via ${parsed.data.paymentMode} for ${updated.invoiceNumber} (Status: ${updated.paymentStatus})`,
    });

    return NextResponse.json({ invoice: updated });
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(
      err,
      "Failed to record invoice payment"
    );
    return NextResponse.json({ error: message }, { status });
  }
}

