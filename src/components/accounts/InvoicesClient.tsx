"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  History,
  Landmark,
  Lock,
  Minus,
  Plus,
  Printer,
  QrCode,
  ReceiptIndianRupee,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
  UserCheck,
  Wrench,
} from "lucide-react";
import { DataColumn, DataTable } from "@/components/ui/DataTable";
import { Modal } from "@/components/ui/Modal";
import { PaymentStatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { UpiQrCode } from "@/components/accounts/UpiQrCode";
import {
  UpiQrModal,
  type UpiSettingsDTO,
} from "@/components/accounts/UpiQrModal";
import { formatDate, formatINR, formatPaymentMode } from "@/lib/format";
import { calculateGstInvoice, type GstLineInput } from "@/lib/gst";
import { buildUpiUri, DEFAULT_PAYEE_NAME, DEFAULT_UPI_ID } from "@/lib/upi";
import { GST_RATES, type PaymentMode, type TaxType, type UserRole } from "@/types";

interface ProductOption {
  id: string;
  sku: string;
  name: string;
  category: string;
  compatibleModels: string;
  hsnCode: string;
  sellingPrice: number;
  gstRate: number;
  stock: number;
  unit: string;
}

interface ReadyWorkDTO {
  id: string;
  jobNumber: string;
  vehicleNumber: string;
  customerName: string;
  customerPhone: string;
  carMakeModel: string;
  accessoriesSummary: string;
  laborCharge: number;
  laborGstRate: number;
  assignedTechnician: string;
  completedAt: string | null;
  items: Array<{
    id: string;
    productId: string | null;
    itemName: string;
    sku: string | null;
    quantity: number;
    unitPrice: number;
    gstRate: number;
  }>;
}

interface InvoiceDTO {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  workJobId: string | null;
  customerName: string;
  customerPhone: string;
  customerGstin: string | null;
  vehicleNumber: string | null;
  carMakeModel: string | null;
  taxType: TaxType;
  placeOfSupply: string;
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
  workJob: { jobNumber: string } | null;
}

export function InvoicesClient({ userRole }: { userRole: UserRole }) {
  const searchParams = useSearchParams();
  const billWorkIdParam = searchParams.get("billWork");
  const addSkuParam = searchParams.get("addSku");
  const initialQuery = searchParams.get("q") || "";
  const { showToast } = useToast();

  const isAdmin = userRole === "ADMIN";
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  const [viewTab, setViewTab] = useState<"POS" | "HISTORY">(
    initialQuery ? "HISTORY" : "POS"
  );
  const [invoices, setInvoices] = useState<InvoiceDTO[]>([]);
  const [readyWorks, setReadyWorks] = useState<ReadyWorkDTO[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [historySearch, setHistorySearch] = useState(initialQuery);

  // POS Cart & Product Search State
  const [productQuery, setProductQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [lines, setLines] = useState<GstLineInput[]>([]);
  const [linkedWorkId, setLinkedWorkId] = useState<string | null>(null);
  const [linkedJobLabel, setLinkedJobLabel] = useState<string | null>(null);

  // Customer & Payment Terminal State
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerGstin, setCustomerGstin] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [carMakeModel, setCarMakeModel] = useState("");
  const [taxType, setTaxType] = useState<TaxType>("INTRA_STATE");
  const placeOfSupply = "Kerala (32)";
  const [discount, setDiscount] = useState("0");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");
  const [isPartial, setIsPartial] = useState(false);
  const [partialPaid, setPartialPaid] = useState("");
  const [cashTendered, setCashTendered] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lastIssuedInvoice, setLastIssuedInvoice] = useState<InvoiceDTO | null>(null);

  // Collect Balance Modal (History tab)
  const [payTarget, setPayTarget] = useState<InvoiceDTO | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState<"CASH" | "UPI" | "BANK_TRANSFER">("UPI");
  const [payNotes, setPayNotes] = useState("");

  // UPI QR State
  const [upiSettings, setUpiSettings] = useState<UpiSettingsDTO>({
    upiId: DEFAULT_UPI_ID,
    payeeName: DEFAULT_PAYEE_NAME,
  });
  const [demoMode, setDemoMode] = useState(false);
  const [upiModal, setUpiModal] = useState<
    | { kind: "POS"; amount: number; reference: string; customerName: string }
    | { kind: "INVOICE"; invoice: InvoiceDTO; amount: number; notes?: string }
    | null
  >(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, prodRes, setRes] = await Promise.all([
        fetch("/api/accounts/invoices", { cache: "no-store" }),
        fetch("/api/accounts/products", { cache: "no-store" }),
        fetch("/api/accounts/settings", { cache: "no-store" }),
      ]);
      if (invRes.ok) {
        const iJson = await invRes.json();
        setInvoices(iJson.invoices || []);
        setReadyWorks(iJson.readyWorks || []);
      }
      if (prodRes.ok) {
        const pJson = await prodRes.json();
        setProducts(pJson.products || []);
      }
      if (setRes.ok) {
        const sJson = await setRes.json();
        if (sJson.settings?.upiId) {
          setUpiSettings({
            upiId: sJson.settings.upiId,
            payeeName: sJson.settings.payeeName || DEFAULT_PAYEE_NAME,
          });
        }
        if (typeof sJson.demoMode === "boolean") setDemoMode(sJson.demoMode);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (
        searchWrapRef.current &&
        !searchWrapRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  const addProductToCart = useCallback(
    (prod: ProductOption) => {
      if (prod.sellingPrice <= 0 && !isAdmin) {
        showToast(
          `"${prod.name}" is awaiting Admin price before billing.`,
          "error"
        );
        return;
      }
      if (prod.stock <= 0) {
        showToast(`${prod.name} is currently out of stock`, "error");
        return;
      }
      setLines((prev) => {
        const idx = prev.findIndex((l) => l.productId === prod.id);
        if (idx >= 0) {
          const nextQty = prev[idx].quantity + 1;
          if (nextQty > prod.stock) {
            showToast(`Only ${prod.stock} ${prod.unit} in stock`, "error");
            return prev;
          }
          return prev.map((l, i) => (i === idx ? { ...l, quantity: nextQty } : l));
        }
        return [
          ...prev,
          {
            productId: prod.id,
            sku: prod.sku,
            name: prod.name,
            hsnCode: prod.hsnCode,
            quantity: 1,
            unitPrice: prod.sellingPrice,
            gstRate: prod.gstRate,
          },
        ];
      });
      setProductQuery("");
      setDropdownOpen(false);
      searchInputRef.current?.focus();
    },
    [showToast, isAdmin]
  );

  const loadCompletedWorkToCart = useCallback((work: ReadyWorkDTO) => {
    const mapped: GstLineInput[] = work.items.map((item) => ({
      productId: item.productId,
      sku: item.sku,
      name: item.itemName,
      hsnCode: "8708",
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      gstRate: item.gstRate,
    }));

    if (work.laborCharge > 0) {
      mapped.push({
        productId: null,
        sku: null,
        name: "Fitment & Installation Labor Charges",
        hsnCode: "9987",
        quantity: 1,
        unitPrice: work.laborCharge,
        gstRate: work.laborGstRate || 18,
      });
    }

    setLinkedWorkId(work.id);
    setLinkedJobLabel(work.jobNumber);
    setCustomerName(work.customerName);
    setCustomerPhone(work.customerPhone);
    setVehicleNumber(work.vehicleNumber);
    setCarMakeModel(work.carMakeModel);
    setNotes(`Work Job ${work.jobNumber} · Tech: ${work.assignedTechnician}`);
    setLines(mapped);
    setViewTab("POS");
  }, []);

  // Handle ?billWork= or ?addSku= deep links
  useEffect(() => {
    if (billWorkIdParam && readyWorks.length > 0) {
      const target = readyWorks.find((w) => w.id === billWorkIdParam);
      if (target) loadCompletedWorkToCart(target);
    }
  }, [billWorkIdParam, readyWorks, loadCompletedWorkToCart]);

  useEffect(() => {
    if (addSkuParam && products.length > 0) {
      const target = products.find(
        (p) => p.sku.toLowerCase() === addSkuParam.toLowerCase()
      );
      if (target) {
        addProductToCart(target);
      }
    }
  }, [addSkuParam, products, addProductToCart]);

  const matchedProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 8);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.compatibleModels.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [products, productQuery]);

  const liveCalc = useMemo(
    () =>
      calculateGstInvoice(
        lines,
        isAdmin ? Number(discount) || 0 : 0,
        taxType
      ),
    [lines, discount, taxType, isAdmin]
  );

  const changeDue = useMemo(() => {
    if (paymentMode !== "CASH" || isPartial) return 0;
    const tendered = Number(cashTendered) || 0;
    return tendered > liveCalc.grandTotal ? tendered - liveCalc.grandTotal : 0;
  }, [paymentMode, isPartial, cashTendered, liveCalc.grandTotal]);

  function resetPos() {
    setLines([]);
    setLinkedWorkId(null);
    setLinkedJobLabel(null);
    setCustomerName("");
    setCustomerPhone("");
    setCustomerGstin("");
    setVehicleNumber("");
    setCarMakeModel("");
    setDiscount("0");
    setIsPartial(false);
    setPartialPaid("");
    setCashTendered("");
    setNotes("");
  }

  function addCustomAdminLine() {
    if (!isAdmin) return;
    setLines((prev) => [
      ...prev,
      {
        productId: null,
        sku: null,
        name: "Custom Accessory / Fitment Service",
        hsnCode: "9987",
        quantity: 1,
        unitPrice: 500,
        gstRate: 18,
      },
    ]);
  }

  async function submitPosSale(upiInfo?: { utr?: string; simulated?: boolean }) {
    const effectiveName = customerName.trim() || "Walk-in Customer";
    const effectivePhone = customerPhone.trim() || "Walk-in";
    const paidAmt =
      paymentMode === "CREDIT"
        ? 0
        : isPartial
          ? Math.min(Number(partialPaid) || 0, liveCalc.grandTotal)
          : liveCalc.grandTotal;

    const noteParts = [notes.trim()];
    if (upiInfo?.utr) {
      noteParts.push(
        upiInfo.simulated ? `UPI Demo Ref: ${upiInfo.utr}` : `UPI UTR: ${upiInfo.utr}`
      );
    }
    const mergedNotes = noteParts.filter(Boolean).join(" · ") || null;

    setSubmitting(true);
    try {
      const res = await fetch("/api/accounts/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workJobId: linkedWorkId,
          customerName: effectiveName,
          customerPhone: effectivePhone,
          customerGstin: customerGstin || null,
          vehicleNumber: vehicleNumber || null,
          carMakeModel: carMakeModel || null,
          taxType,
          placeOfSupply,
          discount: isAdmin ? Number(discount) || 0 : 0,
          paidAmount: paidAmt,
          paymentMode,
          notes: mergedNotes,
          items: lines,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Checkout failed", "error");
        throw new Error(data.error || "Checkout failed");
      }

      setLastIssuedInvoice(data.invoice);
      showToast(
        `Bill ${data.invoice.invoiceNumber} completed (${formatINR(data.invoice.grandTotal, false)})`,
        "success"
      );
      resetPos();
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (lines.length === 0) {
      showToast("Add at least one product to the bill", "error");
      return;
    }

    const effectiveName = customerName.trim() || "Walk-in Customer";
    const effectivePhone = customerPhone.trim() || "Walk-in";
    const paidAmt =
      paymentMode === "CREDIT"
        ? 0
        : isPartial
          ? Math.min(Number(partialPaid) || 0, liveCalc.grandTotal)
          : liveCalc.grandTotal;

    if (paidAmt < liveCalc.grandTotal && (effectiveName === "Walk-in Customer" || effectivePhone === "Walk-in")) {
      showToast("Enter Customer Name & Phone for Credit / Partial Udhaar", "error");
      return;
    }

    if (paymentMode === "UPI" && paidAmt > 0) {
      setUpiModal({
        kind: "POS",
        amount: paidAmt,
        reference: linkedJobLabel ? `POS-${linkedJobLabel}` : `POS-${Date.now().toString().slice(-5)}`,
        customerName: effectiveName,
      });
      return;
    }

    try {
      await submitPosSale();
    } catch {
      // Toast already displayed
    }
  }

  async function submitBalancePayment(
    invoice: InvoiceDTO,
    amount: number,
    mode: "CASH" | "UPI" | "BANK_TRANSFER",
    noteText: string
  ) {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/accounts/invoices/${invoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          paymentMode: mode,
          notes: noteText,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Payment failed", "error");
        throw new Error(data.error || "Payment failed");
      }
      showToast(`Collected payment for ${invoice.invoiceNumber}`, "success");
      setPayTarget(null);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCollectBalance(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    try {
      await submitBalancePayment(payTarget, Number(payAmount), payMode, payNotes);
    } catch {
      // Toast already displayed
    }
  }

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (statusFilter !== "ALL" && inv.paymentStatus !== statusFilter) return false;
      return true;
    });
  }, [invoices, statusFilter]);

  const columns: DataColumn<InvoiceDTO>[] = [
    {
      key: "invoiceNumber",
      header: "Bill #",
      sortable: true,
      sortValue: (i) => i.invoiceNumber,
      render: (i) => (
        <div>
          <span className="font-mono text-xs font-semibold text-slate-900">
            {i.invoiceNumber}
          </span>
          <p className="text-[11px] text-slate-500">{formatDate(i.invoiceDate)}</p>
        </div>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      sortable: true,
      sortValue: (i) => i.customerName,
      render: (i) => (
        <div>
          <p className="text-xs font-medium text-slate-800">{i.customerName}</p>
          <p className="font-mono text-[11px] text-slate-500">
            {i.vehicleNumber || i.customerPhone}
          </p>
        </div>
      ),
    },
    {
      key: "grandTotal",
      header: "Total",
      align: "right",
      sortable: true,
      sortValue: (i) => i.grandTotal,
      render: (i) => (
        <div className="text-right font-mono tabular-nums">
          <div className="text-xs font-semibold text-slate-900">
            {formatINR(i.grandTotal, false)}
          </div>
          {i.balanceDue > 0 && (
            <div className="text-[10px] text-amber-700">
              Due {formatINR(i.balanceDue, false)}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "payment",
      header: "Status",
      align: "center",
      render: (i) => (
        <div className="inline-flex flex-col items-center gap-0.5">
          <PaymentStatusBadge status={i.paymentStatus} />
          <span className="text-[10px] text-slate-500">
            {formatPaymentMode(i.paymentMode)}
          </span>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (i) => (
        <div className="inline-flex items-center gap-1.5">
          {i.balanceDue > 0 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setUpiModal({
                    kind: "INVOICE",
                    invoice: i,
                    amount: i.balanceDue,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
              >
                <QrCode className="h-3 w-3" /> UPI QR
              </button>
              <button
                type="button"
                onClick={() => {
                  setPayTarget(i);
                  setPayAmount(String(i.balanceDue));
                  setPayMode("UPI");
                  setPayNotes("");
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100"
              >
                <CreditCard className="h-3 w-3" /> Collect
              </button>
            </>
          )}
          <Link
            href={`/accounts/invoices/${i.id}/print`}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-slate-300 hover:text-slate-900"
          >
            <Printer className="h-3 w-3" /> Print
          </Link>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header + Minimal Mode Switch */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            POS Billing &amp; Invoices
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Enter product name to auto-fill Admin price, take payment, and print GST bill
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setViewTab("POS")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              viewTab === "POS"
                ? "bg-emerald-600 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            POS Counter
          </button>
          <button
            type="button"
            onClick={() => setViewTab("HISTORY")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              viewTab === "HISTORY"
                ? "bg-emerald-600 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Bills ({invoices.length})
          </button>
        </div>
      </div>

      {/* Last Issued Bill Banner (with instant Print button) */}
      {lastIssuedInvoice && viewTab === "POS" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span className="text-xs font-medium text-emerald-900">
              Bill <strong className="font-mono">{lastIssuedInvoice.invoiceNumber}</strong>{" "}
              completed for {lastIssuedInvoice.customerName} —{" "}
              <strong className="font-mono">
                {formatINR(lastIssuedInvoice.grandTotal, false)}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/accounts/invoices/${lastIssuedInvoice.id}/print`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Receipt
            </Link>
            <button
              type="button"
              onClick={() => setLastIssuedInvoice(null)}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {viewTab === "POS" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* LEFT: Supermarket Product Search + Active Cart */}
          <div className="space-y-4 lg:col-span-7">
            {/* Completed Fitment Jobs Quick-Load Strip */}
            {readyWorks.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <Wrench className="h-3.5 w-3.5" />
                    Completed Works Ready to Bill ({readyWorks.length})
                  </span>
                  <span className="text-[11px] text-slate-400">Click to load into POS</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {readyWorks.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => loadCompletedWorkToCart(w)}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                        linkedWorkId === w.id
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:text-slate-900"
                      }`}
                    >
                      <span className="font-mono font-semibold">{w.vehicleNumber}</span>
                      <span className="text-slate-400">·</span>
                      <span>{w.customerName}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Instant Product Name Search Box */}
            <div className="relative rounded-xl border border-slate-200 bg-white p-4">
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700">
                  Enter Product Name or SKU
                </label>
                {!isAdmin && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                    <Lock className="h-3 w-3" /> Price auto-filled from Admin catalog
                  </span>
                )}
              </div>

              <div ref={searchWrapRef} className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600" />
                <input
                  ref={searchInputRef}
                  type="text"
                  autoFocus
                  value={productQuery}
                  onFocus={() => setDropdownOpen(true)}
                  onChange={(e) => {
                    setProductQuery(e.target.value);
                    setDropdownOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && matchedProducts.length > 0) {
                      e.preventDefault();
                      addProductToCart(matchedProducts[0]);
                    } else if (e.key === "Escape") {
                      setDropdownOpen(false);
                    }
                  }}
                  placeholder="Type product name (e.g. Sony, Osram, 7D Mat, Dashcam) and press Enter..."
                  className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />

                {dropdownOpen && (
                  <div className="absolute left-0 right-0 top-12 z-30 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                    {matchedProducts.length === 0 ? (
                      <div className="px-4 py-4 text-center text-xs text-slate-400">
                        No matching product found.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {matchedProducts.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => addProductToCart(p)}
                            className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-slate-50"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-slate-900">
                                {p.name}
                              </p>
                              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                <span className="font-mono text-slate-400">{p.sku}</span> ·{" "}
                                {p.compatibleModels}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              {p.sellingPrice <= 0 ? (
                                <p className="font-mono text-[11px] font-semibold text-amber-600">
                                  Pending Admin Price
                                </p>
                              ) : (
                                <p className="font-mono text-xs font-semibold text-emerald-700">
                                  {formatINR(p.sellingPrice, false)}{" "}
                                  <span className="text-[10px] text-slate-400">
                                    +{p.gstRate}%
                                  </span>
                                </p>
                              )}
                              <p
                                className={`font-mono text-[10px] ${
                                  p.stock <= 0 ? "text-rose-600" : "text-slate-500"
                                }`}
                              >
                                Stock: {p.stock} {p.unit}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Active POS Bill Cart */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-900">
                    Current Bill Items ({lines.length})
                  </span>
                  {linkedJobLabel && (
                    <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] text-emerald-700">
                      {linkedJobLabel}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={addCustomAdminLine}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      + Custom Item
                    </button>
                  )}
                  {lines.length > 0 && (
                    <button
                      type="button"
                      onClick={resetPos}
                      className="text-[11px] text-slate-500 hover:text-rose-600"
                    >
                      Clear Cart
                    </button>
                  )}
                </div>
              </div>

              {lines.length === 0 ? (
                <div className="py-14 text-center">
                  <ShoppingCart className="mx-auto h-7 w-7 text-slate-300" />
                  <p className="mt-2 text-xs text-slate-500">
                    Bill is empty. Type a product name above to add items.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium uppercase text-slate-500">
                        <th className="px-4 py-2.5">Item</th>
                        <th className="px-3 py-2.5 text-center">Qty</th>
                        <th className="px-3 py-2.5 text-right">Price</th>
                        <th className="px-3 py-2.5 text-center">GST</th>
                        <th className="px-4 py-2.5 text-right">Amount</th>
                        <th className="px-2 py-2.5" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {lines.map((line, idx) => {
                        const lineAmt =
                          line.quantity * line.unitPrice * (1 + line.gstRate / 100);
                        return (
                          <tr key={`${line.productId ?? "custom"}-${idx}`}>
                            <td className="px-4 py-3">
                              {isAdmin && !line.productId ? (
                                <input
                                  type="text"
                                  value={line.name}
                                  onChange={(e) =>
                                    setLines((prev) =>
                                      prev.map((l, i) =>
                                        i === idx ? { ...l, name: e.target.value } : l
                                      )
                                    )
                                  }
                                  className="h-7 w-full rounded border border-slate-200 bg-slate-50 px-2 text-xs text-slate-900"
                                />
                              ) : (
                                <div>
                                  <p className="font-medium text-slate-900">{line.name}</p>
                                  {line.sku && (
                                    <p className="font-mono text-[10px] text-slate-500">
                                      {line.sku}
                                    </p>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-3">
                              <div className="mx-auto flex w-fit items-center rounded-md border border-slate-200 bg-slate-50">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLines((prev) =>
                                      prev.map((l, i) =>
                                        i === idx
                                          ? { ...l, quantity: Math.max(1, l.quantity - 1) }
                                          : l
                                      )
                                    )
                                  }
                                  className="px-2 py-1 text-slate-500 hover:text-slate-900"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="w-7 text-center font-mono text-xs text-slate-900">
                                  {line.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLines((prev) =>
                                      prev.map((l, i) =>
                                        i === idx ? { ...l, quantity: l.quantity + 1 } : l
                                      )
                                    )
                                  }
                                  className="px-2 py-1 text-slate-500 hover:text-slate-900"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            </td>
                            <td className="px-3 py-3 text-right font-mono tabular-nums">
                              {isAdmin ? (
                                <input
                                  type="number"
                                  min={0}
                                  value={line.unitPrice}
                                  onChange={(e) =>
                                    setLines((prev) =>
                                      prev.map((l, i) =>
                                        i === idx
                                          ? {
                                              ...l,
                                              unitPrice: Math.max(
                                                0,
                                                Number(e.target.value) || 0
                                              ),
                                            }
                                          : l
                                      )
                                    )
                                  }
                                  className="h-7 w-20 rounded border border-slate-200 bg-slate-50 px-2 text-right text-xs text-slate-900"
                                />
                              ) : (
                                <span className="text-slate-700">
                                  {formatINR(line.unitPrice, false)}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3 text-center font-mono text-slate-500">
                              {isAdmin ? (
                                <select
                                  value={line.gstRate}
                                  onChange={(e) =>
                                    setLines((prev) =>
                                      prev.map((l, i) =>
                                        i === idx
                                          ? { ...l, gstRate: Number(e.target.value) }
                                          : l
                                      )
                                    )
                                  }
                                  className="h-7 rounded border border-slate-200 bg-slate-50 px-1 text-xs text-slate-900"
                                >
                                  {GST_RATES.map((r) => (
                                    <option key={r} value={r}>
                                      {r}%
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                `${line.gstRate}%`
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                              {formatINR(Math.round(lineAmt), false)}
                            </td>
                            <td className="px-2 py-3 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setLines((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label="Remove item"
                                className="rounded p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Supermarket Payment & Checkout Terminal */}
          <form
            onSubmit={handleCheckout}
            className="flex flex-col justify-between space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5"
          >
            <div className="space-y-4">
              {/* Customer Details (Optional for Walk-in Cash/UPI, Required for Credit) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                    Customer Details
                  </span>
                  <select
                    value={taxType}
                    onChange={(e) => setTaxType(e.target.value as TaxType)}
                    className="h-7 rounded border border-slate-200 bg-slate-50 px-2 text-[11px] text-slate-700"
                  >
                    <option value="INTRA_STATE">CGST + SGST</option>
                    <option value="INTER_STATE">IGST</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Customer Name (or Walk-in)"
                    className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Phone Number"
                    className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                  <input
                    type="text"
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                    placeholder="Vehicle No (Optional)"
                    className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                  <input
                    type="text"
                    value={customerGstin}
                    onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                    placeholder="GSTIN (Optional B2B)"
                    className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs uppercase text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Receipt Totals */}
              <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">
                    {formatINR(liveCalc.subtotal)}
                  </span>
                </div>
                {isAdmin && (
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Discount (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={discount}
                      onChange={(e) => setDiscount(e.target.value)}
                      className="h-6 w-20 rounded border border-slate-200 bg-white px-2 text-right font-mono text-xs text-emerald-700"
                    />
                  </div>
                )}
                {taxType === "INTER_STATE" ? (
                  <div className="flex justify-between text-slate-600">
                    <span>IGST</span>
                    <span className="font-mono tabular-nums">
                      {formatINR(liveCalc.igstAmount)}
                    </span>
                  </div>
                ) : (
                  <div className="flex justify-between text-slate-600">
                    <span>CGST + SGST</span>
                    <span className="font-mono tabular-nums">
                      {formatINR(liveCalc.cgstAmount + liveCalc.sgstAmount)}
                    </span>
                  </div>
                )}
                <div className="flex items-baseline justify-between border-t border-slate-200 pt-2.5">
                  <span className="text-sm font-semibold text-slate-900">Grand Total</span>
                  <span className="font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                    {formatINR(liveCalc.grandTotal, false)}
                  </span>
                </div>
              </div>

              {/* Payment Mode Buttons */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">Payment Mode</span>
                  {paymentMode !== "CREDIT" && (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600">
                      <input
                        type="checkbox"
                        checked={isPartial}
                        onChange={(e) => {
                          setIsPartial(e.target.checked);
                          if (e.target.checked) setPartialPaid("");
                        }}
                        className="rounded border-slate-300"
                      />
                      Partial Payment (Udhaar)
                    </label>
                  )}
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {[
                    { mode: "CASH" as const, label: "Cash", icon: Banknote },
                    { mode: "UPI" as const, label: "UPI", icon: Smartphone },
                    { mode: "BANK_TRANSFER" as const, label: "Bank", icon: Landmark },
                    { mode: "CREDIT" as const, label: "Credit", icon: CreditCard },
                  ].map((m) => {
                    const Icon = m.icon;
                    const active = paymentMode === m.mode;
                    return (
                      <button
                        key={m.mode}
                        type="button"
                        onClick={() => {
                          setPaymentMode(m.mode);
                          if (m.mode === "CREDIT") setIsPartial(false);
                        }}
                        className={`flex flex-col items-center justify-center gap-1 rounded-lg border py-2.5 text-xs font-medium transition-colors ${
                          active
                            ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                            : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Cash Tendered / Change Calculator */}
                {paymentMode === "CASH" && !isPartial && liveCalc.grandTotal > 0 && (
                  <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-600">
                        Cash Received (₹)
                      </span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => setCashTendered(String(liveCalc.grandTotal))}
                          className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] text-slate-700 hover:border-slate-300"
                        >
                          Exact
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCashTendered(
                              String(Math.ceil(liveCalc.grandTotal / 500) * 500)
                            )
                          }
                          className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] text-slate-700 hover:border-slate-300"
                        >
                          Next ₹500
                        </button>
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0}
                      value={cashTendered}
                      onChange={(e) => setCashTendered(e.target.value)}
                      placeholder={String(liveCalc.grandTotal)}
                      className="h-9 w-full rounded border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900"
                    />
                    {changeDue > 0 && (
                      <div className="flex justify-between text-xs font-semibold text-emerald-700">
                        <span>Change to Return</span>
                        <span className="font-mono">{formatINR(changeDue, false)}</span>
                      </div>
                    )}
                  </div>
                )}

                {isPartial && paymentMode !== "CREDIT" && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <label className="mb-1 block text-[11px] font-medium text-amber-800">
                      Amount Paid Now (₹) — Remaining goes to Udhaar
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={liveCalc.grandTotal}
                      required
                      value={partialPaid}
                      onChange={(e) => setPartialPaid(e.target.value)}
                      className="h-9 w-full rounded border border-amber-200 bg-white px-3 font-mono text-sm text-slate-900"
                    />
                  </div>
                )}

                {/* Live UPI QR Preview */}
                {paymentMode === "UPI" && liveCalc.grandTotal > 0 && (
                  <div className="flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50/70 p-3">
                    <UpiQrCode
                      uri={buildUpiUri({
                        upiId: upiSettings.upiId,
                        payeeName: upiSettings.payeeName,
                        amount: isPartial
                          ? Math.min(Number(partialPaid) || 0, liveCalc.grandTotal)
                          : liveCalc.grandTotal,
                        transactionRef: linkedJobLabel ? `POS-${linkedJobLabel}` : "CARZONE-POS",
                      })}
                      size={76}
                      className="shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-semibold text-blue-900">
                        Instant UPI QR Ready
                      </p>
                      <p className="truncate font-mono text-[11px] text-blue-700">
                        {upiSettings.upiId}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          const upiAmt = isPartial
                            ? Math.min(Number(partialPaid) || 0, liveCalc.grandTotal)
                            : liveCalc.grandTotal;
                          if (upiAmt <= 0) {
                            showToast("Enter the UPI amount paid now", "error");
                            return;
                          }
                          setUpiModal({
                            kind: "POS",
                            amount: upiAmt,
                            reference: linkedJobLabel
                              ? `POS-${linkedJobLabel}`
                              : `POS-${Date.now().toString().slice(-5)}`,
                            customerName: customerName.trim() || "Walk-in Customer",
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-blue-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-50"
                      >
                        <QrCode className="h-3 w-3" />
                        Expand QR to Pay
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || lines.length === 0}
              className={`flex h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                paymentMode === "UPI"
                  ? "bg-blue-600 hover:bg-blue-700"
                  : "bg-emerald-600 hover:bg-emerald-700"
              }`}
            >
              {paymentMode === "UPI" ? (
                <QrCode className="h-4 w-4" />
              ) : (
                <ReceiptIndianRupee className="h-4 w-4" />
              )}
              {submitting
                ? "Completing Sale..."
                : paymentMode === "UPI"
                  ? `Show UPI QR & Complete · ${formatINR(
                      isPartial
                        ? Math.min(Number(partialPaid) || 0, liveCalc.grandTotal)
                        : liveCalc.grandTotal,
                      false
                    )}`
                  : `Complete Bill · ${formatINR(liveCalc.grandTotal, false)}`}
            </button>
          </form>
        </div>
      ) : (
        /* Invoice History Table */
        <div>
          {loading && invoices.length === 0 ? (
            <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ) : (
            <DataTable
              data={filteredInvoices}
              columns={columns}
              keyExtractor={(i) => i.id}
              searchValue={historySearch}
              onSearchChange={setHistorySearch}
              searchPlaceholder="Search bill #, customer, vehicle..."
              searchFilter={(i, q) =>
                `${i.invoiceNumber} ${i.customerName} ${i.customerPhone} ${i.vehicleNumber ?? ""}`
                  .toLowerCase()
                  .includes(q)
              }
              toolbarRight={
                <div className="flex items-center gap-1.5">
                  {["ALL", "PAID", "PARTIAL", "UNPAID"].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        statusFilter === st
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                          : "border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {st === "ALL" ? "All" : st[0] + st.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
              }
            />
          )}
        </div>
      )}

      {/* Collect Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Collect Balance — ${payTarget?.invoiceNumber ?? ""}`}
        subtitle={
          payTarget
            ? `${payTarget.customerName} · Due: ${formatINR(payTarget.balanceDue)}`
            : ""
        }
        maxWidth="md"
      >
        <form onSubmit={handleCollectBalance} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Amount Received (₹) *
            </label>
            <input
              type="number"
              required
              min={1}
              max={payTarget?.balanceDue}
              step="0.01"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Payment Mode *
            </label>
            <select
              value={payMode}
              onChange={(e) =>
                setPayMode(e.target.value as "CASH" | "UPI" | "BANK_TRANSFER")
              }
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            >
              <option value="UPI">UPI</option>
              <option value="CASH">Cash</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Notes
            </label>
            <input
              type="text"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            />
          </div>
          <div className="flex flex-wrap justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setPayTarget(null)}
              className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            {payMode === "UPI" && payTarget && (
              <button
                type="button"
                disabled={submitting || Number(payAmount) <= 0}
                onClick={() =>
                  setUpiModal({
                    kind: "INVOICE",
                    invoice: payTarget,
                    amount: Number(payAmount) || payTarget.balanceDue,
                    notes: payNotes,
                  })
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <QrCode className="h-3.5 w-3.5" />
                Show UPI QR
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="h-9 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Save Payment
            </button>
          </div>
        </form>
      </Modal>

      <UpiQrModal
        open={Boolean(upiModal)}
        onClose={() => setUpiModal(null)}
        amount={upiModal?.amount ?? 0}
        reference={
          upiModal?.kind === "INVOICE"
            ? upiModal.invoice.invoiceNumber
            : upiModal?.reference ?? "CARZONE-POS"
        }
        customerName={
          upiModal?.kind === "INVOICE"
            ? upiModal.invoice.customerName
            : upiModal?.customerName
        }
        note={
          upiModal?.kind === "INVOICE"
            ? `Payment for ${upiModal.invoice.invoiceNumber}`
            : "CarZone POS Bill"
        }
        settings={upiSettings}
        demoMode={demoMode}
        onSettingsUpdated={(next) => setUpiSettings(next)}
        confirmLabel={
          upiModal?.kind === "POS"
            ? "Mark Paid & Issue Bill"
            : "Mark Paid & Update Bill"
        }
        onConfirmPaid={async ({ utr, simulated }) => {
          if (!upiModal) return;
          if (upiModal.kind === "POS") {
            await submitPosSale({ utr, simulated });
            return;
          }
          const refText = utr
            ? simulated
              ? `UPI Demo Ref: ${utr}`
              : `UPI UTR: ${utr}`
            : "UPI QR confirmed";
          const noteText = [upiModal.notes?.trim(), refText]
            .filter(Boolean)
            .join(" · ");
          await submitBalancePayment(
            upiModal.invoice,
            upiModal.amount,
            "UPI",
            noteText
          );
        }}
      />
    </div>
  );
}
