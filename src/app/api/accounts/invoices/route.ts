import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { calculateGstInvoice, round2, type GstLineInput } from "@/lib/gst";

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
    prisma.invoice.findMany({
      orderBy: { invoiceDate: "desc" },
      include: {
        items: true,
        workJob: {
          select: {
            id: true,
            jobNumber: true,
            assignedTechnician: true,
            completedAt: true,
          },
        },
      },
    }),
    prisma.workJob.findMany({
      where: { status: "COMPLETED", invoice: null },
      orderBy: { completedAt: "desc" },
      include: { items: true },
    }),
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

    // Look up authoritative products & optional linked WorkJob
    const productIds = data.items
      .map((i) => i.productId)
      .filter((id): id is string => Boolean(id));

    const [dbProducts, linkedWork] = await Promise.all([
      productIds.length > 0
        ? prisma.product.findMany({ where: { id: { in: productIds } } })
        : Promise.resolve([]),
      data.workJobId
        ? prisma.workJob.findUnique({
            where: { id: data.workJobId },
            include: { items: true, invoice: true },
          })
        : Promise.resolve(null),
    ]);

    if (data.workJobId && !linkedWork) {
      return NextResponse.json(
        { error: "Linked Work Job not found" },
        { status: 404 }
      );
    }
    if (linkedWork?.invoice) {
      return NextResponse.json(
        {
          error: `Work job ${linkedWork.jobNumber} already has invoice ${linkedWork.invoice.invoiceNumber}`,
        },
        { status: 409 }
      );
    }

    const prodMap = new Map(dbProducts.map((p) => [p.id, p]));

    // Enforce Admin-controlled prices for ACCOUNTANT role
    const normalizedLines: GstLineInput[] = [];
    for (const line of data.items) {
      if (line.productId) {
        const dbProd = prodMap.get(line.productId);
        if (!dbProd || !dbProd.isActive) {
          return NextResponse.json(
            { error: `Selected product "${line.name}" is unavailable in catalog` },
            { status: 400 }
          );
        }
        if (auth.user.role === "ACCOUNTANT") {
          if (dbProd.sellingPrice <= 0) {
            return NextResponse.json(
              {
                error: `Product "${dbProd.name}" is awaiting an Admin selling price before it can be billed.`,
              },
              { status: 400 }
            );
          }
          normalizedLines.push({
            productId: dbProd.id,
            sku: dbProd.sku,
            name: dbProd.name,
            hsnCode: dbProd.hsnCode,
            quantity: line.quantity,
            unitPrice: dbProd.sellingPrice,
            gstRate: dbProd.gstRate,
          });
        } else {
          normalizedLines.push({
            productId: dbProd.id,
            sku: dbProd.sku,
            name: line.name,
            hsnCode: line.hsnCode || dbProd.hsnCode,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            gstRate: line.gstRate,
          });
        }
      } else {
        // Non-catalog line (e.g. fitment labor from a WorkJob)
        if (auth.user.role === "ACCOUNTANT") {
          const isApprovedWorkLabor =
            linkedWork &&
            linkedWork.laborCharge > 0 &&
            Math.abs(line.unitPrice - linkedWork.laborCharge) < 0.01 &&
            line.quantity === 1;
          const matchingWorkItem = linkedWork?.items.find(
            (wi) =>
              wi.itemName === line.name &&
              Math.abs(wi.unitPrice - line.unitPrice) < 0.01
          );
          if (!isApprovedWorkLabor && !matchingWorkItem) {
            return NextResponse.json(
              {
                error:
                  "Only Admins can add custom prices. Please select a product from the catalog.",
              },
              { status: 403 }
            );
          }
        }
        normalizedLines.push(line);
      }
    }

    const calc = calculateGstInvoice(normalizedLines, data.discount, data.taxType);

    if (calc.grandTotal <= 0) {
      return NextResponse.json(
        { error: "Invoice grand total must be greater than ₹0" },
        { status: 400 }
      );
    }

    const paidAmount =
      data.paymentMode === "CREDIT"
        ? 0
        : data.paidAmount !== undefined
          ? round2(Math.min(Math.max(0, data.paidAmount), calc.grandTotal))
          : calc.grandTotal;

    const balanceDue = round2(Math.max(0, calc.grandTotal - paidAmount));
    const paymentStatus =
      balanceDue <= 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID";

    if (balanceDue > 0 && (customerName === "Walk-in Customer" || customerPhone === "Walk-in")) {
      return NextResponse.json(
        { error: "Customer Name and Phone are required for Credit / Partial Udhaar bills" },
        { status: 400 }
      );
    }

    const year = new Date().getFullYear();
    const count = await prisma.invoice.count();
    const invoiceNumber = `CZ-${year}-${String(count + 144).padStart(4, "0")}`;

    const invoice = await prisma.$transaction(async (tx) => {
      const skipStockDeductionForWork = linkedWork?.stockDeducted ?? false;

      if (!skipStockDeductionForWork) {
        for (const item of calc.items) {
          if (item.productId) {
            const prod = await tx.product.findUnique({
              where: { id: item.productId },
            });
            if (!prod) continue;
            if (prod.stock < item.quantity) {
              throw new Error(
                `Insufficient stock for ${prod.name} (Available: ${prod.stock}, Requested: ${item.quantity})`
              );
            }
            await tx.product.update({
              where: { id: prod.id },
              data: { stock: { decrement: item.quantity } },
            });
          }
        }
      }

      const created = await tx.invoice.create({
        data: {
          invoiceNumber,
          invoiceDate: new Date(),
          workJobId: data.workJobId ?? null,
          customerName,
          customerPhone,
          customerGstin: data.customerGstin?.trim().toUpperCase() || null,
          vehicleNumber: data.vehicleNumber?.trim().toUpperCase() || null,
          carMakeModel: data.carMakeModel?.trim() || null,
          taxType: data.taxType,
          placeOfSupply: data.placeOfSupply.trim(),
          subtotal: calc.subtotal,
          discount: calc.discount,
          taxableAmount: calc.taxableAmount,
          cgstAmount: calc.cgstAmount,
          sgstAmount: calc.sgstAmount,
          igstAmount: calc.igstAmount,
          totalGst: calc.totalGst,
          roundOff: calc.roundOff,
          grandTotal: calc.grandTotal,
          paidAmount,
          balanceDue,
          paymentStatus,
          paymentMode: data.paymentMode,
          notes: data.notes?.trim() || null,
          createdById: auth.user.id,
          items: {
            create: calc.items.map((i) => ({
              productId: i.productId,
              sku: i.sku,
              name: i.name,
              hsnCode: i.hsnCode,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              gstRate: i.gstRate,
              taxableValue: i.taxableValue,
              cgst: i.cgst,
              sgst: i.sgst,
              igst: i.igst,
              total: i.total,
            })),
          },
        },
        include: { items: true, workJob: true },
      });

      await tx.ledgerEntry.create({
        data: {
          entryDate: created.invoiceDate,
          partyType: "CUSTOMER",
          partyName: created.customerName,
          partyPhone: created.customerPhone,
          entryType: "DEBIT",
          transactionKind: "INVOICE_BILLED",
          amount: created.grandTotal,
          paymentMode: "CREDIT",
          reference: created.invoiceNumber,
          notes: `GST Invoice ${created.invoiceNumber}`,
          invoiceId: created.id,
        },
      });

      if (paidAmount > 0) {
        await tx.ledgerEntry.create({
          data: {
            entryDate: created.invoiceDate,
            partyType: "CUSTOMER",
            partyName: created.customerName,
            partyPhone: created.customerPhone,
            entryType: "CREDIT",
            transactionKind: "CUSTOMER_PAYMENT",
            amount: paidAmount,
            paymentMode: data.paymentMode === "CREDIT" ? "CASH" : data.paymentMode,
            reference: created.invoiceNumber,
            notes: `Initial payment for ${created.invoiceNumber}`,
            invoiceId: created.id,
          },
        });
      }

      return created;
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
    const message = err instanceof Error ? err.message : "Failed to create invoice";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
