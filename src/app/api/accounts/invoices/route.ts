import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createInvoice,
  getErrorStatusAndMessage,
  listInvoices,
  listWorkJobs,
} from "@/lib/db";
import { requireApiRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

const invoiceLineSchema = z.object({
  productId: z.string().nullable().optional(),
  sku: z.string().nullable().optional(),
  name: z.string().min(1, "Item name is required"),
  hsnCode: z.string().optional().default("8708"),
  quantity: z.number().int().min(1),
  unitPrice: z.number().min(0),
  gstRate: z.number().min(0).max(28),
});

const createInvoiceSchema = z.object({
  workJobId: z.string().nullable().optional(),
  customerName: z.string().trim().optional().default("Walk-in Customer"),
  customerPhone: z.string().trim().optional().default("Walk-in"),
  customerGstin: z.string().nullable().optional(),
  vehicleNumber: z.string().nullable().optional(),
  carMakeModel: z.string().nullable().optional(),
  taxType: z.enum(["INTRA_STATE", "INTER_STATE"]).default("INTRA_STATE"),
  placeOfSupply: z.string().min(2).default("Kerala (32)"),
  discount: z.number().min(0).default(0),
  paidAmount: z.number().min(0).optional(),
  paymentMode: z.enum(["CASH", "UPI", "BANK_TRANSFER", "CREDIT"]).default("UPI"),
  notes: z.string().nullable().optional(),
  items: z.array(invoiceLineSchema).min(1, "Add at least one billable item"),
});

export async function GET(request: Request) {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const status = searchParams.get("status") || "ALL";

  const [invoices, readyWorks] = await Promise.all([
    listInvoices("desc"),
    listWorkJobs({ unbilledCompletedOnly: true, orderByField: "completedAt" }),
  ]);

  const filteredInvoices = invoices.filter((inv) => {
    if (status !== "ALL" && inv.paymentStatus !== status) return false;
    if (search) {
      const hay = `${inv.invoiceNumber} ${inv.customerName} ${inv.customerPhone} ${inv.vehicleNumber ?? ""} ${inv.carMakeModel ?? ""}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  return NextResponse.json({
    invoices: filteredInvoices,
    readyWorks,
  });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = createInvoiceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid invoice payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const customerName = data.customerName.trim() || "Walk-in Customer";
    const customerPhone = data.customerPhone.trim() || "Walk-in";

    const invoice = await createInvoice({
      userId: auth.user.id,
      userRole: auth.user.role,
      workJobId: data.workJobId,
      customerName,
      customerPhone,
      customerGstin: data.customerGstin,
      vehicleNumber: data.vehicleNumber,
      carMakeModel: data.carMakeModel,
      taxType: data.taxType,
      placeOfSupply: data.placeOfSupply,
      discount: data.discount,
      paidAmount: data.paidAmount,
      paymentMode: data.paymentMode,
      notes: data.notes,
      items: data.items,
    });

    await logAudit({
      user: auth.user,
      action: "INVOICE_CREATED",
      entityType: "Invoice",
      entityId: invoice.id,
      details: `Issued GST Invoice ${invoice.invoiceNumber} for ${invoice.customerName} (₹${invoice.grandTotal}, ${invoice.paymentStatus})`,
    });

    return NextResponse.json({ invoice }, { status: 201 });
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(
      err,
      "Failed to create invoice"
    );
    return NextResponse.json({ error: message }, { status });
  }
}
