import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

const productSchema = z.object({
  sku: z.string().min(2, "SKU is required"),
  name: z.string().min(2, "Product name is required"),
  category: z.string().min(2, "Category is required"),
  compatibleModels: z.string().min(2, "Compatible models are required"),
  hsnCode: z.string().min(2).default("8708"),
  purchasePrice: z.number().min(0),
  sellingPrice: z.number().positive("Selling price must be greater than 0"),
  gstRate: z.number().refine((v) => [5, 12, 18, 28].includes(v), {
    message: "GST rate must be 5%, 12%, 18%, or 28%",
  }),
  stock: z.number().int().min(0),
  lowStockThreshold: z.number().int().min(0).default(5),
  unit: z.string().min(1).default("PCS"),
  supplierName: z.string().nullable().optional(),
});

export async function GET(request: Request) {
  // Both ADMIN and ACCOUNTANT can read catalog (Accountant needs product dropdown in standalone invoicing)
  const auth = await requireApiRole(["ADMIN", "ACCOUNTANT"]);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const category = searchParams.get("category") || "ALL";
  const stockFilter = searchParams.get("stockFilter") || "ALL";

  const products = await prisma.product.findMany({
    where: { isActive: true },
    orderBy: [{ name: "asc" }],
  });

  const filtered = products.filter((p) => {
    if (category !== "ALL" && p.category !== category) return false;
    if (stockFilter === "LOW" && p.stock > p.lowStockThreshold) return false;
    if (stockFilter === "OUT" && p.stock > 0) return false;
    if (search) {
      const hay = `${p.sku} ${p.name} ${p.category} ${p.compatibleModels} ${p.supplierName ?? ""}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const summary = {
    totalSkus: products.length,
    totalUnits: products.reduce((s, p) => s + p.stock, 0),
    lowStockCount: products.filter((p) => p.stock <= p.lowStockThreshold).length,
    costValuation: Math.round(products.reduce((s, p) => s + p.stock * p.purchasePrice, 0)),
    retailValuation: Math.round(products.reduce((s, p) => s + p.stock * p.sellingPrice, 0)),
  };

  return NextResponse.json({ products: filtered, summary });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = productSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid product details" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const sku = d.sku.trim().toUpperCase();

    const dup = await prisma.product.findUnique({ where: { sku } });
    if (dup && dup.isActive) {
      return NextResponse.json(
        { error: `SKU "${sku}" already exists in catalog` },
        { status: 409 }
      );
    }

    const product = dup
      ? await prisma.product.update({
          where: { id: dup.id },
          data: {
            ...d,
            sku,
            unit: d.unit.trim().toUpperCase(),
            supplierName: d.supplierName?.trim() || null,
            isActive: true,
          },
        })
      : await prisma.product.create({
          data: {
            ...d,
            sku,
            unit: d.unit.trim().toUpperCase(),
            supplierName: d.supplierName?.trim() || null,
          },
        });

    await logAudit({
      user: auth.user,
      action: "PRODUCT_CREATED",
      entityType: "Product",
      entityId: product.id,
      details: `Added SKU ${product.sku} — ${product.name} (Stock: ${product.stock})`,
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    console.error("Create product error:", err);
    return NextResponse.json({ error: "Failed to save product" }, { status: 500 });
  }
}

