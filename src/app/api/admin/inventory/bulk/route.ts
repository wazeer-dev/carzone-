import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { parseInventoryExcelBuffer } from "@/lib/excel";

export async function POST(request: Request) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("error" in auth) return auth.error;

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const mode = String(formData.get("mode") || "preview");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach an .xlsx or .csv file" },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const { rows, errors } = parseInventoryExcelBuffer(arrayBuffer);

    const existingSkus = new Set(
      (
        await prisma.product.findMany({
          where: { sku: { in: rows.map((r) => r.sku) } },
          select: { sku: true },
        })
      ).map((p) => p.sku)
    );

    const annotatedRows = rows.map((r) => ({
      ...r,
      operation: existingSkus.has(r.sku) ? ("UPDATE" as const) : ("CREATE" as const),
    }));

    if (mode === "preview") {
      return NextResponse.json({
        rows: annotatedRows,
        errors,
        summary: {
          totalParsed: rows.length + errors.length,
          validCount: rows.length,
          errorCount: errors.length,
          createCount: annotatedRows.filter((r) => r.operation === "CREATE").length,
          updateCount: annotatedRows.filter((r) => r.operation === "UPDATE").length,
        },
      });
    }

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "No valid rows found to import", errors },
        { status: 400 }
      );
    }

    let createdCount = 0;
    let updatedCount = 0;

    await prisma.$transaction(async (tx) => {
      for (const row of annotatedRows) {
        if (row.operation === "UPDATE") {
          await tx.product.update({
            where: { sku: row.sku },
            data: {
              name: row.name,
              category: row.category,
              compatibleModels: row.compatibleModels,
              hsnCode: row.hsnCode,
              purchasePrice: row.purchasePrice,
              sellingPrice: row.sellingPrice,
              gstRate: row.gstRate,
              stock: row.stock,
              lowStockThreshold: row.lowStockThreshold,
              unit: row.unit,
              supplierName: row.supplierName,
              isActive: true,
            },
          });
          updatedCount += 1;
        } else {
          await tx.product.create({
            data: {
              sku: row.sku,
              name: row.name,
              category: row.category,
              compatibleModels: row.compatibleModels,
              hsnCode: row.hsnCode,
              purchasePrice: row.purchasePrice,
              sellingPrice: row.sellingPrice,
              gstRate: row.gstRate,
              stock: row.stock,
              lowStockThreshold: row.lowStockThreshold,
              unit: row.unit,
              supplierName: row.supplierName,
            },
          });
          createdCount += 1;
        }
      }
    });

    await logAudit({
      user: auth.user,
      action: "PRODUCT_BULK_IMPORT",
      entityType: "Product",
      details: `Bulk Excel import from "${file.name}": ${createdCount} created, ${updatedCount} updated, ${errors.length} skipped`,
    });

    return NextResponse.json({
      ok: true,
      createdCount,
      updatedCount,
      skippedErrors: errors.length,
    });
  } catch (err) {
    console.error("Bulk upload error:", err);
    return NextResponse.json(
      { error: "Failed to parse Excel/CSV file. Please use the sample template format." },
      { status: 400 }
    );
  }
}

