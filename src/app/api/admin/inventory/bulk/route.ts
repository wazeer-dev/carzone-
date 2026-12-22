import { NextResponse } from "next/server";
import { bulkUpsertProducts, getProductsBySkus } from "@/lib/db";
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
      (await getProductsBySkus(rows.map((r) => r.sku))).map((p) => p.sku)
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

    const { createdCount, updatedCount } = await bulkUpsertProducts(rows);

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

