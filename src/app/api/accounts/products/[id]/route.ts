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
  sellingPrice: z.number().min(0).optional(),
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
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing || !existing.isActive) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const body = await request.json();

  // Strictly block price modification by ACCOUNTANT
  if (
    auth.user.role === "ACCOUNTANT" &&
    (body.sellingPrice !== undefined || body.purchasePrice !== undefined)
  ) {
    return NextResponse.json(
      { error: "Only Admin can set or change product prices" },
      { status: 403 }
    );
  }

  const parsed = patchProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid product details" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const normalizedSku = d.sku ? d.sku.trim().toUpperCase() : undefined;
  if (normalizedSku && normalizedSku !== existing.sku) {
    const conflict = await prisma.product.findUnique({
      where: { sku: normalizedSku },
    });
    if (conflict) {
      return NextResponse.json(
        { error: `SKU "${normalizedSku}" already exists` },
        { status: 409 }
      );
    }
  }

  const updated = await prisma.product.update({
    where: { id },
    data: {
      sku: normalizedSku,
      name: d.name?.trim(),
      category: d.category?.trim(),
      compatibleModels: d.compatibleModels?.trim(),
      hsnCode: d.hsnCode?.trim(),
      gstRate: d.gstRate,
      stock: d.stock,
      lowStockThreshold: d.lowStockThreshold,
      unit: d.unit ? d.unit.trim().toUpperCase() : undefined,
      supplierName:
        d.supplierName !== undefined ? d.supplierName?.trim() || null : undefined,
      ...(auth.user.role === "ADMIN"
        ? {
            purchasePrice: d.purchasePrice,
            sellingPrice: d.sellingPrice,
          }
        : {}),
    },
  });

  await logAudit({
    user: auth.user,
    action: "PRODUCT_UPDATED",
    entityType: "Product",
    entityId: updated.id,
    details: `${auth.user.role} updated ${updated.sku} — ${updated.name} (Stock: ${updated.stock})`,
  });

  const responseProduct =
    auth.user.role === "ADMIN"
      ? updated
      : (({ purchasePrice: _cost, ...rest }) => rest)(updated);

  return NextResponse.json({ product: responseProduct });
}

