import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { toISTDateKey } from "@/lib/format";
import {
  buildInventoryValuationWorkbook,
  buildLedgerStatementWorkbook,
  buildProfitLossWorkbook,
  buildSalesGstWorkbook,
  buildWorkPipelineWorkbook,
} from "@/lib/excel";

export async function GET(
  request: Request,
  context: { params: Promise<{ type: string }> }
) {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  const { type } = await context.params;
  const { searchParams } = new URL(request.url);
  const startDate = searchParams.get("startDate") || "";
  const endDate = searchParams.get("endDate") || "";

  const inRange = (d: Date) => {
    const key = toISTDateKey(d);
    if (startDate && key < startDate) return false;
    if (endDate && key > endDate) return false;
    return true;
  };

  let buffer: Buffer;
  let filename = `CarZone-Report-${type}.xlsx`;

  switch (type) {
    case "sales-gst-register": {
      const allInvoices = await prisma.invoice.findMany({
        orderBy: { invoiceDate: "desc" },
        include: { items: true },
      });
      const filtered = allInvoices.filter((i) => inRange(i.invoiceDate));
      buffer = buildSalesGstWorkbook(filtered);
      filename = `CarZone-GSTR1-Sales-Register-${startDate || "ALL"}-to-${endDate || "ALL"}.xlsx`;
      break;
    }

    case "profit-loss-expenses": {
      const [allInvoices, allExpenses] = await Promise.all([
        prisma.invoice.findMany({ orderBy: { invoiceDate: "desc" } }),
        prisma.expense.findMany({ orderBy: { expenseDate: "desc" } }),
      ]);
      buffer = buildProfitLossWorkbook({
        startDate: startDate || "Beginning",
        endDate: endDate || "Today",
        invoices: allInvoices.filter((i) => inRange(i.invoiceDate)),
        expenses: allExpenses.filter((e) => inRange(e.expenseDate)),
      });
      filename = `CarZone-PnL-Expenses-${startDate || "ALL"}-to-${endDate || "ALL"}.xlsx`;
      break;
    }

    case "inventory-valuation": {
      const products = await prisma.product.findMany({
        where: { isActive: true },
        orderBy: [{ category: "asc" }, { name: "asc" }],
      });
      buffer = buildInventoryValuationWorkbook(products);
      filename = `CarZone-Inventory-Valuation-${toISTDateKey(new Date())}.xlsx`;
      break;
    }

    case "work-pipeline": {
      const works = await prisma.workJob.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          invoice: {
            select: { invoiceNumber: true, grandTotal: true, paymentStatus: true },
          },
        },
      });
      const filtered = works.filter((w) => inRange(w.createdAt));
      buffer = buildWorkPipelineWorkbook(filtered);
      filename = `CarZone-Work-Pipeline-${startDate || "ALL"}-to-${endDate || "ALL"}.xlsx`;
      break;
    }

    case "ledger-statement": {
      const entries = await prisma.ledgerEntry.findMany({
        orderBy: { entryDate: "desc" },
      });
      const filtered = entries.filter((e) => inRange(e.entryDate));
      buffer = buildLedgerStatementWorkbook({ entries: filtered });
      filename = `CarZone-Ledger-Statement-${startDate || "ALL"}-to-${endDate || "ALL"}.xlsx`;
      break;
    }

    default:
      return NextResponse.json(
        { error: "Unknown report type requested" },
        { status: 400 }
      );
  }

  await logAudit({
    user: auth.user,
    action: "EXCEL_REPORT_EXPORTED",
    entityType: "Report",
    details: `Downloaded ${filename}`,
  });

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

