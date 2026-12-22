import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createOrReactivateProduct,
  getErrorStatusAndMessage,
  listProducts,
} from "@/lib/db";
import { requireApiRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

const createProductSchema = z.object({
  sku: z.string().min(2, "SKU is required"),
  name: z.string().min(2, "Product name is required"),
  category: z.string().min(2, "Category is required"),
  compatibleModels: z.string().min(2, "Compatible models are required"),
  hsnCode: z.string().min(2).default("8708"),
  purchasePrice: z.number().min(0).optional().default(0),
  sellingPrice: z.number().min(0).optional().default(0),
  gstRate: z.number().refine((v) => [5, 12, 18, 28].includes(v), {
    message: "GST rate must be 5%, 12%, 18%, or 28%",
  }),
  stock: z.number().int().min(0).default(0),
  lowStockThreshold: z.number().int().min(0).default(5),
  unit: z.string().min(1).default("PCS"),
  supplierName: z.string().nullable().optional(),
});

export async function GET() {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  const products = await listProducts(true);

  // Hide purchase cost from Accountant role; expose full object to Admin
  const sanitized =
    auth.user.role === "ADMIN"
      ? products
      : products.map(({ purchasePrice: _cost, ...rest }) => rest);

  return NextResponse.json({ products: sanitized });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();

    // Enforce Admin-only pricing rule
    if (
      auth.user.role === "ACCOUNTANT" &&
      ((typeof body.sellingPrice === "number" && body.sellingPrice > 0) ||
        (typeof body.purchasePrice === "number" && body.purchasePrice > 0))
    ) {
      return NextResponse.json(
        { error: "Only Admin can set or change product prices" },
        { status: 403 }
      );
    }

    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid product details" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (auth.user.role === "ADMIN" && d.sellingPrice <= 0) {
      return NextResponse.json(
        { error: "Admin must enter a selling price greater than ₹0" },
        { status: 400 }
      );
    }

    const finalPurchasePrice = auth.user.role === "ADMIN" ? d.purchasePrice : 0;
    const finalSellingPrice = auth.user.role === "ADMIN" ? d.sellingPrice : 0;

    const product = await createOrReactivateProduct({
      sku: d.sku,
      name: d.name,
      category: d.category,
      compatibleModels: d.compatibleModels,
      hsnCode: d.hsnCode,
      purchasePrice: finalPurchasePrice,
      sellingPrice: finalSellingPrice,
      gstRate: d.gstRate,
      stock: d.stock,
      lowStockThreshold: d.lowStockThreshold,
      unit: d.unit,
      supplierName: d.supplierName ?? null,
    });

    await logAudit({
      user: auth.user,
      action:
        auth.user.role === "ACCOUNTANT"
          ? "PRODUCT_CREATED_PENDING_PRICE"
          : "PRODUCT_CREATED",
      entityType: "Product",
      entityId: product.id,
      details: `${auth.user.role} added SKU ${product.sku} — ${product.name} (Selling: ${
        product.sellingPrice > 0 ? `₹${product.sellingPrice}` : "Pending Admin Price"
      })`,
    });

    const responseProduct =
      auth.user.role === "ADMIN"
        ? product
        : (({ purchasePrice: _cost, ...rest }) => rest)(product);

    return NextResponse.json({ product: responseProduct }, { status: 201 });
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(
      err,
      "Failed to save product",
      500
    );
    if (status >= 500) console.error("Accounts create product error:", err);
    return NextResponse.json({ error: message }, { status });
  }
}

