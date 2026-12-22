"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CalendarClock,
  CheckCircle2,
  Columns3,
  Edit3,
  Play,
  Plus,
  RotateCcw,
  Search,
  Table2,
  Trash2,
  UserCheck,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import {
  DeadlineAlertBadge,
  PriorityBadge,
  WorkStatusBadge,
} from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import {
  formatDateTime,
  formatINR,
  getDeadlineAlert,
  toDateTimeLocalValue,
} from "@/lib/format";

interface ProductOption {
  id: string;
  sku: string;
  name: string;
  category: string;
  sellingPrice: number;
  gstRate: number;
  stock: number;
  unit: string;
}

interface WorkItemDTO {
  id?: string;
  productId?: string | null;
  itemName: string;
  sku?: string | null;
  quantity: number;
  unitPrice: number;
  gstRate: number;
}

interface WorkJobDTO {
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
  priority: "LOW" | "MEDIUM" | "HIGH";
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED";
  deadline: string;
  completedAt: string | null;
  notes: string | null;
  items: WorkItemDTO[];
  invoice: {
    id: string;
    invoiceNumber: string;
    grandTotal: number;
    paymentStatus: string;
  } | null;
}

type FilterTab = "ALL" | "PENDING" | "IN_PROGRESS" | "OVERDUE" | "COMPLETED";

const TECHNICIAN_PRESETS = [
  "Suresh Babu",
  "Nikhil Das",
  "Rakesh Kumar",
  "Arif Muhammed",
  "Deepu Raj",
];

export function WorksPipelineClient() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const { showToast } = useToast();

  const [works, setWorks] = useState<WorkJobDTO[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const [viewMode, setViewMode] = useState<"KANBAN" | "TABLE">("KANBAN");
  const [search, setSearch] = useState(initialQuery);
  const [nowTick, setNowTick] = useState(() => new Date());

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingWork, setEditingWork] = useState<WorkJobDTO | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [carMakeModel, setCarMakeModel] = useState("");
  const [accessoriesSummary, setAccessoriesSummary] = useState("");
  const [laborCharge, setLaborCharge] = useState("1000");
  const [assignedTechnician, setAssignedTechnician] = useState("Suresh Babu");
  const [priority, setPriority] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const [deadline, setDeadline] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedItems, setSelectedItems] = useState<WorkItemDTO[]>([]);
  const [selectedProductId, setSelectedProductId] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [worksRes, prodRes] = await Promise.all([
        fetch("/api/admin/works", { cache: "no-store" }),
        fetch("/api/admin/inventory", { cache: "no-store" }),
      ]);
      if (worksRes.ok) {
        const wJson = await worksRes.json();
        setWorks(wJson.works || []);
      }
      if (prodRes.ok) {
        const pJson = await prodRes.json();
        setProducts(pJson.products || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Refresh countdown alerts every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => setNowTick(new Date()), 30000);
    return () => clearInterval(interval);
  }, []);

  const counts = useMemo(() => {
    const now = nowTick.getTime();
    return {
      ALL: works.length,
      PENDING: works.filter((w) => w.status === "PENDING").length,
      IN_PROGRESS: works.filter((w) => w.status === "IN_PROGRESS").length,
      OVERDUE: works.filter(
        (w) => w.status !== "COMPLETED" && new Date(w.deadline).getTime() < now
      ).length,
      COMPLETED: works.filter((w) => w.status === "COMPLETED").length,
    };
  }, [works, nowTick]);

  const filteredWorks = useMemo(() => {
    const now = nowTick.getTime();
    const q = search.trim().toLowerCase();
    return works.filter((w) => {
      const isOverdue = w.status !== "COMPLETED" && new Date(w.deadline).getTime() < now;
      if (activeTab === "PENDING" && w.status !== "PENDING") return false;
      if (activeTab === "IN_PROGRESS" && w.status !== "IN_PROGRESS") return false;
      if (activeTab === "COMPLETED" && w.status !== "COMPLETED") return false;
      if (activeTab === "OVERDUE" && !isOverdue) return false;

      if (q) {
        const hay = `${w.jobNumber} ${w.vehicleNumber} ${w.customerName} ${w.customerPhone} ${w.carMakeModel} ${w.accessoriesSummary} ${w.assignedTechnician}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [works, activeTab, search, nowTick]);

  function openCreateModal() {
    setEditingWork(null);
    setVehicleNumber("");
    setCustomerName("");
    setCustomerPhone("");
    setCarMakeModel("");
    setAccessoriesSummary("");
    setLaborCharge("1000");
    setAssignedTechnician("Suresh Babu");
    setPriority("MEDIUM");
    setDeadline(toDateTimeLocalValue(new Date(Date.now() + 4 * 60 * 60 * 1000)));
    setNotes("");
    setSelectedItems([]);
    setSelectedProductId("");
    setModalOpen(true);
  }

  function openEditModal(work: WorkJobDTO) {
    setEditingWork(work);
    setVehicleNumber(work.vehicleNumber);
    setCustomerName(work.customerName);
    setCustomerPhone(work.customerPhone);
    setCarMakeModel(work.carMakeModel);
    setAccessoriesSummary(work.accessoriesSummary);
    setLaborCharge(String(work.laborCharge));
    setAssignedTechnician(work.assignedTechnician);
    setPriority(work.priority);
    setDeadline(toDateTimeLocalValue(work.deadline));
    setNotes(work.notes || "");
    setSelectedItems(work.items || []);
    setSelectedProductId("");
    setModalOpen(true);
  }

  function addCatalogAccessory(prodId: string) {
    if (!prodId) return;
    const prod = products.find((p) => p.id === prodId);
    if (!prod) return;

    setSelectedItems((prev) => {
      const idx = prev.findIndex((i) => i.productId === prod.id);
      let next: WorkItemDTO[];
      if (idx >= 0) {
        next = prev.map((item, i) =>
          i === idx ? { ...item, quantity: item.quantity + 1 } : item
        );
      } else {
        next = [
          ...prev,
          {
            productId: prod.id,
            itemName: prod.name,
            sku: prod.sku,
            quantity: 1,
            unitPrice: prod.sellingPrice,
            gstRate: prod.gstRate,
          },
        ];
      }

      // Sync summary helper if empty or derived
      const names = next.map((i) =>
        i.quantity > 1 ? `${i.itemName} (x${i.quantity})` : i.itemName
      );
      setAccessoriesSummary(names.join(" + "));
      return next;
    });
    setSelectedProductId("");
  }

  function removeWorkItem(index: number) {
    setSelectedItems((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (next.length > 0) {
        setAccessoriesSummary(
          next
            .map((i) => (i.quantity > 1 ? `${i.itemName} (x${i.quantity})` : i.itemName))
            .join(" + ")
        );
      }
      return next;
    });
  }

  function setQuickDeadline(hoursAhead: number) {
    setDeadline(
      toDateTimeLocalValue(new Date(Date.now() + hoursAhead * 60 * 60 * 1000))
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        vehicleNumber,
        customerName,
        customerPhone,
        carMakeModel,
        accessoriesSummary:
          accessoriesSummary.trim() ||
          selectedItems.map((i) => i.itemName).join(" + ") ||
          "Custom Accessories Fitment",
        laborCharge: Number(laborCharge) || 0,
        assignedTechnician,
        priority,
        deadline: new Date(deadline).toISOString(),
        notes,
        ...(!editingWork?.invoice ? { items: selectedItems } : {}),
      };

      const url = editingWork
        ? `/api/admin/works/${editingWork.id}`
        : "/api/admin/works";
      const method = editingWork ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        showToast(data.error || "Unable to save work job", "error");
        return;
      }

      showToast(
        editingWork
          ? `Updated ${data.work.jobNumber}`
          : `Created ${data.work.jobNumber} for ${data.work.vehicleNumber}`,
        "success"
      );
      setModalOpen(false);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function updateJobStatus(
    work: WorkJobDTO,
    newStatus: "PENDING" | "IN_PROGRESS" | "COMPLETED"
  ) {
    const res = await fetch(`/api/admin/works/${work.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Status update failed", "error");
      return;
    }

    const msg =
      newStatus === "COMPLETED"
        ? `${work.jobNumber} marked Completed (ready for Accounts billing)`
        : newStatus === "IN_PROGRESS" && work.status === "COMPLETED"
          ? `${work.jobNumber} reopened to In Progress`
          : `${work.jobNumber} moved to ${newStatus.replace("_", " ")}`;

    showToast(msg, "success");
    await loadData();
  }

  async function deleteWork(work: WorkJobDTO) {
    if (!window.confirm(`Delete job ${work.jobNumber} (${work.vehicleNumber})?`)) {
      return;
    }
    const res = await fetch(`/api/admin/works/${work.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Cannot delete job", "error");
      return;
    }
    showToast(`Deleted ${work.jobNumber}`, "info");
    await loadData();
  }

  const tabs: Array<{ key: FilterTab; label: string; count: number }> = [
    { key: "ALL", label: "All Works", count: counts.ALL },
    { key: "PENDING", label: "Pending", count: counts.PENDING },
    { key: "IN_PROGRESS", label: "In Progress", count: counts.IN_PROGRESS },
    { key: "OVERDUE", label: "Overdue", count: counts.OVERDUE },
    { key: "COMPLETED", label: "Completed", count: counts.COMPLETED },
  ];

  const renderWorkCard = (work: WorkJobDTO) => {
    const alert = getDeadlineAlert(work.deadline, work.status, nowTick);
    const borderTone =
      alert.level === "OVERDUE"
        ? "border-rose-500/45 bg-rose-950/15"
        : alert.level === "DUE_SOON"
          ? "border-amber-500/40 bg-amber-950/10"
          : work.status === "COMPLETED"
            ? "border-emerald-500/30 bg-[#0F172A]/95"
            : "border-slate-800 bg-[#0F172A]/95";

    const partsTotal = work.items.reduce(
      (s, i) => s + i.quantity * i.unitPrice,
      0
    );

    return (
      <div
        key={work.id}
        className={`flex flex-col justify-between rounded-2xl border p-4 transition-all hover:border-slate-600 ${borderTone}`}
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="font-mono text-[11px] font-medium text-slate-400">
                {work.jobNumber}
              </span>
              <h3 className="mt-0.5 font-mono text-base font-bold tracking-wide text-white">
                {work.vehicleNumber}
              </h3>
              <p className="text-xs font-medium text-blue-300">{work.carMakeModel}</p>
            </div>
            <PriorityBadge priority={work.priority} />
          </div>

          <div className="mt-3 space-y-1.5 text-xs">
            <p className="font-medium text-slate-200">
              {work.customerName}{" "}
              <span className="font-mono text-slate-400">· {work.customerPhone}</span>
            </p>
            <p className="line-clamp-2 text-slate-400">{work.accessoriesSummary}</p>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <DeadlineAlertBadge deadline={work.deadline} status={work.status} />
            {work.invoice ? (
              <span className="inline-flex items-center rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
                Billed: {work.invoice.invoiceNumber}
              </span>
            ) : work.status === "COMPLETED" ? (
              <span className="inline-flex items-center rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[11px] font-medium text-blue-300">
                Ready for Billing
              </span>
            ) : null}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2.5 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <UserCheck className="h-3.5 w-3.5 text-slate-500" />
              {work.assignedTechnician}
            </span>
            <span className="font-mono font-semibold text-slate-200">
              Est. {formatINR(partsTotal + work.laborCharge, false)}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Deadline: {formatDateTime(work.deadline)}
            {work.completedAt && ` · Completed: ${formatDateTime(work.completedAt)}`}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 pt-3">
          {work.status === "PENDING" && (
            <button
              type="button"
              onClick={() => updateJobStatus(work, "IN_PROGRESS")}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600/20 px-2.5 py-1.5 text-xs font-semibold text-blue-300 transition-colors hover:bg-blue-600 hover:text-white"
            >
              <Play className="h-3.5 w-3.5" /> Start Work
            </button>
          )}
          {work.status !== "COMPLETED" && (
            <button
              type="button"
              onClick={() => updateJobStatus(work, "COMPLETED")}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-600 hover:text-white"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Complete
            </button>
          )}
          {work.status === "COMPLETED" && (
            <button
              type="button"
              onClick={() => updateJobStatus(work, "IN_PROGRESS")}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reopen
            </button>
          )}
          <button
            type="button"
            onClick={() => openEditModal(work)}
            title="Edit job"
            aria-label="Edit job"
            className="rounded-lg border border-slate-700/80 bg-slate-900 p-1.5 text-slate-300 hover:border-slate-600 hover:text-white"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
          {!work.invoice && (
            <button
              type="button"
              onClick={() => deleteWork(work)}
              title="Delete job"
              aria-label="Delete job"
              className="rounded-lg border border-slate-700/80 bg-slate-900 p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Work Pipeline &amp; Deadlines
          </h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Assign fitment bays, monitor live deadline SLAs, and forward completed cars to Accounts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* View Toggle */}
          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setViewMode("KANBAN")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === "KANBAN"
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" /> Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode("TABLE")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === "TABLE"
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" /> Table
            </button>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white shadow-glow transition-colors hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            Add New Work
          </button>
        </div>
      </div>

      {/* Filter Tabs + Search */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800/90 bg-[#0F1623] p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            const isOverdueTab = tab.key === "OVERDUE";
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                  active
                    ? isOverdueTab
                      ? "border-rose-500/50 bg-rose-500/20 text-rose-200"
                      : "border-blue-500/50 bg-blue-600/20 text-blue-200"
                    : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] ${
                    active
                      ? "bg-white/10 text-white"
                      : isOverdueTab && tab.count > 0
                        ? "bg-rose-500/20 text-rose-300"
                        : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter vehicle, customer, tech..."
            className="h-10 w-full rounded-xl border border-slate-700/80 bg-slate-900 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Content */}
      {loading && works.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-64 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60"
            />
          ))}
        </div>
      ) : viewMode === "KANBAN" ? (
        activeTab === "ALL" ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {(["PENDING", "IN_PROGRESS", "COMPLETED"] as const).map((colStatus) => {
              const colItems = filteredWorks.filter((w) => w.status === colStatus);
              const title =
                colStatus === "PENDING"
                  ? "Pending Queue"
                  : colStatus === "IN_PROGRESS"
                    ? "In Progress (Active Bays)"
                    : "Completed & QC Passed";
              const dotColor =
                colStatus === "PENDING"
                  ? "bg-slate-400"
                  : colStatus === "IN_PROGRESS"
                    ? "bg-blue-400"
                    : "bg-emerald-400";

              return (
                <div
                  key={colStatus}
                  className="flex flex-col rounded-2xl border border-slate-800/80 bg-[#0B1222] p-3.5"
                >
                  <div className="mb-3 flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${dotColor}`} />
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                        {title}
                      </h2>
                    </div>
                    <span className="rounded-lg bg-slate-800 px-2 py-0.5 font-mono text-xs font-semibold text-slate-300">
                      {colItems.length}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {colItems.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-800 py-10 text-center text-xs text-slate-500">
                        No jobs in {title.toLowerCase()}
                      </div>
                    ) : (
                      colItems.map(renderWorkCard)
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredWorks.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-slate-800 bg-[#0F172A]/80 py-14 text-center text-sm text-slate-400">
                No jobs match this filter.
              </div>
            ) : (
              filteredWorks.map(renderWorkCard)
            )}
          </div>
        )
      ) : (
        /* Table View */
        <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0F1623]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/70 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3.5">Job &amp; Vehicle</th>
                  <th className="px-4 py-3.5">Customer</th>
                  <th className="px-4 py-3.5">Accessories &amp; Service</th>
                  <th className="px-4 py-3.5">Technician</th>
                  <th className="px-4 py-3.5">Status &amp; SLA</th>
                  <th className="px-4 py-3.5">Deadline</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredWorks.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-12 text-center text-sm text-slate-400"
                    >
                      No work jobs match your current filters.
                    </td>
                  </tr>
                ) : (
                  filteredWorks.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-800/35">
                      <td className="px-4 py-3.5">
                        <div className="font-mono text-xs font-bold text-white">
                          {w.vehicleNumber}
                        </div>
                        <div className="text-xs text-blue-300">{w.carMakeModel}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {w.jobNumber}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-xs font-medium text-slate-100">
                          {w.customerName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {w.customerPhone}
                        </div>
                      </td>
                      <td className="max-w-xs px-4 py-3.5">
                        <p className="line-clamp-2 text-xs text-slate-300">
                          {w.accessoriesSummary}
                        </p>
                        <div className="mt-1 flex items-center gap-2">
                          <PriorityBadge priority={w.priority} />
                          {w.invoice && (
                            <span className="font-mono text-[10px] text-emerald-400">
                              {w.invoice.invoiceNumber}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-300">
                        {w.assignedTechnician}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col items-start gap-1.5">
                          <WorkStatusBadge status={w.status} />
                          <DeadlineAlertBadge deadline={w.deadline} status={w.status} />
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-300">
                        <div>{formatDateTime(w.deadline)}</div>
                        {w.completedAt && (
                          <div className="mt-0.5 text-[11px] text-emerald-400">
                            Done: {formatDateTime(w.completedAt)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {w.status === "PENDING" && (
                            <button
                              type="button"
                              onClick={() => updateJobStatus(w, "IN_PROGRESS")}
                              className="rounded-lg bg-blue-600/20 px-2.5 py-1.5 text-xs font-semibold text-blue-300 hover:bg-blue-600 hover:text-white"
                            >
                              Start
                            </button>
                          )}
                          {w.status !== "COMPLETED" && (
                            <button
                              type="button"
                              onClick={() => updateJobStatus(w, "COMPLETED")}
                              className="rounded-lg bg-emerald-600/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-600 hover:text-white"
                            >
                              Complete
                            </button>
                          )}
                          {w.status === "COMPLETED" && (
                            <button
                              type="button"
                              onClick={() => updateJobStatus(w, "IN_PROGRESS")}
                              className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
                            >
                              Reopen
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(w)}
                            aria-label="Edit job"
                            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          {!w.invoice && (
                            <button
                              type="button"
                              onClick={() => deleteWork(w)}
                              aria-label="Delete job"
                              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-400 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Work Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingWork ? `Edit Work ${editingWork.jobNumber}` : "Add New Fitment Work"}
        subtitle="Schedule vehicle accessories installation, assign technician, and set exact SLA deadline"
        maxWidth="2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Vehicle Number *
              </label>
              <input
                type="text"
                required
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                placeholder="KL-07-XX-1234"
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 font-mono text-sm uppercase text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Car Make &amp; Model *
              </label>
              <input
                type="text"
                required
                value={carMakeModel}
                onChange={(e) => setCarMakeModel(e.target.value)}
                placeholder="Hyundai Creta SX(O) 2025"
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Customer Name *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Full customer name"
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Customer Phone *
              </label>
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="+91 98470 00000"
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Inventory Accessories Picker */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-200">
                Select Accessories from Inventory (optional)
              </label>
              {editingWork?.invoice && (
                <span className="text-[11px] text-amber-300">
                  Locked: already billed in {editingWork.invoice.invoiceNumber}
                </span>
              )}
            </div>

            {!editingWork?.invoice && (
              <div className="flex gap-2">
                <select
                  value={selectedProductId}
                  onChange={(e) => addCatalogAccessory(e.target.value)}
                  className="h-10 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
                >
                  <option value="">+ Pick accessory SKU to add to job...</option>
                  {products
                    .filter((p) => p.stock > 0)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.sku}] {p.name} — ₹{p.sellingPrice} ({p.stock} {p.unit} left)
                      </option>
                    ))}
                </select>
              </div>
            )}

            {selectedItems.length > 0 && (
              <div className="mt-3 space-y-2">
                {selectedItems.map((item, idx) => (
                  <div
                    key={`${item.productId ?? item.itemName}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-200">
                        {item.itemName}
                      </p>
                      <p className="font-mono text-[11px] text-slate-400">
                        ₹{item.unitPrice} · GST {item.gstRate}%
                      </p>
                    </div>
                    {!editingWork?.invoice && (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(e) => {
                            const qty = Math.max(1, Number(e.target.value) || 1);
                            setSelectedItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, quantity: qty } : it
                              )
                            );
                          }}
                          className="h-8 w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 text-center font-mono text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => removeWorkItem(idx)}
                          className="text-xs text-rose-400 hover:text-rose-300"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Accessories / Service Summary *
              </label>
              <input
                type="text"
                required
                value={accessoriesSummary}
                onChange={(e) => setAccessoriesSummary(e.target.value)}
                placeholder="e.g., Android Stereo + 7D Floor Mats + Ambient Lighting"
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Fitment / Labor Charge (₹)
              </label>
              <input
                type="number"
                min={0}
                step="50"
                value={laborCharge}
                onChange={(e) => setLaborCharge(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Assigned Technician *
              </label>
              <input
                type="text"
                list="technician-presets"
                required
                value={assignedTechnician}
                onChange={(e) => setAssignedTechnician(e.target.value)}
                placeholder="Technician name"
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
              <datalist id="technician-presets">
                {TECHNICIAN_PRESETS.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Priority Level
              </label>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as "LOW" | "MEDIUM" | "HIGH")
                }
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="LOW">Low Priority</option>
                <option value="MEDIUM">Medium Priority</option>
                <option value="HIGH">High Priority (Express Bay)</option>
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <CalendarClock className="h-3.5 w-3.5 text-blue-400" />
                Exact Deadline (Date &amp; Time) *
              </label>
              <div className="flex items-center gap-1.5">
                {[
                  { label: "+1.5h", h: 1.5 },
                  { label: "+4h", h: 4 },
                  { label: "+24h", h: 24 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setQuickDeadline(preset.h)}
                    className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300 hover:border-blue-500 hover:text-white"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="datetime-local"
              required
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Bay / Technician Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Special wiring instructions, customer delivery notes..."
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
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
              disabled={submitting}
              className="h-10 rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
            >
              {submitting
                ? "Saving..."
                : editingWork
                  ? "Save Changes"
                  : "Create Work Job"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

