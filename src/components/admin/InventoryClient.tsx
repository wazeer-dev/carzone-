"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Package,
  PackageCheck,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { DataColumn, DataTable } from "@/components/ui/DataTable";
import { KpiCard } from "@/components/ui/KpiCard";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatINR } from "@/lib/format";
import { GST_RATES, PRODUCT_CATEGORIES } from "@/types";

interface ProductDTO {
  id: string;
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

interface InventorySummary {
  totalSkus: number;
  totalUnits: number;
  lowStockCount: number;
  costValuation: number;
  retailValuation: number;
}

interface BulkPreviewResponse {
  rows: Array<{
    rowNumber: number;
    sku: string;
    name: string;
    category: string;
    compatibleModels: string;
    purchasePrice: number;
    sellingPrice: number;
    gstRate: number;
    stock: number;
    operation: "CREATE" | "UPDATE";
  }>;
  errors: Array<{
    rowNumber: number;
    sku?: string;
    name?: string;
    error: string;
  }>;
  summary: {
    totalParsed: number;
    validCount: number;
    errorCount: number;
    createCount: number;
    updateCount: number;
  };
}

export function InventoryClient() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const { showToast } = useToast();

  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [summary, setSummary] = useState<InventorySummary>({
    totalSkus: 0,
    totalUnits: 0,
    lowStockCount: 0,
    costValuation: 0,
    retailValuation: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialQuery);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [onlyPendingPrice, setOnlyPendingPrice] = useState(false);

  // Add/Edit Product Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductDTO | null>(null);
  const [saving, setSaving] = useState(false);

  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>(PRODUCT_CATEGORIES[0]);
  const [compatibleModels, setCompatibleModels] = useState("");
  const [hsnCode, setHsnCode] = useState("8708");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [gstRate, setGstRate] = useState<number>(18);
  const [stock, setStock] = useState("10");
  const [lowStockThreshold, setLowStockThreshold] = useState("4");
  const [unit, setUnit] = useState("PCS");
  const [supplierName, setSupplierName] = useState("");

  // Bulk Excel Upload Modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [bulkPreview, setBulkPreview] = useState<BulkPreviewResponse | null>(null);
  const [bulkLoading, setBulkLoading] = useState(false);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/inventory", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setProducts(data.products || []);
        if (data.summary) setSummary(data.summary);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (categoryFilter !== "ALL" && p.category !== categoryFilter) return false;
      if (onlyLowStock && p.stock > p.lowStockThreshold) return false;
      if (onlyPendingPrice && p.sellingPrice > 0) return false;
      return true;
    });
  }, [products, categoryFilter, onlyLowStock, onlyPendingPrice]);

  const pendingPriceCount = useMemo(
    () => products.filter((p) => p.sellingPrice <= 0).length,
    [products]
  );

  function openAddModal() {
    setEditing(null);
    setSku("");
    setName("");
    setCategory(PRODUCT_CATEGORIES[0]);
    setCompatibleModels("");
    setHsnCode("8708");
    setPurchasePrice("");
    setSellingPrice("");
    setGstRate(18);
    setStock("10");
    setLowStockThreshold("4");
    setUnit("PCS");
    setSupplierName("");
    setModalOpen(true);
  }

  function openEditModal(p: ProductDTO) {
    setEditing(p);
    setSku(p.sku);
    setName(p.name);
    setCategory(p.category);
    setCompatibleModels(p.compatibleModels);
    setHsnCode(p.hsnCode);
    setPurchasePrice(String(p.purchasePrice));
    setSellingPrice(String(p.sellingPrice));
    setGstRate(p.gstRate);
    setStock(String(p.stock));
    setLowStockThreshold(String(p.lowStockThreshold));
    setUnit(p.unit);
    setSupplierName(p.supplierName || "");
    setModalOpen(true);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        sku: sku.trim().toUpperCase(),
        name: name.trim(),
        category,
        compatibleModels: compatibleModels.trim(),
        hsnCode: hsnCode.trim() || "8708",
        purchasePrice: Number(purchasePrice),
        sellingPrice: Number(sellingPrice),
        gstRate: Number(gstRate),
        stock: Math.round(Number(stock)),
        lowStockThreshold: Math.round(Number(lowStockThreshold)),
        unit: unit.trim().toUpperCase() || "PCS",
        supplierName: supplierName.trim() || null,
      };

      const url = editing
        ? `/api/admin/inventory/${editing.id}`
        : "/api/admin/inventory";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to save SKU", "error");
        return;
      }

      showToast(
        editing ? `Updated SKU ${data.product.sku}` : `Added SKU ${data.product.sku}`,
        "success"
      );
      setModalOpen(false);
      await loadInventory();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteProduct(p: ProductDTO) {
    if (!window.confirm(`Remove ${p.sku} (${p.name}) from active catalog?`)) return;
    const res = await fetch(`/api/admin/inventory/${p.id}`, { method: "DELETE" });
    if (!res.ok) {
      const d = await res.json();
      showToast(d.error || "Could not remove item", "error");
      return;
    }
    showToast(`Removed ${p.sku}`, "info");
    await loadInventory();
  }

  async function handleBulkPreview(file: File) {
    setBulkFile(file);
    setBulkLoading(true);
    setBulkPreview(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("mode", "preview");
      const res = await fetch("/api/admin/inventory/bulk", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not parse Excel/CSV file", "error");
        return;
      }
      setBulkPreview(data);
    } finally {
      setBulkLoading(false);
    }
  }

  async function handleBulkCommit() {
    if (!bulkFile) return;
    setBulkLoading(true);
    try {
      const fd = new FormData();
      fd.append("file", bulkFile);
      fd.append("mode", "commit");
      const res = await fetch("/api/admin/inventory/bulk", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Bulk import failed", "error");
        return;
      }
      showToast(
        `Imported ${data.createdCount} new & updated ${data.updatedCount} existing SKUs`,
        "success"
      );
      setBulkOpen(false);
      setBulkFile(null);
      setBulkPreview(null);
      await loadInventory();
    } finally {
      setBulkLoading(false);
    }
  }

  const columns: DataColumn<ProductDTO>[] = [
    {
      key: "sku",
      header: "SKU & Product",
      sortable: true,
      sortValue: (p) => p.sku,
      render: (p) => (
        <div className="min-w-[200px]">
          <div className="flex items-center gap-2">
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-blue-300">
              {p.sku}
            </span>
            <span className="font-mono text-[10px] text-slate-500">HSN {p.hsnCode}</span>
          </div>
          <p className="mt-1 text-xs font-semibold text-white">{p.name}</p>
          <p className="text-[11px] text-slate-400">{p.category}</p>
        </div>
      ),
    },
    {
      key: "models",
      header: "Compatible Models",
      sortable: true,
      sortValue: (p) => p.compatibleModels,
      render: (p) => (
        <span className="line-clamp-2 max-w-[220px] text-xs text-slate-300">
          {p.compatibleModels}
        </span>
      ),
    },
    {
      key: "purchase",
      header: "Purchase",
      align: "right",
      sortable: true,
      sortValue: (p) => p.purchasePrice,
      render: (p) => (
        <span className="font-mono text-xs text-slate-300 tabular-nums">
          {formatINR(p.purchasePrice, false)}
        </span>
      ),
    },
    {
      key: "selling",
      header: "Selling (Excl. GST)",
      align: "right",
      sortable: true,
      sortValue: (p) => p.sellingPrice,
      render: (p) =>
        p.sellingPrice <= 0 ? (
          <button
            type="button"
            onClick={() => openEditModal(p)}
            className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/25"
          >
            Set Price
          </button>
        ) : (
          <div className="text-right">
            <div className="font-mono text-xs font-semibold text-white tabular-nums">
              {formatINR(p.sellingPrice, false)}
            </div>
            <div className="font-mono text-[10px] text-slate-400">
              GST {p.gstRate}%
            </div>
          </div>
        ),
    },
    {
      key: "stock",
      header: "Stock Level",
      align: "center",
      sortable: true,
      sortValue: (p) => p.stock,
      render: (p) => {
        const isOut = p.stock <= 0;
        const isLow = p.stock <= p.lowStockThreshold;
        return (
          <div className="inline-flex flex-col items-center gap-1">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-xs font-bold ${
                isOut
                  ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                  : isLow
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                    : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              }`}
            >
              {isLow && <AlertTriangle className="h-3 w-3" />}
              {p.stock} {p.unit}
            </span>
            <span className="text-[10px] text-slate-500">
              Min: {p.lowStockThreshold}
            </span>
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (p) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openEditModal(p)}
            aria-label={`Edit ${p.sku}`}
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-blue-500/50 hover:text-white"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleDeleteProduct(p)}
            aria-label={`Delete ${p.sku}`}
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Inventory &amp; Car Model SKU Catalog
          </h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Manage accessories pricing, GST slabs, compatibility, and bulk Excel stock imports
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setBulkFile(null);
              setBulkPreview(null);
              setBulkOpen(true);
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Bulk Excel Upload
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white shadow-glow transition-colors hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            Add New SKU
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Active SKUs"
          value={String(summary.totalSkus)}
          subtitle={`${summary.totalUnits} total stock units`}
          icon={Package}
          accent="blue"
        />
        <KpiCard
          title="Low Stock Alerts"
          value={String(summary.lowStockCount)}
          subtitle="At or below threshold"
          icon={AlertTriangle}
          accent={summary.lowStockCount > 0 ? "amber" : "emerald"}
        />
        <KpiCard
          title="Stock Cost Value"
          value={formatINR(summary.costValuation, false)}
          subtitle="At purchase cost"
          icon={PackageCheck}
          accent="slate"
        />
        <KpiCard
          title="Stock Retail Value"
          value={formatINR(summary.retailValuation, false)}
          subtitle="Excl. GST sales potential"
          icon={PackageCheck}
          accent="emerald"
        />
      </div>

      {pendingPriceCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <span>
            <strong>{pendingPriceCount}</strong> new product(s) added by Accounts need an
            Admin selling price before they can be billed in POS.
          </span>
          <button
            type="button"
            onClick={() => setOnlyPendingPrice((v) => !v)}
            className="rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-1 font-semibold text-amber-200 hover:bg-amber-500/30"
          >
            {onlyPendingPrice ? "Show All SKUs" : `Review Pending Price (${pendingPriceCount})`}
          </button>
        </div>
      )}

      {/* DataTable */}
      {loading && products.length === 0 ? (
        <div className="h-72 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
      ) : (
        <DataTable
          data={filteredProducts}
          columns={columns}
          keyExtractor={(p) => p.id}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search SKU, name, car model, supplier..."
          searchFilter={(p, q) =>
            `${p.sku} ${p.name} ${p.category} ${p.compatibleModels} ${p.supplierName ?? ""}`
              .toLowerCase()
              .includes(q)
          }
          toolbarRight={
            <>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-10 rounded-xl border border-slate-700/80 bg-slate-900 px-3 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
              >
                <option value="ALL">All Categories</option>
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setOnlyLowStock((v) => !v)}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  onlyLowStock
                    ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                    : "border-slate-700/80 bg-slate-900 text-slate-300 hover:text-white"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Low Stock ({summary.lowStockCount})
              </button>
              {pendingPriceCount > 0 && (
                <button
                  type="button"
                  onClick={() => setOnlyPendingPrice((v) => !v)}
                  className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    onlyPendingPrice
                      ? "border-blue-500/50 bg-blue-500/15 text-blue-300"
                      : "border-slate-700/80 bg-slate-900 text-slate-300 hover:text-white"
                  }`}
                >
                  Pending Price ({pendingPriceCount})
                </button>
              )}
            </>
          }
        />
      )}

      {/* Add / Edit SKU Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit SKU: ${editing.sku}` : "Add Car Accessory SKU"}
        subtitle="Configure car model compatibility, purchase/selling price, GST slab, and alert threshold"
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                SKU Code *
              </label>
              <input
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                placeholder="AUD-SNY-XAV3200"
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 font-mono text-sm uppercase text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Product Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder='Sony XAV-AX3200 6.95" CarPlay Stereo'
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Compatible Car Make / Model *
              </label>
              <input
                type="text"
                required
                value={compatibleModels}
                onChange={(e) => setCompatibleModels(e.target.value)}
                placeholder="Hyundai Creta / Kia Seltos / Maruti Swift"
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Purchase Price (₹) *
              </label>
              <input
                type="number"
                required
                min={0}
                step="0.01"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Selling Price (₹) *
              </label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                GST Slab (%) *
              </label>
              <select
                value={gstRate}
                onChange={(e) => setGstRate(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                {GST_RATES.map((r) => (
                  <option key={r} value={r}>
                    {r}% GST
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                HSN Code
              </label>
              <input
                type="text"
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
                placeholder="8708"
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Current Stock *
              </label>
              <input
                type="number"
                required
                min={0}
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Low Stock Alert *
              </label>
              <input
                type="number"
                required
                min={0}
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Unit
              </label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value.toUpperCase())}
                placeholder="PCS / SET / PAIR"
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 font-mono text-sm uppercase text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Default Supplier
              </label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Vendor name"
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-10 rounded-xl border border-slate-700 px-4 text-xs font-semibold text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
            >
              {saving ? "Saving..." : editing ? "Save SKU Changes" : "Add to Catalog"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk Excel Upload Modal */}
      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk Excel Inventory Import"
        subtitle="Download our .xlsx template, populate car accessory SKUs, preview validation, and import"
        maxWidth="4xl"
      >
        <div className="space-y-5">
          {/* Step 1: Download Template */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold text-white">
                Step 1: Download Sample .xlsx Template
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                Includes required columns, GST % rules (5, 12, 18, 28), and example rows. Existing SKUs are updated automatically.
              </p>
            </div>
            <a
              href="/api/admin/inventory/template"
              download
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-blue-500/40 bg-blue-500/15 px-4 text-xs font-semibold text-blue-300 transition-colors hover:bg-blue-500/25"
            >
              <Download className="h-4 w-4" />
              Download Template.xlsx
            </a>
          </div>

          {/* Step 2: Upload File */}
          <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/50 p-6 text-center">
            <Upload className="mx-auto h-8 w-8 text-emerald-400" />
            <p className="mt-2 text-sm font-semibold text-white">
              Step 2: Upload filled .xlsx or .csv file
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              {bulkFile ? `Selected: ${bulkFile.name}` : "We validate every row before updating the database"}
            </p>
            <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-700">
              <span>{bulkLoading ? "Parsing Workbook..." : "Choose Excel / CSV File"}</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleBulkPreview(f);
                }}
              />
            </label>
          </div>

          {/* Step 3: Preview & Validation Results */}
          {bulkPreview && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-3">
                  <p className="text-[11px] text-slate-400">Valid Rows</p>
                  <p className="mt-1 font-mono text-lg font-bold text-emerald-400">
                    {bulkPreview.summary.validCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-3">
                  <p className="text-[11px] text-slate-400">New SKUs</p>
                  <p className="mt-1 font-mono text-lg font-bold text-blue-400">
                    {bulkPreview.summary.createCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-3">
                  <p className="text-[11px] text-slate-400">SKU Updates</p>
                  <p className="mt-1 font-mono text-lg font-bold text-amber-300">
                    {bulkPreview.summary.updateCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-3">
                  <p className="text-[11px] text-slate-400">Errors</p>
                  <p className="mt-1 font-mono text-lg font-bold text-rose-400">
                    {bulkPreview.summary.errorCount}
                  </p>
                </div>
              </div>

              {bulkPreview.errors.length > 0 && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5">
                  <p className="text-xs font-semibold text-rose-300">
                    Validation Errors (these rows will be skipped):
                  </p>
                  <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto text-xs text-rose-200">
                    {bulkPreview.errors.map((err, idx) => (
                      <li key={idx}>
                        Row {err.rowNumber} {err.sku ? `(${err.sku})` : ""}: {err.error}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {bulkPreview.rows.length > 0 && (
                <div className="max-h-64 overflow-auto rounded-xl border border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-900 text-[11px] uppercase text-slate-400">
                      <tr>
                        <th className="px-3 py-2">Action</th>
                        <th className="px-3 py-2">SKU</th>
                        <th className="px-3 py-2">Name</th>
                        <th className="px-3 py-2 text-right">Selling</th>
                        <th className="px-3 py-2 text-right">GST</th>
                        <th className="px-3 py-2 text-right">Stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {bulkPreview.rows.map((r) => (
                        <tr key={`${r.rowNumber}-${r.sku}`}>
                          <td className="px-3 py-2">
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                r.operation === "CREATE"
                                  ? "bg-blue-500/20 text-blue-300"
                                  : "bg-amber-500/20 text-amber-300"
                              }`}
                            >
                              {r.operation}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-200">{r.sku}</td>
                          <td className="px-3 py-2 text-slate-200">{r.name}</td>
                          <td className="px-3 py-2 text-right font-mono text-slate-200">
                            ₹{r.sellingPrice}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-slate-300">
                            {r.gstRate}%
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-slate-200">
                            {r.stock}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() => setBulkOpen(false)}
                  className="h-10 rounded-xl border border-slate-700 px-4 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={bulkLoading || bulkPreview.rows.length === 0}
                  onClick={handleBulkCommit}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {bulkLoading
                    ? "Importing..."
                    : `Confirm & Import ${bulkPreview.rows.length} SKUs`}
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

