import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";

export async function GET(request: Request) {
  const auth = await requireApiRole(["ADMIN", "ACCOUNTANT"]);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const results: Array<{
    type: string;
    title: string;
    subtitle: string;
    href: string;
  }> = [];

  const [invoices, products, works] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        OR: [
          { invoiceNumber: { contains: q } },
          { customerName: { contains: q } },
          { vehicleNumber: { contains: q } },
        ],
      },
      take: 4,
      orderBy: { invoiceDate: "desc" },
    }),
    prisma.product.findMany({
      where: {
        isActive: true,
        OR: [
          { sku: { contains: q } },
          { name: { contains: q } },
          { compatibleModels: { contains: q } },
        ],
      },
      take: 4,
    }),
    auth.user.role === "ADMIN"
      ? prisma.workJob.findMany({
          where: {
            OR: [
              { jobNumber: { contains: q } },
              { vehicleNumber: { contains: q } },
              { customerName: { contains: q } },
            ],
          },
          take: 4,
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
  ]);

  for (const w of works) {
    results.push({
      type: "Work Job",
      title: `${w.vehicleNumber} · ${w.jobNumber}`,
      subtitle: `${w.customerName} — ${w.carMakeModel} (${w.status})`,
      href: `/admin/works?q=${encodeURIComponent(w.jobNumber)}`,
    });
  }

  for (const inv of invoices) {
    results.push({
      type: "GST Invoice",
      title: `${inv.invoiceNumber} · ${inv.customerName}`,
      subtitle: `${inv.vehicleNumber || "Retail"} — ₹${inv.grandTotal} (${inv.paymentStatus})`,
      href: `/accounts/invoices?q=${encodeURIComponent(inv.invoiceNumber)}`,
    });
  }

  for (const p of products) {
    results.push({
      type: "Inventory SKU",
      title: `${p.sku} · ${p.name}`,
      subtitle: `Stock: ${p.stock} ${p.unit} — ₹${p.sellingPrice}`,
      href:
        auth.user.role === "ADMIN"
          ? `/admin/inventory?q=${encodeURIComponent(p.sku)}`
          : `/accounts/invoices?q=${encodeURIComponent(p.sku)}`,
    });
  }

  return NextResponse.json({ results: results.slice(0, 8) });
}

