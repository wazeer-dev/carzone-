import * as XLSX from "xlsx";
import { formatDate, formatDateTime, getDeadlineAlert } from "@/lib/format";

export interface ParsedInventoryRow {
  rowNumber: number;
  sku: string;
  name: string;
  category: string;
  compatibleModels: string;
  hsnCode: string;
  purchasePrice: number;
  sellingPrice: number;
  gstRate: number;
  stock: number;
  lowStockThreshold: number;
  unit: string;
  supplierName: string | null;
}

export interface InventoryRowValidationError {
  rowNumber: number;
  sku?: string;
  name?: string;
  error: string;
}

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function pickField(
  normalizedRow: Record<string, unknown>,
  candidates: string[]
): unknown {
  for (const c of candidates) {
    if (c in normalizedRow && normalizedRow[c] !== undefined && normalizedRow[c] !== "") {
      return normalizedRow[c];
    }
  }
  return undefined;
}

export function buildInventoryTemplateBuffer(): Buffer {
  const sampleRows = [
    {
      SKU: "AUD-SNY-XAV3200",
      "Product Name": "Sony XAV-AX3200 6.95\" CarPlay Stereo",
      Category: "Audio & Infotainment",
      "Compatible Car Models": "Universal 2-DIN (Creta / Swift / Baleno / Innova)",
      "HSN Code": "8527",
      "Purchase Price": 13800,
      "Selling Price": 16900,
      "GST %": 28,
      "Current Stock": 8,
      "Low Stock Threshold": 3,
      Unit: "PCS",
      "Supplier Name": "Kochi Auto Sound Distributors",
    },
    {
      SKU: "LGT-OSR-H4LED",
      "Product Name": "Osram Night Breaker LED H4 50W Pair",
      Category: "Lighting & Fog Lamps",
      "Compatible Car Models": "Maruti Swift / Alto / Hyundai i20 / Tata Punch",
      "HSN Code": "8512",
      "Purchase Price": 2650,
      "Selling Price": 3550,
      "GST %": 18,
      "Current Stock": 14,
      "Low Stock Threshold": 5,
      Unit: "PAIR",
      "Supplier Name": "AutoLux Electricals Pvt Ltd",
    },
    {
      SKU: "MAT-7D-CRETA24",
      "Product Name": "Custom 7D Luxury Floor Mat Set (Tan/Black)",
      Category: "Floor Mats & Boot Mats",
      "Compatible Car Models": "Hyundai Creta (2020-2026)",
      "HSN Code": "8708",
      "Purchase Price": 2200,
      "Selling Price": 3400,
      "GST %": 18,
      "Current Stock": 6,
      "Low Stock Threshold": 3,
      Unit: "SET",
      "Supplier Name": "Cochin Auto Trim Works",
    },
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws["!cols"] = [
    { wch: 18 },
    { wch: 36 },
    { wch: 24 },
    { wch: 42 },
    { wch: 10 },
    { wch: 14 },
    { wch: 14 },
    { wch: 8 },
    { wch: 14 },
    { wch: 18 },
    { wch: 8 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, "Inventory Template");

  const instructions = [
    { Field: "SKU", Requirement: "Required, unique code (existing SKUs will be updated)" },
    { Field: "Product Name", Requirement: "Required accessory or part title" },
    { Field: "Category", Requirement: "Audio & Infotainment, Lighting & Fog Lamps, Seat Covers & Upholstery, Floor Mats & Boot Mats, Detailing & Care, Dashcam & Security, Exterior Styling, Interior Accessories, Horns & Electricals" },
    { Field: "Compatible Car Models", Requirement: "Comma/slash separated car models or Universal" },
    { Field: "HSN Code", Requirement: "4-8 digit Indian GST HSN code (default 8708)" },
    { Field: "Purchase Price", Requirement: "Numeric cost price in INR (>= 0)" },
    { Field: "Selling Price", Requirement: "Numeric tax-exclusive selling price in INR (> 0)" },
    { Field: "GST %", Requirement: "Must be one of: 5, 12, 18, 28" },
    { Field: "Current Stock", Requirement: "Whole number >= 0" },
    { Field: "Low Stock Threshold", Requirement: "Whole number >= 0 (default 5)" },
    { Field: "Unit", Requirement: "PCS, PAIR, SET, KIT, LTR, etc. (default PCS)" },
    { Field: "Supplier Name", Requirement: "Optional default vendor name" },
  ];
  const wsGuide = XLSX.utils.json_to_sheet(instructions);
  wsGuide["!cols"] = [{ wch: 24 }, { wch: 90 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, "Instructions");

  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

export function parseInventoryExcelBuffer(arrayBuffer: ArrayBuffer): {
  rows: ParsedInventoryRow[];
  errors: InventoryRowValidationError[];
} {
  const wb = XLSX.read(arrayBuffer, { type: "array" });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    return {
      rows: [],
      errors: [{ rowNumber: 1, error: "Workbook contains no worksheets." }],
    };
  }

  const sheet = wb.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  if (rawRows.length === 0) {
    return {
      rows: [],
      errors: [{ rowNumber: 1, error: "Worksheet is empty." }],
    };
  }

  const validGstRates = new Set([5, 12, 18, 28]);
  const rows: ParsedInventoryRow[] = [];
  const errors: InventoryRowValidationError[] = [];
  const seenSkus = new Set<string>();

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2; // +2 accounts for 1-based header row
    const norm: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      norm[normalizeKey(k)] = typeof v === "string" ? v.trim() : v;
    }

    const skuRaw = String(
      pickField(norm, ["sku", "skucode", "productcode", "itemcode"]) ?? ""
    )
      .trim()
      .toUpperCase();
    const nameRaw = String(
      pickField(norm, ["productname", "name", "itemname", "title"]) ?? ""
    ).trim();
    const categoryRaw = String(
      pickField(norm, ["category", "productcategory", "group"]) ??
        "Interior Accessories"
    ).trim();
    const compatibleRaw = String(
      pickField(norm, [
        "compatiblecarmodels",
        "compatiblemodels",
        "carmodel",
        "compatibility",
        "models",
      ]) ?? "Universal"
    ).trim();
    const hsnRaw = String(
      pickField(norm, ["hsncode", "hsn", "sac"]) ?? "8708"
    ).trim();

    const purchaseNum = Number(
      pickField(norm, ["purchaseprice", "costprice", "cost", "buyprice"]) ?? 0
    );
    const sellingNum = Number(
      pickField(norm, ["sellingprice", "saleprice", "price", "mrp", "rate"]) ?? 0
    );
    const gstRaw = pickField(norm, ["gst", "gstrate", "gstpercent", "taxrate"]);
    const gstNum = Number(
      typeof gstRaw === "string" ? gstRaw.replace("%", "").trim() : gstRaw ?? 18
    );
    const stockNum = Number(
      pickField(norm, ["currentstock", "stock", "qty", "quantity"]) ?? 0
    );
    const thresholdNum = Number(
      pickField(norm, [
        "lowstockthreshold",
        "threshold",
        "minstock",
        "reorderlevel",
      ]) ?? 5
    );
    const unitRaw = String(pickField(norm, ["unit", "uom"]) ?? "PCS")
      .trim()
      .toUpperCase();
    const supplierRaw = String(
      pickField(norm, ["suppliername", "supplier", "vendor"]) ?? ""
    ).trim();

    const rowErrors: string[] = [];
    if (!skuRaw) rowErrors.push("SKU is required");
    if (!nameRaw) rowErrors.push("Product Name is required");
    if (skuRaw && seenSkus.has(skuRaw)) {
      rowErrors.push(`Duplicate SKU "${skuRaw}" inside upload file`);
    }
    if (!Number.isFinite(purchaseNum) || purchaseNum < 0) {
      rowErrors.push("Purchase Price must be >= 0");
    }
    if (!Number.isFinite(sellingNum) || sellingNum <= 0) {
      rowErrors.push("Selling Price must be > 0");
    }
    if (!validGstRates.has(gstNum)) {
      rowErrors.push("GST % must be 5, 12, 18, or 28");
    }
    if (!Number.isInteger(stockNum) || stockNum < 0) {
      rowErrors.push("Current Stock must be a whole number >= 0");
    }
    if (!Number.isInteger(thresholdNum) || thresholdNum < 0) {
      rowErrors.push("Low Stock Threshold must be a whole number >= 0");
    }

    if (rowErrors.length > 0) {
      errors.push({
        rowNumber,
        sku: skuRaw || undefined,
        name: nameRaw || undefined,
        error: rowErrors.join("; "),
      });
      return;
    }

    seenSkus.add(skuRaw);
    rows.push({
      rowNumber,
      sku: skuRaw,
      name: nameRaw,
      category: categoryRaw || "Interior Accessories",
      compatibleModels: compatibleRaw || "Universal",
      hsnCode: hsnRaw || "8708",
      purchasePrice: Math.round(purchaseNum * 100) / 100,
      sellingPrice: Math.round(sellingNum * 100) / 100,
      gstRate: gstNum,
      stock: stockNum,
      lowStockThreshold: thresholdNum,
      unit: unitRaw || "PCS",
      supplierName: supplierRaw || null,
    });
  });

  return { rows, errors };
}

function autoWidth(rows: Record<string, unknown>[]): XLSX.ColInfo[] {
  if (rows.length === 0) return [];
  const keys = Object.keys(rows[0]);
  return keys.map((key) => {
    const maxLen = Math.max(
      key.length,
      ...rows.map((r) => String(r[key] ?? "").length)
    );
    return { wch: Math.min(Math.max(maxLen + 3, 12), 42) };
  });
}

export function buildSalesGstWorkbook(
  invoices: Array<{
    invoiceNumber: string;
    invoiceDate: Date;
    customerName: string;
    customerPhone: string;
    customerGstin: string | null;
    vehicleNumber: string | null;
    placeOfSupply: string;
    taxType: string;
    subtotal: number;
    discount: number;
    taxableAmount: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    totalGst: number;
    roundOff: number;
    grandTotal: number;
    paidAmount: number;
    balanceDue: number;
    paymentStatus: string;
    paymentMode: string;
    items: Array<{
      hsnCode: string;
      gstRate: number;
      quantity: number;
      taxableValue: number;
      cgst: number;
      sgst: number;
      igst: number;
      total: number;
    }>;
  }>
): Buffer {
  const registerRows = invoices.map((inv) => ({
    "Invoice No": inv.invoiceNumber,
    "Invoice Date": formatDate(inv.invoiceDate),
    "Customer Name": inv.customerName,
    Phone: inv.customerPhone,
    "Customer GSTIN": inv.customerGstin || "Unregistered (B2C)",
    "Vehicle No": inv.vehicleNumber || "—",
    "Place of Supply": inv.placeOfSupply,
    "Tax Type": inv.taxType === "INTER_STATE" ? "Inter-State (IGST)" : "Intra-State (CGST+SGST)",
    "Gross Subtotal (INR)": inv.subtotal,
    "Discount (INR)": inv.discount,
    "Taxable Value (INR)": inv.taxableAmount,
    "CGST (INR)": inv.cgstAmount,
    "SGST (INR)": inv.sgstAmount,
    "IGST (INR)": inv.igstAmount,
    "Total GST (INR)": inv.totalGst,
    "Round Off (INR)": inv.roundOff,
    "Grand Total (INR)": inv.grandTotal,
    "Paid Amount (INR)": inv.paidAmount,
    "Balance Due (INR)": inv.balanceDue,
    "Payment Status": inv.paymentStatus,
    "Payment Mode": inv.paymentMode,
  }));

  if (registerRows.length > 0) {
    registerRows.push({
      "Invoice No": "TOTAL",
      "Invoice Date": "",
      "Customer Name": `${invoices.length} Invoices`,
      Phone: "",
      "Customer GSTIN": "",
      "Vehicle No": "",
      "Place of Supply": "",
      "Tax Type": "",
      "Gross Subtotal (INR)": invoices.reduce((s, i) => s + i.subtotal, 0),
      "Discount (INR)": invoices.reduce((s, i) => s + i.discount, 0),
      "Taxable Value (INR)": invoices.reduce((s, i) => s + i.taxableAmount, 0),
      "CGST (INR)": invoices.reduce((s, i) => s + i.cgstAmount, 0),
      "SGST (INR)": invoices.reduce((s, i) => s + i.sgstAmount, 0),
      "IGST (INR)": invoices.reduce((s, i) => s + i.igstAmount, 0),
      "Total GST (INR)": invoices.reduce((s, i) => s + i.totalGst, 0),
      "Round Off (INR)": invoices.reduce((s, i) => s + i.roundOff, 0),
      "Grand Total (INR)": invoices.reduce((s, i) => s + i.grandTotal, 0),
      "Paid Amount (INR)": invoices.reduce((s, i) => s + i.paidAmount, 0),
      "Balance Due (INR)": invoices.reduce((s, i) => s + i.balanceDue, 0),
      "Payment Status": "",
      "Payment Mode": "",
    });
  }

  // HSN & GST Rate wise summary
  const hsnMap = new Map<
    string,
    {
      hsnCode: string;
      gstRate: number;
      qty: number;
      taxable: number;
      cgst: number;
      sgst: number;
      igst: number;
      total: number;
    }
  >();

  for (const inv of invoices) {
    for (const item of inv.items) {
      const key = `${item.hsnCode}__${item.gstRate}`;
      const existing = hsnMap.get(key) ?? {
        hsnCode: item.hsnCode,
        gstRate: item.gstRate,
        qty: 0,
        taxable: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        total: 0,
      };
      existing.qty += item.quantity;
      existing.taxable += item.taxableValue;
      existing.cgst += item.cgst;
      existing.sgst += item.sgst;
      existing.igst += item.igst;
      existing.total += item.total;
      hsnMap.set(key, existing);
    }
  }

  const hsnRows = Array.from(hsnMap.values()).map((h) => ({
    "HSN / SAC": h.hsnCode,
    "GST Rate (%)": h.gstRate,
    "Total Qty": h.qty,
    "Taxable Value (INR)": Math.round(h.taxable * 100) / 100,
    "CGST (INR)": Math.round(h.cgst * 100) / 100,
    "SGST (INR)": Math.round(h.sgst * 100) / 100,
    "IGST (INR)": Math.round(h.igst * 100) / 100,
    "Total Invoice Value (INR)": Math.round(h.total * 100) / 100,
  }));

  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.json_to_sheet(
    registerRows.length > 0 ? registerRows : [{ Info: "No invoices in selected date range" }]
  );
  ws1["!cols"] = autoWidth(registerRows);
  XLSX.utils.book_append_sheet(wb, ws1, "GSTR-1 Sales Register");

  const ws2 = XLSX.utils.json_to_sheet(
    hsnRows.length > 0 ? hsnRows : [{ Info: "No HSN data in selected date range" }]
  );
  ws2["!cols"] = autoWidth(hsnRows);
  XLSX.utils.book_append_sheet(wb, ws2, "HSN Summary");

  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

export function buildProfitLossWorkbook(params: {
  startDate: string;
  endDate: string;
  invoices: Array<{
    taxableAmount: number;
    totalGst: number;
    grandTotal: number;
    paidAmount: number;
  }>;
  expenses: Array<{
    expenseNumber: string;
    expenseDate: Date;
    type: string;
    category: string;
    title: string;
    vendorName: string | null;
    billNumber: string | null;
    amount: number;
    gstAmount: number;
    totalAmount: number;
    paidAmount: number;
    paymentStatus: string;
    paymentMode: string;
  }>;
}): Buffer {
  const grossSales = params.invoices.reduce((s, i) => s + i.grandTotal, 0);
  const taxableSales = params.invoices.reduce((s, i) => s + i.taxableAmount, 0);
  const gstCollected = params.invoices.reduce((s, i) => s + i.totalGst, 0);
  const collectedRevenue = params.invoices.reduce((s, i) => s + i.paidAmount, 0);

  const supplierPurchases = params.expenses
    .filter((e) => e.type === "SUPPLIER_PURCHASE")
    .reduce((s, e) => s + e.totalAmount, 0);
  const shopExpenses = params.expenses
    .filter((e) => e.type === "SHOP_EXPENSE")
    .reduce((s, e) => s + e.totalAmount, 0);
  const totalExpenses = supplierPurchases + shopExpenses;
  const inputGst = params.expenses.reduce((s, e) => s + e.gstAmount, 0);
  const netProfit = grossSales - totalExpenses;
  const netMargin = grossSales > 0 ? (netProfit / grossSales) * 100 : 0;

  const summaryRows = [
    { Metric: "Report Period", Amount_INR: `${params.startDate} to ${params.endDate}` },
    { Metric: "Total Invoices Count", Amount_INR: params.invoices.length },
    { Metric: "Taxable Sales Revenue (Excl. GST)", Amount_INR: Math.round(taxableSales * 100) / 100 },
    { Metric: "Output GST Collected", Amount_INR: Math.round(gstCollected * 100) / 100 },
    { Metric: "Gross Billed Revenue (Incl. GST)", Amount_INR: Math.round(grossSales * 100) / 100 },
    { Metric: "Total Cash/UPI/Bank Collected", Amount_INR: Math.round(collectedRevenue * 100) / 100 },
    { Metric: "Supplier Stock Purchase Bills", Amount_INR: Math.round(supplierPurchases * 100) / 100 },
    { Metric: "Shop Operating Expenses", Amount_INR: Math.round(shopExpenses * 100) / 100 },
    { Metric: "Total Outflows & Purchases", Amount_INR: Math.round(totalExpenses * 100) / 100 },
    { Metric: "Input GST on Purchases", Amount_INR: Math.round(inputGst * 100) / 100 },
    { Metric: "Net Profit / (Loss)", Amount_INR: Math.round(netProfit * 100) / 100 },
    { Metric: "Net Profit Margin (%)", Amount_INR: `${netMargin.toFixed(2)}%` },
  ];

  // Category breakdown
  const catTotals = new Map<string, number>();
  for (const e of params.expenses) {
    catTotals.set(e.category, (catTotals.get(e.category) ?? 0) + e.totalAmount);
  }
  const categoryRows = Array.from(catTotals.entries()).map(([category, total]) => ({
    Category: category,
    "Total Amount (INR)": Math.round(total * 100) / 100,
    "Share of Expenses (%)":
      totalExpenses > 0 ? `${((total / totalExpenses) * 100).toFixed(1)}%` : "0%",
  }));

  const expenseRows = params.expenses.map((e) => ({
    "Expense No": e.expenseNumber,
    Date: formatDate(e.expenseDate),
    Type: e.type === "SUPPLIER_PURCHASE" ? "Supplier Purchase Bill" : "Shop Expense",
    Category: e.category,
    Title: e.title,
    "Vendor / Payee": e.vendorName || "—",
    "Bill Ref": e.billNumber || "—",
    "Base Amount (INR)": e.amount,
    "Input GST (INR)": e.gstAmount,
    "Total Amount (INR)": e.totalAmount,
    "Paid Amount (INR)": e.paidAmount,
    Status: e.paymentStatus,
    "Payment Mode": e.paymentMode,
  }));

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary["!cols"] = [{ wch: 38 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, "P&L Summary");

  const wsCats = XLSX.utils.json_to_sheet(
    categoryRows.length > 0 ? categoryRows : [{ Info: "No expenses in range" }]
  );
  wsCats["!cols"] = autoWidth(categoryRows);
  XLSX.utils.book_append_sheet(wb, wsCats, "Category Breakdown");

  const wsDetails = XLSX.utils.json_to_sheet(
    expenseRows.length > 0 ? expenseRows : [{ Info: "No expenses in range" }]
  );
  wsDetails["!cols"] = autoWidth(expenseRows);
  XLSX.utils.book_append_sheet(wb, wsDetails, "Expenses & Purchase Bills");

  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

export function buildInventoryValuationWorkbook(
  products: Array<{
    sku: string;
    name: string;
    category: string;
    compatibleModels: string;
    hsnCode: string;
    unit: string;
    stock: number;
    lowStockThreshold: number;
    purchasePrice: number;
    sellingPrice: number;
    gstRate: number;
    supplierName: string | null;
  }>
): Buffer {
  const rows = products.map((p) => {
    const costValuation = Math.round(p.stock * p.purchasePrice * 100) / 100;
    const retailValuation = Math.round(p.stock * p.sellingPrice * 100) / 100;
    const stockStatus =
      p.stock <= 0
        ? "OUT OF STOCK"
        : p.stock <= p.lowStockThreshold
          ? "LOW STOCK"
          : "IN STOCK";

    return {
      SKU: p.sku,
      "Product Name": p.name,
      Category: p.category,
      "Compatible Models": p.compatibleModels,
      "HSN Code": p.hsnCode,
      Unit: p.unit,
      "Current Stock": p.stock,
      "Low Stock Alert Level": p.lowStockThreshold,
      "Stock Status": stockStatus,
      "Purchase Price (INR)": p.purchasePrice,
      "Selling Price (INR)": p.sellingPrice,
      "GST %": p.gstRate,
      "Stock Cost Value (INR)": costValuation,
      "Stock Retail Value (INR)": retailValuation,
      "Potential Gross Margin (INR)": Math.round((retailValuation - costValuation) * 100) / 100,
      Supplier: p.supplierName || "—",
    };
  });

  if (rows.length > 0) {
    const totalQty = products.reduce((s, p) => s + p.stock, 0);
    const totalCost = products.reduce((s, p) => s + p.stock * p.purchasePrice, 0);
    const totalRetail = products.reduce((s, p) => s + p.stock * p.sellingPrice, 0);
    rows.push({
      SKU: "TOTAL",
      "Product Name": `${products.length} Active SKUs`,
      Category: "",
      "Compatible Models": "",
      "HSN Code": "",
      Unit: "",
      "Current Stock": totalQty,
      "Low Stock Alert Level": 0,
      "Stock Status": "",
      "Purchase Price (INR)": 0,
      "Selling Price (INR)": 0,
      "GST %": 0,
      "Stock Cost Value (INR)": Math.round(totalCost * 100) / 100,
      "Stock Retail Value (INR)": Math.round(totalRetail * 100) / 100,
      "Potential Gross Margin (INR)": Math.round((totalRetail - totalCost) * 100) / 100,
      Supplier: "",
    });
  }

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(
    rows.length > 0 ? rows : [{ Info: "No products in inventory" }]
  );
  ws["!cols"] = autoWidth(rows);
  XLSX.utils.book_append_sheet(wb, ws, "Stock Valuation");

  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

export function buildWorkPipelineWorkbook(
  works: Array<{
    jobNumber: string;
    createdAt: Date;
    vehicleNumber: string;
    carMakeModel: string;
    customerName: string;
    customerPhone: string;
    accessoriesSummary: string;
    assignedTechnician: string;
    priority: string;
    status: string;
    deadline: Date;
    completedAt: Date | null;
    laborCharge: number;
    invoice: { invoiceNumber: string; grandTotal: number; paymentStatus: string } | null;
  }>
): Buffer {
  const now = new Date();
  const rows = works.map((w) => {
    const alert = getDeadlineAlert(w.deadline, w.status, now);
    let slaOutcome = alert.label;
    if (w.status === "COMPLETED" && w.completedAt) {
      slaOutcome =
        w.completedAt.getTime() <= w.deadline.getTime()
          ? "Completed On Time"
          : "Completed After Deadline";
    }

    return {
      "Job No": w.jobNumber,
      "Created At": formatDateTime(w.createdAt),
      "Vehicle No": w.vehicleNumber,
      "Car Make & Model": w.carMakeModel,
      Customer: w.customerName,
      Phone: w.customerPhone,
      "Accessories & Services": w.accessoriesSummary,
      Technician: w.assignedTechnician,
      Priority: w.priority,
      Status: w.status,
      Deadline: formatDateTime(w.deadline),
      "Completed At": w.completedAt ? formatDateTime(w.completedAt) : "—",
      "SLA Status": slaOutcome,
      "Labor Charge (INR)": w.laborCharge,
      "Billing Status": w.invoice ? `Billed (${w.invoice.invoiceNumber})` : "Unbilled",
      "Invoice Total (INR)": w.invoice?.grandTotal ?? 0,
      "Payment Status": w.invoice?.paymentStatus ?? "—",
    };
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(
    rows.length > 0 ? rows : [{ Info: "No work jobs in selected date range" }]
  );
  ws["!cols"] = autoWidth(rows);
  XLSX.utils.book_append_sheet(wb, ws, "Work Pipeline Report");

  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

export function buildLedgerStatementWorkbook(params: {
  entries: Array<{
    entryDate: Date;
    partyType: string;
    partyName: string;
    partyPhone: string | null;
    entryType: string;
    transactionKind: string;
    amount: number;
    paymentMode: string;
    reference: string | null;
    notes: string | null;
  }>;
}): Buffer {
  const customerMap = new Map<
    string,
    { name: string; phone: string; billed: number; paid: number }
  >();
  const supplierMap = new Map<
    string,
    { name: string; phone: string; billed: number; paid: number }
  >();

  for (const e of params.entries) {
    const key = e.partyName.trim().toLowerCase();
    if (e.partyType === "CUSTOMER") {
      const rec = customerMap.get(key) ?? {
        name: e.partyName,
        phone: e.partyPhone || "—",
        billed: 0,
        paid: 0,
      };
      if (e.entryType === "DEBIT") rec.billed += e.amount;
      else rec.paid += e.amount;
      customerMap.set(key, rec);
    } else {
      const rec = supplierMap.get(key) ?? {
        name: e.partyName,
        phone: e.partyPhone || "—",
        billed: 0,
        paid: 0,
      };
      if (e.entryType === "CREDIT") rec.billed += e.amount;
      else rec.paid += e.amount;
      supplierMap.set(key, rec);
    }
  }

  const customerRows = Array.from(customerMap.values()).map((c) => ({
    "Customer Name": c.name,
    Phone: c.phone,
    "Total Billed / Debit (INR)": Math.round(c.billed * 100) / 100,
    "Total Paid / Credit (INR)": Math.round(c.paid * 100) / 100,
    "Outstanding Receivable (INR)": Math.round((c.billed - c.paid) * 100) / 100,
  }));

  const supplierRows = Array.from(supplierMap.values()).map((s) => ({
    "Supplier Name": s.name,
    Phone: s.phone,
    "Total Billed / Credit (INR)": Math.round(s.billed * 100) / 100,
    "Total Paid / Debit (INR)": Math.round(s.paid * 100) / 100,
    "Outstanding Payable (INR)": Math.round((s.billed - s.paid) * 100) / 100,
  }));

  const entryRows = params.entries.map((e) => ({
    Date: formatDateTime(e.entryDate),
    "Party Type": e.partyType,
    "Party Name": e.partyName,
    Phone: e.partyPhone || "—",
    Transaction: e.transactionKind,
    "Dr / Cr": e.entryType,
    "Amount (INR)": e.amount,
    "Payment Mode": e.paymentMode,
    Reference: e.reference || "—",
    Notes: e.notes || "—",
  }));

  const wb = XLSX.utils.book_new();
  const wsCust = XLSX.utils.json_to_sheet(
    customerRows.length > 0 ? customerRows : [{ Info: "No customer ledger records" }]
  );
  wsCust["!cols"] = autoWidth(customerRows);
  XLSX.utils.book_append_sheet(wb, wsCust, "Customer Receivables");

  const wsSup = XLSX.utils.json_to_sheet(
    supplierRows.length > 0 ? supplierRows : [{ Info: "No supplier ledger records" }]
  );
  wsSup["!cols"] = autoWidth(supplierRows);
  XLSX.utils.book_append_sheet(wb, wsSup, "Supplier Payables");

  const wsEntries = XLSX.utils.json_to_sheet(
    entryRows.length > 0 ? entryRows : [{ Info: "No ledger entries" }]
  );
  wsEntries["!cols"] = autoWidth(entryRows);
  XLSX.utils.book_append_sheet(wb, wsEntries, "Detailed Ledger");

  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

