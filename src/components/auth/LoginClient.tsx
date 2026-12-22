"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CarFront,
  Eye,
  EyeOff,
  ReceiptIndianRupee,
  ShieldCheck,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";

export function LoginClient() {
  const router = useRouter();
  const { showToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loadingRole, setLoadingRole] = useState<"FORM" | "ADMIN" | "ACCOUNTANT" | null>(null);
  const [error, setError] = useState("");

  async function performLogin(
    targetEmail: string,
    targetPassword: string,
    source: "FORM" | "ADMIN" | "ACCOUNTANT"
  ) {
    setError("");
    setLoadingRole(source);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign-in failed.");
        setLoadingRole(null);
        return;
      }

      showToast(`Signed in as ${data.user.name}`, "success");
      router.push(data.redirectTo || "/");
      router.refresh();
    } catch {
      setError("Network error while signing in.");
      setLoadingRole(null);
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLogin(email, password, "FORM");
  };

  return (
    <div className="bg-saas-grid flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center justify-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-[#0F1623] text-white">
            <CarFront className="h-5 w-5 text-blue-400" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-white">
              CarZone
            </h1>
            <p className="text-xs text-slate-500">
              Operations &amp; Billing System
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800/90 bg-[#0F1623] p-6">
          <h2 className="text-base font-semibold text-white">Sign in</h2>
          <p className="mt-1 text-xs text-slate-400">
            Access Admin Operations or Accounts POS
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loadingRole !== null}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-slate-100 text-xs font-semibold text-slate-950 transition-colors hover:bg-white disabled:opacity-60"
            >
              <span>{loadingRole === "FORM" ? "Signing in..." : "Continue"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          {/* Minimal Quick Demo Switch */}
          <div className="mt-6 border-t border-slate-800/80 pt-5">
            <p className="mb-2.5 text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Demo Accounts
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={loadingRole !== null}
                onClick={() => {
                  setEmail("admin@carzonepro.in");
                  setPassword("Admin@123");
                  performLogin("admin@carzonepro.in", "Admin@123", "ADMIN");
                }}
                className="flex flex-col items-start rounded-lg border border-blue-500/25 bg-blue-500/5 p-3 text-left transition-colors hover:border-blue-500/50 hover:bg-blue-500/10 disabled:opacity-60"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Admin
                </span>
                <span className="mt-1 text-[11px] text-slate-400">
                  {loadingRole === "ADMIN" ? "Signing in..." : "Prices & Works"}
                </span>
              </button>

              <button
                type="button"
                disabled={loadingRole !== null}
                onClick={() => {
                  setEmail("accounts@carzonepro.in");
                  setPassword("Accounts@123");
                  performLogin("accounts@carzonepro.in", "Accounts@123", "ACCOUNTANT");
                }}
                className="flex flex-col items-start rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3 text-left transition-colors hover:border-emerald-500/50 hover:bg-emerald-500/10 disabled:opacity-60"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                  <ReceiptIndianRupee className="h-3.5 w-3.5" />
                  Accounts
                </span>
                <span className="mt-1 text-[11px] text-slate-400">
                  {loadingRole === "ACCOUNTANT" ? "Signing in..." : "POS Billing"}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

