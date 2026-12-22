import { NextResponse } from "next/server";
import { listInvoices, listProducts, listWorkJobs } from "@/lib/db";
import { requireApiRole } from "@/lib/auth";

export async function GET(request: Request) {
  const auth = await requireApiRole(["ADMIN", "ACCOUNTANT"]);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }
  const needle = q.toLowerCase();

  const results: Array<{
    type: string;
    title: string;
    subtitle: string;
    href: string;
  }> = [];

  const [allInvoices, allProducts, allWorks] = await Promise.all([
    listInvoices("desc"),
    listProducts(true),
    auth.user.role === "ADMIN"
      ? listWorkJobs({ orderByField: "createdAt" })
      : Promise.resolve([]),
  ]);

  const works = allWorks
    .filter((w) =>
      `${w.jobNumber} ${w.vehicleNumber} ${w.customerName}`
        .toLowerCase()
        .includes(needle)
    )
    .slice(0, 4);

  const invoices = allInvoices
    .filter((inv) =>
      `${inv.invoiceNumber} ${inv.customerName} ${inv.vehicleNumber ?? ""}`
        .toLowerCase()
        .includes(needle)
    )
    .slice(0, 4);

  const products = allProducts
    .filter((p) =>
      `${p.sku} ${p.name} ${p.compatibleModels}`.toLowerCase().includes(needle)
    )
    .slice(0, 4);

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

