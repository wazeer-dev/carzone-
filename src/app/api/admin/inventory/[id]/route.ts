import { NextResponse } from "next/server";
import { z } from "zod";
import {
  deleteOrDeactivateProduct,
  getErrorStatusAndMessage,
  updateProductById,
} from "@/lib/db";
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
  const body = await request.json();
  const parsed = patchProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid product update" },
      { status: 400 }
    );
  }

  try {
    const updated = await updateProductById(id, parsed.data, {
      duplicateSkuMessage: (sku) => `SKU "${sku}" is already assigned to another item`,
    });

    await logAudit({
      user: auth.user,
      action: "PRODUCT_UPDATED",
      entityType: "Product",
      entityId: updated.id,
      details: `Updated ${updated.sku} — ${updated.name} (Stock: ${updated.stock}, Price: ₹${updated.sellingPrice})`,
    });

    return NextResponse.json({ product: updated });
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(err, "Failed to update product");
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  try {
    const existing = await deleteOrDeactivateProduct(id);

    await logAudit({
      user: auth.user,
      action: "PRODUCT_DELETED",
      entityType: "Product",
      entityId: id,
      details: `Removed SKU ${existing.sku} (${existing.name}) from active catalog`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(err, "Failed to delete product");
    return NextResponse.json({ error: message }, { status });
  }
}

