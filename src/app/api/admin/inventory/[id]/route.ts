import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

const patchProductSchema = z.object({
  sku: z.string().min(2).optional(),
  name: z.string().min(2).optional(),
  category: z.string().min(2).optional(),
  compatibleModels: z.string().min(2).optional(),
  hsnCode: z.string().min(2).optional(),
  purchasePrice: z.number().min(0).optional(),
  sellingPrice: z.number().positive().optional(),
  gstRate: z
    .number()
    .refine((v) => [5, 12, 18, 28].includes(v), {
      message: "GST rate must be 5, 12, 18, or 28",
    })
    .optional(),
  stock: z.number().int().min(0).optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
  unit: z.string().min(1).optional(),
  supplierName: z.string().nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const body = await request.json();
  const parsed = patchProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid product update" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const normalizedSku = d.sku ? d.sku.trim().toUpperCase() : undefined;
  if (normalizedSku && normalizedSku !== existing.sku) {
    const conflict = await prisma.product.findUnique({ where: { sku: normalizedSku } });
    if (conflict) {
      return NextResponse.json(
        { error: `SKU "${normalizedSku}" is already assigned to another item` },
        { status: 409 }
      );
    }
  }

  const updated = await prisma.product.update({
    where: { id },
    data: {
      ...d,
      sku: normalizedSku,
      unit: d.unit ? d.unit.trim().toUpperCase() : undefined,
      supplierName:
        d.supplierName !== undefined ? d.supplierName?.trim() || null : undefined,
    },
  });

  await logAudit({
    user: auth.user,
    action: "PRODUCT_UPDATED",
    entityType: "Product",
    entityId: updated.id,
    details: `Updated ${updated.sku} — ${updated.name} (Stock: ${updated.stock}, Price: ₹${updated.sellingPrice})`,
  });

  return NextResponse.json({ product: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.product.findUnique({
    where: { id },
    include: {
      _count: { select: { invoiceItems: true, workJobItems: true } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  if (existing._count.invoiceItems > 0 || existing._count.workJobItems > 0) {
    await prisma.product.update({
      where: { id },
      data: { isActive: false },
    });
  } else {
    await prisma.product.delete({ where: { id } });
  }

  await logAudit({
    user: auth.user,
    action: "PRODUCT_DELETED",
    entityType: "Product",
    entityId: id,
    details: `Removed SKU ${existing.sku} (${existing.name}) from active catalog`,
  });

  return NextResponse.json({ ok: true });
}

