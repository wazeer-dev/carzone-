"use client";

import React from "react";
import type { LucideIcon } from "lucide-react";
import { usePanelTheme } from "@/components/ui/ThemeContext";

interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  accent?: "blue" | "emerald" | "amber" | "rose" | "violet" | "slate";
}

const DARK_ICON_TONE: Record<NonNullable<KpiCardProps["accent"]>, string> = {
  blue: "text-blue-400",
  emerald: "text-emerald-400",
  amber: "text-amber-400",
  rose: "text-rose-400",
  violet: "text-violet-400",
  slate: "text-slate-400",
};

const LIGHT_ICON_TONE: Record<NonNullable<KpiCardProps["accent"]>, string> = {
  blue: "text-blue-600",
  emerald: "text-emerald-600",
  amber: "text-amber-600",
  rose: "text-rose-600",
  violet: "text-violet-600",
  slate: "text-slate-500",
};

export function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = "slate",
}: KpiCardProps) {
  const isLight = usePanelTheme() === "light";

  return (
    <div
      className={`rounded-xl border p-5 transition-colors ${
        isLight
          ? "border-slate-200 bg-white hover:border-slate-300"
          : "border-slate-800/90 bg-[#0F1623] hover:border-slate-700/90"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <p
          className={`text-xs font-medium ${
            isLight ? "text-slate-500" : "text-slate-400"
          }`}
        >
          {title}
        </p>
        <Icon
          className={`h-4 w-4 shrink-0 ${
            isLight ? LIGHT_ICON_TONE[accent] : DARK_ICON_TONE[accent]
          }`}
        />
      </div>
      <p
        className={`mt-2.5 truncate font-mono text-2xl font-semibold tracking-tight tabular-nums ${
          isLight ? "text-slate-900" : "text-white"
        }`}
      >
        {value}
      </p>
      {subtitle && (
        <p
          className={`mt-1 truncate text-xs ${
            isLight ? "text-slate-500" : "text-slate-500"
          }`}
        >
          {subtitle}
        </p>
      )}
    </div>
  );
}
