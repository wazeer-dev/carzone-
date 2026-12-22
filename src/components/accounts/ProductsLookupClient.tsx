"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Edit3,
  Lock,
  Package,
  Plus,
  Search,
  ShoppingCart,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatINR } from "@/lib/format";
import { GST_RATES, PRODUCT_CATEGORIES, type UserRole } from "@/types";

interface ProductDTO {
  id: string;
  sku: string;
  name: string;
  category: string;
  compatibleModels: string;
  hsnCode: string;
  purchasePrice?: number;
  sellingPrice: number;
  gstRate: number;
  stock: number;
  lowStockThreshold: number;
  unit: string;
  supplierName: string | null;
}

export function ProductsLookupClient({ userRole }: { userRole: UserRole }) {
  const { showToast } = useToast();
  const isAdmin = userRole === "ADMIN";

  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [selected, setSelected] = useState<ProductDTO | null>(null);

  // Add / Edit Product Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductDTO | null>(null);
  const [saving, setSaving] = useState(false);

  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>(PRODUCT_CATEGORIES[0]);
  const [compatibleModels, setCompatibleModels] = useState("");
  const [hsnCode, setHsnCode] = useState("8708");
  const [purchasePrice, setPurchasePrice] = useState("0");
  const [sellingPrice, setSellingPrice] = useState("0");
  const [gstRate, setGstRate] = useState<number>(18);
  const [stock, setStock] = useState("10");
  const [lowStockThreshold, setLowStockThreshold] = useState("4");
  const [unit, setUnit] = useState("PCS");
  const [supplierName, setSupplierName] = useState("");

  const loadProducts = useCallback(async (selectId?: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/accounts/products", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list: ProductDTO[] = data.products || [];
        setProducts(list);
        if (selectId) {
          const found = list.find((p) => p.id === selectId);
          if (found) setSelected(found);
        } else if (list.length > 0) {
          setSelected((prev) => {
            if (!prev) return list[0];
            return list.find((p) => p.id === prev.id) ?? list[0];
          });
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== "ALL" && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.compatibleModels.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, query, categoryFilter]);

  useEffect(() => {
    if (query.trim() && filtered.length > 0) {
      setSelected(filtered[0]);
    }
  }, [query, filtered]);

  const getGstInclusivePrice = (p: ProductDTO) =>
    Math.round(p.sellingPrice * (1 + p.gstRate / 100));

  function openAddModal() {
    setEditing(null);
    setSku("");
    setName("");
    setCategory(PRODUCT_CATEGORIES[0]);
    setCompatibleModels("");
    setHsnCode("8708");
    setPurchasePrice("0");
    setSellingPrice(isAdmin ? "" : "0");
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
    setPurchasePrice(String(p.purchasePrice ?? 0));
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
      const basePayload = {
        sku: sku.trim().toUpperCase(),
        name: name.trim(),
        category,
        compatibleModels: compatibleModels.trim(),
        hsnCode: hsnCode.trim() || "8708",
        gstRate: Number(gstRate),
        stock: Math.round(Number(stock) || 0),
        lowStockThreshold: Math.round(Number(lowStockThreshold) || 0),
        unit: unit.trim().toUpperCase() || "PCS",
        supplierName: supplierName.trim() || null,
      };

      const payload = isAdmin
        ? {
            ...basePayload,
            purchasePrice: Number(purchasePrice) || 0,
            sellingPrice: Number(sellingPrice) || 0,
          }
        : basePayload;

      const url = editing
        ? `/api/accounts/products/${editing.id}`
        : "/api/accounts/products";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to save product", "error");
        return;
      }

      showToast(
        editing
          ? `Updated ${data.product.sku} details`
          : isAdmin
            ? `Added ${data.product.sku} at ${formatINR(data.product.sellingPrice, false)}`
            : `Added ${data.product.sku} — awaiting Admin price`,
        "success"
      );
      setModalOpen(false);
      await loadProducts(data.product.id);
    } finally {
      setSaving(false);
    }
  }

  const pendingPriceCount = products.filter((p) => p.sellingPrice <= 0).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Products &amp; Details
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Add products &amp; details or enter a product name to view stock and Admin pricing
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isAdmin && (
            <span className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-500">
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              Only Admin can change prices
            </span>
          )}
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add New Product
          </button>
        </div>
      </div>

      {pendingPriceCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          <span>
            <strong>{pendingPriceCount}</strong> product(s) added without a price yet —
            Admin must set the selling price before billing in POS.
          </span>
          {isAdmin && (
            <Link
              href="/admin/inventory"
              className="font-semibold text-amber-900 underline underline-offset-2"
            >
              Set Prices in Admin Inventory
            </Link>
          )}
        </div>
      )}

      {/* Instant Name Entry -> Auto-Show Product & Price */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-3">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type product name, SKU, or car model (e.g. Sony, Creta, LED)..."
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-700 focus:border-slate-400 focus:outline-none"
            >
              <option value="ALL">All Categories</option>
              {PRODUCT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="max-h-[470px] overflow-y-auto rounded-lg border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] font-medium uppercase text-slate-500">
                <tr>
                  <th className="px-3.5 py-2.5">Product</th>
                  <th className="px-3.5 py-2.5 text-right">Base Price</th>
                  <th className="px-3.5 py-2.5 text-right">Incl. GST</th>
                  <th className="px-3.5 py-2.5 text-right">Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && products.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-slate-400">
                      Loading catalog...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-slate-400">
                      No products match &ldquo;{query}&rdquo;.
                    </td>
                  </tr>
                ) : (
                  filtered.map((p) => {
                    const isSelected = selected?.id === p.id;
                    const isPendingPrice = p.sellingPrice <= 0;
                    return (
                      <tr
                        key={p.id}
                        onClick={() => setSelected(p)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? "bg-emerald-50" : "hover:bg-slate-50"
                        }`}
                      >
                        <td className="px-3.5 py-2.5">
                          <p className="font-medium text-slate-900">{p.name}</p>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                            {p.sku} · {p.category}
                          </p>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                          {isPendingPrice ? (
                            <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                              Pending
                            </span>
                          ) : (
                            <span className="text-slate-600">
                              {formatINR(p.sellingPrice, false)}
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums">
                          {isPendingPrice ? (
                            <span className="text-amber-700">—</span>
                          ) : (
                            <span className="text-emerald-700">
                              {formatINR(getGstInclusivePrice(p), false)}
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                          <span
                            className={
                              p.stock <= 0
                                ? "text-rose-600"
                                : p.stock <= p.lowStockThreshold
                                  ? "text-amber-600"
                                  : "text-slate-700"
                            }
                          >
                            {p.stock} {p.unit}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Product Details Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          {!selected ? (
            <div className="flex h-full min-h-[280px] flex-col items-center justify-center text-center text-xs text-slate-400">
              <Package className="mb-2 h-6 w-6 text-slate-300" />
              Type or select a product to view details and price
            </div>
          ) : (
            <div className="flex h-full flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[11px] font-medium text-emerald-700">
                      {selected.sku}
                    </span>
                    <h2 className="mt-1 text-base font-semibold text-slate-900">
                      {selected.name}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {selected.category}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditModal(selected)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:border-slate-300 hover:text-slate-900"
                  >
                    <Edit3 className="h-3 w-3" />
                    {isAdmin ? "Edit / Price" : "Edit Details"}
                  </button>
                </div>

                {selected.sellingPrice <= 0 ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">Pending Admin Price</span>
                      <Lock className="h-3.5 w-3.5 text-amber-600" />
                    </div>
                    <p className="mt-1 text-[11px] text-amber-700">
                      Only Admin can set or change selling prices. Once Admin sets the price, it will appear here and in POS Billing.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                    <div>
                      <p className="text-[11px] text-slate-500">
                        Selling Price (Excl. GST)
                      </p>
                      <p className="mt-0.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                        {formatINR(selected.sellingPrice, false)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">
                        MRP incl. {selected.gstRate}% GST
                      </p>
                      <p className="mt-0.5 font-mono text-lg font-semibold text-emerald-700 tabular-nums">
                        {formatINR(getGstInclusivePrice(selected), false)}
                      </p>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
                    <span className="text-slate-500">Compatible Vehicles</span>
                    <span className="text-right text-slate-800">
                      {selected.compatibleModels}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
                    <span className="text-slate-500">HSN / SAC Code</span>
                    <span className="font-mono text-slate-800">{selected.hsnCode}</span>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
                    <span className="text-slate-500">GST Rate</span>
                    <span className="font-mono text-slate-800">{selected.gstRate}%</span>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
                    <span className="text-slate-500">Supplier</span>
                    <span className="text-slate-800">
                      {selected.supplierName || "—"}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500">Available Stock</span>
                    <span
                      className={`font-mono font-semibold ${
                        selected.stock <= 0
                          ? "text-rose-600"
                          : selected.stock <= selected.lowStockThreshold
                            ? "text-amber-600"
                            : "text-emerald-700"
                      }`}
                    >
                      {selected.stock} {selected.unit}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-4">
                {selected.sellingPrice <= 0 || selected.stock <= 0 ? (
                  <button
                    type="button"
                    disabled
                    className="flex h-10 w-full cursor-not-allowed items-center justify-center gap-2 rounded-lg bg-slate-100 text-xs font-semibold text-slate-400"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    {selected.sellingPrice <= 0
                      ? "Awaiting Admin Price"
                      : "Out of Stock"}
                  </button>
                ) : (
                  <Link
                    href={`/accounts/invoices?addSku=${encodeURIComponent(selected.sku)}`}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    Bill This Item in POS
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
                {!isAdmin && (
                  <p className="text-center text-[11px] text-slate-500">
                    Price locked to Admin role. You can add products &amp; update details/stock.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Product Modal (Price Locked for Accountant) */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? `Edit Product: ${editing.sku}`
            : "Add New Product & Details"
        }
        subtitle={
          isAdmin
            ? "Add or update product details and set pricing"
            : "Enter product name, SKU, car model compatibility & stock (only Admin can set/change prices)"
        }
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                SKU Code *
              </label>
              <input
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                placeholder="AUD-PIO-DMH4450"
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm uppercase text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Product Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Pioneer DMH-A4450BT CarPlay Receiver"
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Compatible Car Make / Model *
              </label>
              <input
                type="text"
                required
                value={compatibleModels}
                onChange={(e) => setCompatibleModels(e.target.value)}
                placeholder="Hyundai Creta / Kia Seltos / Maruti Swift"
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                HSN Code
              </label>
              <input
                type="text"
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                GST Slab (%) *
              </label>
              <select
                value={gstRate}
                onChange={(e) => setGstRate(Number(e.target.value))}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
              >
                {GST_RATES.map((r) => (
                  <option key={r} value={r}>
                    {r}% GST
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Current Stock *
              </label>
              <input
                type="number"
                required
                min={0}
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Low Stock Alert
              </label>
              <input
                type="number"
                min={0}
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Unit
              </label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value.toUpperCase())}
                placeholder="PCS / SET / PAIR"
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm uppercase text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Supplier Name
              </label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Optional supplier name"
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
              />
            </div>
          </div>

          {/* Pricing Section: Editable by Admin, Locked for Accountant */}
          {isAdmin ? (
            <div className="grid grid-cols-2 gap-4 rounded-lg border border-blue-200 bg-blue-50/50 p-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Purchase Price (₹) *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  step="0.01"
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Selling Price (₹) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  step="0.01"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900"
                />
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">
                  Price Locked — Only Admin Can Set or Change Price
                </p>
                <p className="mt-0.5 text-[11px] text-amber-700">
                  {editing && editing.sellingPrice > 0
                    ? `Current Admin Selling Price: ${formatINR(editing.sellingPrice, false)} (read-only)`
                    : "New product will be saved as Pending Admin Price until Admin sets the selling price."}
                </p>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-10 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-lg bg-emerald-600 px-5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving
                ? "Saving..."
                : editing
                  ? "Save Changes"
                  : "Add Product"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
