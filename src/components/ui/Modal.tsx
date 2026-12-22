"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import { usePanelTheme } from "@/components/ui/ThemeContext";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: "md" | "lg" | "xl" | "2xl" | "4xl";
  children: React.ReactNode;
}

const MAX_WIDTH_CLASS: Record<NonNullable<ModalProps["maxWidth"]>, string> = {
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
  "4xl": "max-w-4xl",
};

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = "xl",
  children,
}: ModalProps) {
  const isLight = usePanelTheme() === "light";

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className={`fixed inset-0 backdrop-blur-sm transition-opacity ${
          isLight ? "bg-slate-900/40" : "bg-slate-950/75"
        }`}
        onClick={onClose}
      />
      <div
        className={`relative z-10 flex max-h-[90vh] w-full flex-col overflow-hidden rounded-xl border shadow-2xl ${
          isLight
            ? "border-slate-200 bg-white text-slate-900 shadow-slate-900/15"
            : "border-slate-800 bg-[#0F1623] text-slate-100 shadow-black/70"
        } ${MAX_WIDTH_CLASS[maxWidth]}`}
      >
        <div
          className={`flex items-start justify-between gap-4 border-b px-6 py-4 ${
            isLight ? "border-slate-200" : "border-slate-800/80"
          }`}
        >
          <div>
            <h2
              className={`text-lg font-semibold ${
                isLight ? "text-slate-900" : "text-white"
              }`}
            >
              {title}
            </h2>
            {subtitle && (
              <p
                className={`mt-0.5 text-xs ${
                  isLight ? "text-slate-500" : "text-slate-400"
                }`}
              >
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
              isLight
                ? "border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-300 hover:text-slate-900"
                : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-white"
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}
