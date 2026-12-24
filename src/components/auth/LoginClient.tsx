"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  CarFront,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  ReceiptIndianRupee,
  ShieldCheck,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";

export function LoginClient({ demoMode = false }: { demoMode?: boolean }) {
  const { showToast } = useToast();

  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loadingRole, setLoadingRole] = useState<"FORM" | "ADMIN" | "ACCOUNTANT" | null>(null);
  const [error, setError] = useState("");

  async function enterDemo(role: "ADMIN" | "ACCOUNTANT") {
    setError("");
    setLoadingRole(role);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to open demo panel.");
        setLoadingRole(null);
        return;
      }

      showToast(`Entered ${role === "ADMIN" ? "Admin" : "Accounts"} demo`, "success");
      window.location.assign(data.redirectTo || "/");
    } catch {
      setError("Network error while opening demo.");
      setLoadingRole(null);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoadingRole("FORM");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign-in failed.");
        setLoadingRole(null);
        return;
      }

      showToast(`Signed in as ${data.user.name}`, "success");
      window.location.assign(data.redirectTo || "/");
    } catch {
      setError("Network error while signing in.");
      setLoadingRole(null);
    }
  }

  return (
    <div className="bg-saas-grid flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center justify-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-800 bg-[#0F1623] text-white">
            <CarFront className="h-5 w-5 text-blue-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-white">
                CarZone
              </h1>
              {demoMode && (
                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-300">
                  Demo Mode
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Operations &amp; Billing System
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800/90 bg-[#0F1623] p-6">
          <h2 className="text-base font-semibold text-white">Open Demo Panel</h2>
          <p className="mt-1 text-xs text-slate-400">
            Tap a workspace below to jump straight in — no password needed.
          </p>

          <div className="mt-5 space-y-3">
            <button
              type="button"
              disabled={loadingRole !== null}
              onClick={() => enterDemo("ADMIN")}
              className="group flex w-full items-center justify-between gap-4 rounded-xl border border-blue-500/30 bg-blue-500/10 p-4 text-left transition-all hover:border-blue-400/60 hover:bg-blue-500/15 disabled:opacity-60"
            >
              <div className="flex items-start gap-3.5">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-blue-500/30 bg-blue-500/15 text-blue-300">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Admin Panel</p>
                  <p className="mt-0.5 text-xs text-slate-300">
                    Work pipeline, inventory, prices, users &amp; audit logs
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-blue-300">
                {loadingRole === "ADMIN" ? "Opening..." : "Enter"}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>

            <button
              type="button"
              disabled={loadingRole !== null}
              onClick={() => enterDemo("ACCOUNTANT")}
              className="group flex w-full items-center justify-between gap-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-left transition-all hover:border-emerald-400/60 hover:bg-emerald-500/15 disabled:opacity-60"
            >
              <div className="flex items-start gap-3.5">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/15 text-emerald-300">
                  <ReceiptIndianRupee className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Accounts Panel</p>
                  <p className="mt-0.5 text-xs text-slate-300">
                    POS billing, GST invoices, expenses, ledgers &amp; reports
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-300">
                {loadingRole === "ACCOUNTANT" ? "Opening..." : "Enter"}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              {error}
            </div>
          )}

          {demoMode && (
            <p className="mt-4 rounded-lg border border-slate-800 bg-[#090D16] px-3 py-2 text-[11px] leading-relaxed text-slate-400">
              Showing sample demo data — changes are temporary until Firebase credentials are connected in deployment settings.
            </p>
          )}

          <div className="mt-5 border-t border-slate-800/80 pt-4">
            <button
              type="button"
              onClick={() => {
                setShowEmailForm((v) => !v);
                setError("");
              }}
              className="flex w-full items-center justify-center gap-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-slate-200"
            >
              <span>Sign in with email &amp; password</span>
              {showEmailForm ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {showEmailForm && (
              <form onSubmit={handleEmailSubmit} className="mt-4 space-y-3.5">
                <div>
                  <label
                    htmlFor="email"
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@carzonepro.in"
                    className="h-10 w-full rounded-lg border border-slate-800 bg-[#090D16] px-3 text-sm text-white placeholder:text-slate-600 focus:border-slate-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="password"
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="h-10 w-full rounded-lg border border-slate-800 bg-[#090D16] pl-3 pr-10 text-sm text-white placeholder:text-slate-600 focus:border-slate-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-slate-500 hover:text-slate-200"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loadingRole !== null}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-slate-100 text-xs font-semibold text-slate-950 transition-colors hover:bg-white disabled:opacity-60"
                >
                  <span>{loadingRole === "FORM" ? "Signing in..." : "Continue"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
