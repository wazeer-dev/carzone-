"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  BookOpenCheck,
  CarFront,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ReceiptIndianRupee,
  RotateCcw,
  Search,
  ShoppingBag,
  Users,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import type { SessionUser } from "@/types";
import { useToast } from "@/components/ui/ToastProvider";
import { PanelThemeProvider } from "@/components/ui/ThemeContext";
import { resetDemoData } from "@/components/layout/DemoSyncProvider";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ADMIN_NAV: NavItem[] = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard },
  { label: "Work Pipeline", href: "/admin/works", icon: Wrench },
  { label: "Inventory & Prices", href: "/admin/inventory", icon: Package },
  { label: "Users & Logs", href: "/admin/users", icon: Users },
];

const ACCOUNTS_NAV: NavItem[] = [
  { label: "Overview", href: "/accounts", icon: LayoutDashboard },
  { label: "POS Billing & Invoices", href: "/accounts/invoices", icon: ReceiptIndianRupee },
  { label: "Products & Details", href: "/accounts/products", icon: ShoppingBag },
  { label: "Expenses & Bills", href: "/accounts/expenses", icon: Wallet },
  { label: "Ledgers & Cashbox", href: "/accounts/ledgers", icon: BookOpenCheck },
  { label: "Excel Reports", href: "/accounts/reports", icon: FileSpreadsheet },
];

interface SearchResultItem {
  type: string;
  title: string;
  subtitle: string;
  href: string;
}

export function AppShell({
  user,
  panel,
  demoMode = false,
  children,
}: {
  user: SessionUser;
  panel: "admin" | "accounts";
  demoMode?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const isAdminPanel = panel === "admin";
  const isLight = !isAdminPanel; // Accounts Panel uses crisp White / Light Theme
  const navItems = isAdminPanel ? ADMIN_NAV : ACCOUNTS_NAV;

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data.results || []);
          setSearchOpen(true);
        }
      } catch {
        // silent
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    showToast("Signed out", "info");
    window.location.assign("/login");
  }

  const [switchingPanel, setSwitchingPanel] = useState(false);

  async function handleSwitchPanel() {
    const targetPanel = isAdminPanel ? "accounts" : "admin";
    if (user.role === "ADMIN" && !demoMode) {
      router.push(`/${targetPanel}`);
      return;
    }
    setSwitchingPanel(true);
    try {
      const targetRole = isAdminPanel ? "ACCOUNTANT" : "ADMIN";
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: targetRole }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || "Unable to switch panel", "error");
        setSwitchingPanel(false);
        return;
      }
      window.location.assign(`/${targetPanel}`);
    } catch {
      showToast("Network error while switching panel", "error");
      setSwitchingPanel(false);
    }
  }

  function handleResetDemo() {
    if (!window.confirm("Reset all demo data saved on this device back to default sample data?")) {
      return;
    }
    resetDemoData();
    showToast("Demo data reset", "info");
    window.location.reload();
  }

  const activeNavClass = isAdminPanel
    ? "bg-blue-500/10 text-blue-300 border-blue-500/30"
    : "bg-emerald-50 text-emerald-700 border-emerald-200";

  const activeIconClass = isAdminPanel ? "text-blue-400" : "text-emerald-600";

  const SidebarContent = (
    <div
      className={`flex h-full flex-col justify-between px-3.5 py-5 ${
        isLight ? "bg-white text-slate-900" : "bg-[#0B101B] text-slate-100"
      }`}
    >
      <div>
        {/* Brand */}
        <div className="mb-6 flex items-center justify-between px-2">
          <Link
            href={isAdminPanel ? "/admin" : "/accounts"}
            className="flex items-center gap-2.5"
          >
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                isLight
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-slate-800 bg-slate-900 text-slate-100"
              }`}
            >
              <CarFront className="h-4 w-4" />
            </div>
            <div>
              <div
                className={`text-sm font-semibold tracking-tight ${
                  isLight ? "text-slate-900" : "text-white"
                }`}
              >
                CarZone
              </div>
              <div className="text-[11px] text-slate-500">
                {isAdminPanel ? "Admin" : "Accounts & POS"}
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
            className={`rounded-lg p-1.5 lg:hidden ${
              isLight
                ? "text-slate-500 hover:text-slate-900"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isExactRoot =
              item.href === "/admin" || item.href === "/accounts";
            const active = isExactRoot
              ? pathname === item.href
              : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-[13px] font-medium transition-colors ${
                  active
                    ? activeNavClass
                    : isLight
                      ? "border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      : "border-transparent text-slate-400 hover:bg-slate-800/40 hover:text-slate-200"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active
                      ? activeIconClass
                      : isLight
                        ? "text-slate-400"
                        : "text-slate-500"
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Panel Switcher (only for ADMIN) & User Row */}
      <div
        className={`space-y-2.5 border-t pt-4 ${
          isLight ? "border-slate-200" : "border-slate-800/80"
        }`}
      >
        {demoMode && (
          <div
            className={`space-y-2 rounded-lg border px-3 py-2.5 text-[11px] leading-snug ${
              isLight
                ? "border-amber-200 bg-amber-50 text-amber-800"
                : "border-amber-500/30 bg-amber-500/10 text-amber-300"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">Demo Mode</span>
              <button
                type="button"
                onClick={handleResetDemo}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                  isLight
                    ? "border-amber-300 bg-white/80 text-amber-900 hover:bg-white"
                    : "border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                }`}
              >
                <RotateCcw className="h-2.5 w-2.5" />
                Reset
              </button>
            </div>
            <p className="text-[10px] opacity-85">
              Saved locally in this browser (session cookie + local storage).
            </p>
          </div>
        )}
        {(user.role === "ADMIN" || demoMode) && (
          demoMode ? (
            <button
              type="button"
              disabled={switchingPanel}
              onClick={handleSwitchPanel}
              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-60 ${
                isLight
                  ? "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
                  : "border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700 hover:text-white"
              }`}
            >
              <span>
                {switchingPanel
                  ? "Switching..."
                  : isAdminPanel
                    ? "Switch to Accounts"
                    : "Switch to Admin"}
              </span>
              <ArrowLeftRight className="h-3.5 w-3.5 text-slate-400" />
            </button>
          ) : (
            <Link
              href={isAdminPanel ? "/accounts" : "/admin"}
              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                isLight
                  ? "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
                  : "border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700 hover:text-white"
              }`}
            >
              <span>{isAdminPanel ? "Accounts Panel" : "Admin Panel"}</span>
              <ArrowLeftRight className="h-3.5 w-3.5 text-slate-400" />
            </Link>
          )
        )}

        <div
          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 ${
            isLight
              ? "border-slate-200 bg-slate-50"
              : "border-slate-800/70 bg-slate-900/40"
          }`}
        >
          <div className="min-w-0">
            <p
              className={`truncate text-xs font-medium ${
                isLight ? "text-slate-900" : "text-slate-200"
              }`}
            >
              {user.name}
            </p>
            <p className="truncate text-[11px] text-slate-500">{user.role}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign Out"
            aria-label="Sign Out"
            className={`rounded-md p-1.5 transition-colors ${
              isLight
                ? "text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                : "text-slate-400 hover:bg-slate-800 hover:text-rose-400"
            }`}
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <PanelThemeProvider theme={isLight ? "light" : "dark"}>
      <div
        className={`flex min-h-screen ${
          isLight
            ? "bg-[#F8FAFC] text-slate-900"
            : "bg-[#090D16] text-slate-100"
        }`}
      >
        {/* Desktop Sidebar */}
        <aside
          className={`no-print hidden w-60 shrink-0 border-r lg:block ${
            isLight ? "border-slate-200 bg-white" : "border-slate-800/80"
          }`}
        >
          <div className="sticky top-0 h-screen">{SidebarContent}</div>
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="no-print fixed inset-0 z-50 flex lg:hidden">
            <div
              className={`fixed inset-0 backdrop-blur-sm ${
                isLight ? "bg-slate-900/35" : "bg-slate-950/80"
              }`}
              onClick={() => setMobileOpen(false)}
            />
            <aside
              className={`relative z-10 h-full w-64 border-r ${
                isLight ? "border-slate-200" : "border-slate-800"
              }`}
            >
              {SidebarContent}
            </aside>
          </div>
        )}

        {/* Main Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header
            className={`no-print sticky top-0 z-30 border-b backdrop-blur-md ${
              isLight
                ? "border-slate-200 bg-white/95"
                : "border-slate-800/80 bg-[#090D16]/90"
            }`}
          >
            <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
              <div className="flex flex-1 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  aria-label="Open menu"
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border lg:hidden ${
                    isLight
                      ? "border-slate-200 text-slate-600 hover:text-slate-900"
                      : "border-slate-800 text-slate-300 hover:text-white"
                  }`}
                >
                  <Menu className="h-4 w-4" />
                </button>

                <div ref={searchBoxRef} className="relative w-full max-w-sm">
                  <Search
                    className={`pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${
                      isLight ? "text-slate-400" : "text-slate-500"
                    }`}
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onFocus={() => {
                      if (searchResults.length > 0) setSearchOpen(true);
                    }}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search vehicle, invoice, product..."
                    className={`h-9 w-full rounded-lg border pl-9 pr-3 text-xs focus:outline-none ${
                      isLight
                        ? "border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-emerald-500"
                        : "border-slate-800 bg-[#0F1623] text-slate-100 placeholder:text-slate-500 focus:border-slate-600"
                    }`}
                  />

                  {searchOpen && searchQuery.trim().length >= 2 && (
                    <div
                      className={`absolute left-0 right-0 top-10 z-40 overflow-hidden rounded-lg border shadow-xl ${
                        isLight
                          ? "border-slate-200 bg-white"
                          : "border-slate-800 bg-[#0F1623]"
                      }`}
                    >
                      {searchResults.length === 0 ? (
                        <div className="px-3.5 py-3 text-xs text-slate-500">
                          No matches found.
                        </div>
                      ) : (
                        <div
                          className={`divide-y ${
                            isLight ? "divide-slate-100" : "divide-slate-800/80"
                          }`}
                        >
                          {searchResults.map((item, idx) => (
                            <button
                              key={`${item.href}-${idx}`}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                setSearchQuery("");
                                router.push(item.href);
                              }}
                              className={`flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left ${
                                isLight
                                  ? "hover:bg-slate-50"
                                  : "hover:bg-slate-800/60"
                              }`}
                            >
                              <div className="min-w-0">
                                <p
                                  className={`truncate text-xs font-medium ${
                                    isLight ? "text-slate-900" : "text-white"
                                  }`}
                                >
                                  {item.title}
                                </p>
                                <p className="truncate text-[11px] text-slate-500">
                                  {item.subtitle}
                                </p>
                              </div>
                              <span className="shrink-0 text-[10px] font-medium text-slate-400">
                                {item.type}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {demoMode && (
                  <button
                    type="button"
                    disabled={switchingPanel}
                    onClick={handleSwitchPanel}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-60 ${
                      isLight
                        ? "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                        : "border-slate-700 bg-slate-900/70 text-slate-200 hover:bg-slate-800"
                    }`}
                    title={isAdminPanel ? "Switch to Accounts Panel" : "Switch to Admin Panel"}
                  >
                    <ArrowLeftRight className="h-3 w-3" />
                    <span>
                      {switchingPanel
                        ? "..."
                        : isAdminPanel
                          ? "Accounts"
                          : "Admin"}
                    </span>
                  </button>
                )}
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                    isLight
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : user.role === "ADMIN"
                        ? "border-blue-500/30 bg-blue-500/10 text-blue-300"
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isLight
                        ? "bg-emerald-500"
                        : user.role === "ADMIN"
                          ? "bg-blue-400"
                          : "bg-emerald-400"
                    }`}
                  />
                  {user.role}
                </span>
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
            {children}
          </main>
        </div>
      </div>
    </PanelThemeProvider>
  );
}
