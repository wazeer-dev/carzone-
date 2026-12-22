import type { TaxType } from "@/types";

export interface GstLineInput {
  productId?: string | null;
  sku?: string | null;
  name: string;
  hsnCode?: string;
  quantity: number;
  unitPrice: number;
  gstRate: number;
}

export interface CalculatedInvoiceItem {
  productId: string | null;
  sku: string | null;
  name: string;
  hsnCode: string;
  quantity: number;
  unitPrice: number;
  gstRate: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}

export interface InvoiceCalculationResult {
  items: CalculatedInvoiceItem[];
  subtotal: number;
  discount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalGst: number;
  rawTotal: number;
  roundOff: number;
  grandTotal: number;
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function calculateGstInvoice(
  lineInputs: GstLineInput[],
  discountInput: number,
  taxType: TaxType
): InvoiceCalculationResult {
  const grossLines = lineInputs.map((item) => {
    const qty = Math.max(1, Math.round(item.quantity));
    const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
    const gstRate = Math.max(0, Number(item.gstRate) || 0);
    const lineGross = round2(qty * unitPrice);
    return {
      ...item,
      quantity: qty,
      unitPrice,
      gstRate,
      hsnCode: item.hsnCode?.trim() || "8708",
      lineGross,
    };
  });

  const subtotal = round2(grossLines.reduce((sum, l) => sum + l.lineGross, 0));
  const discount = round2(Math.min(Math.max(0, Number(discountInput) || 0), subtotal));
  const discountRatio = subtotal > 0 ? (subtotal - discount) / subtotal : 1;

  let taxableSum = 0;
  let cgstSum = 0;
  let sgstSum = 0;
  let igstSum = 0;

  const calculatedItems: CalculatedInvoiceItem[] = grossLines.map((line, idx) => {
    // Distribute discount proportionally so GST is computed accurately on post-discount taxable value
    let taxableValue = round2(line.lineGross * discountRatio);

    // Adjust rounding penny on the last line so sum(taxableValue) === subtotal - discount
    if (idx === grossLines.length - 1) {
      const targetTaxable = round2(subtotal - discount);
      taxableValue = round2(Math.max(0, targetTaxable - taxableSum));
    }
    taxableSum = round2(taxableSum + taxableValue);

    let cgst = 0;
    let sgst = 0;
    let igst = 0;

    if (taxType === "INTER_STATE") {
      igst = round2((taxableValue * line.gstRate) / 100);
    } else {
      const halfRate = line.gstRate / 2;
      cgst = round2((taxableValue * halfRate) / 100);
      sgst = round2((taxableValue * halfRate) / 100);
    }

    cgstSum = round2(cgstSum + cgst);
    sgstSum = round2(sgstSum + sgst);
    igstSum = round2(igstSum + igst);

    const total = round2(taxableValue + cgst + sgst + igst);

    return {
      productId: line.productId ?? null,
      sku: line.sku ?? null,
      name: line.name,
      hsnCode: line.hsnCode,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      gstRate: line.gstRate,
      taxableValue,
      cgst,
      sgst,
      igst,
      total,
    };
  });

  const totalGst = round2(cgstSum + sgstSum + igstSum);
  const rawTotal = round2(taxableSum + totalGst);
  const grandTotal = Math.round(rawTotal);
  const roundOff = round2(grandTotal - rawTotal);

  return {
    items: calculatedItems,
    subtotal,
    discount,
    taxableAmount: taxableSum,
    cgstAmount: cgstSum,
    sgstAmount: sgstSum,
    igstAmount: igstSum,
    totalGst,
    rawTotal,
    roundOff,
    grandTotal,
  };
}

