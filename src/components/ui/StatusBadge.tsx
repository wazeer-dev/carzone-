"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flame,
  Hourglass,
  Wrench,
} from "lucide-react";
import { getDeadlineAlert } from "@/lib/format";
import { usePanelTheme } from "@/components/ui/ThemeContext";

export function WorkStatusBadge({ status }: { status: string }) {
  const isLight = usePanelTheme() === "light";

  if (status === "COMPLETED") {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
          isLight
            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
            : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
        }`}
      >
        <CheckCircle2 className="h-3.5 w-3.5" />
        Completed
      </span>
    );
  }
  if (status === "IN_PROGRESS") {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
          isLight
            ? "border-blue-200 bg-blue-50 text-blue-700"
            : "border-blue-500/30 bg-blue-500/10 text-blue-300"
        }`}
      >
        <Wrench className="h-3.5 w-3.5" />
        In Progress
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        isLight
          ? "border-slate-200 bg-slate-100 text-slate-700"
          : "border-slate-600/50 bg-slate-800/80 text-slate-300"
      }`}
    >
      <Hourglass className="h-3.5 w-3.5" />
      Pending
    </span>
  );
}

export function DeadlineAlertBadge({
  deadline,
  status,
}: {
  deadline: string | Date;
  status: string;
}) {
  const alert = getDeadlineAlert(deadline, status);

  if (alert.level === "COMPLETED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
        <CheckCircle2 className="h-3 w-3" />
        Done
      </span>
    );
  }

  if (alert.level === "OVERDUE") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
        <AlertTriangle className="h-3 w-3 text-rose-400" />
        {alert.label}
      </span>
    );
  }

  if (alert.level === "DUE_SOON") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
        <Clock className="h-3 w-3 text-amber-400" />
        {alert.label}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
      <Clock className="h-3 w-3 text-emerald-400" />
      {alert.label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  if (priority === "HIGH") {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-rose-300">
        <Flame className="h-3 w-3" /> High
      </span>
    );
  }
  if (priority === "MEDIUM") {
    return (
      <span className="inline-flex items-center rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-amber-300">
        Medium
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-slate-300">
      Low
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: string }) {
  const isLight = usePanelTheme() === "light";

  if (status === "PAID") {
    return (
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
          isLight
            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
            : "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
        }`}
      >
        Paid
      </span>
    );
  }
  if (status === "PARTIAL") {
    return (
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
          isLight
            ? "border-amber-200 bg-amber-50 text-amber-700"
            : "border-amber-500/35 bg-amber-500/15 text-amber-300"
        }`}
      >
        Partial
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        isLight
          ? "border-rose-200 bg-rose-50 text-rose-700"
          : "border-rose-500/35 bg-rose-500/15 text-rose-300"
      }`}
    >
      Unpaid
    </span>
  );
}
