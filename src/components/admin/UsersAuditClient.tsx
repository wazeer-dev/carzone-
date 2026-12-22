"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  KeyRound,
  Plus,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDateTime } from "@/lib/format";

interface UserDTO {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

interface AuditLogDTO {
  id: string;
  userName: string;
  userRole: string;
  action: string;
  entityType: string;
  details: string;
  createdAt: string;
}

export function UsersAuditClient() {
  const { showToast } = useToast();
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [logs, setLogs] = useState<AuditLogDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [logSearch, setLogSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("ALL");

  // Create Accountant Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<UserDTO | null>(null);
  const [newPassword, setNewPassword] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setUsers(json.users || []);
        setLogs(json.auditLogs || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((l) => {
      if (entityFilter !== "ALL" && l.entityType !== entityFilter) return false;
      if (q) {
        const hay = `${l.userName} ${l.action} ${l.entityType} ${l.details}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, logSearch, entityFilter]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          password,
          role: "ACCOUNTANT",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to create account", "error");
        return;
      }
      showToast(`Created Accountant account for ${data.user.name}`, "success");
      setCreateOpen(false);
      setName("");
      setEmail("");
      setPhone("");
      setPassword("");
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleUserStatus(user: UserDTO) {
    const res = await fetch(`/api/admin/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !user.isActive }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Unable to update status", "error");
      return;
    }
    showToast(
      `${user.name} is now ${data.user.isActive ? "Active" : "Suspended"}`,
      "info"
    );
    await loadData();
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/users/${resetTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to reset password", "error");
        return;
      }
      showToast(`Password reset for ${resetTarget.name}`, "success");
      setResetTarget(null);
      setNewPassword("");
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            User &amp; Accounts Management
          </h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Provision Accountant credentials, manage access, and inspect real-time audit trails
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white shadow-glow transition-colors hover:bg-blue-500"
        >
          <UserPlus className="h-4 w-4" />
          Add Accountant Login
        </button>
      </div>

      {/* Role Accounts Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0F1623]">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-blue-400" />
            <h2 className="text-sm font-semibold text-white">
              Authorized Panel Users ({users.length})
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Modular Role Access: ADMIN &amp; ACCOUNTANT
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/60 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="px-5 py-3">User</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Phone</th>
                <th className="px-5 py-3">Last Login</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading && users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-xs text-slate-400">
                    Loading user accounts...
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-800/35">
                    <td className="px-5 py-3.5">
                      <p className="text-xs font-semibold text-white">{u.name}</p>
                      <p className="font-mono text-[11px] text-slate-400">{u.email}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          u.role === "ADMIN"
                            ? "border-blue-500/40 bg-blue-500/15 text-blue-300"
                            : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-300">
                      {u.phone || "—"}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-400">
                      {formatDateTime(u.lastLoginAt)}
                    </td>
                    <td className="px-5 py-3.5">
                      {u.isActive ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                          <UserCheck className="h-3 w-3" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-medium text-rose-300">
                          <UserX className="h-3 w-3" /> Suspended
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setNewPassword("");
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-blue-500/50 hover:text-white"
                        >
                          <KeyRound className="h-3 w-3" /> Reset Password
                        </button>
                        {u.role !== "ADMIN" && (
                          <button
                            type="button"
                            onClick={() => toggleUserStatus(u)}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                              u.isActive
                                ? "border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                            }`}
                          >
                            {u.isActive ? "Suspend" : "Activate"}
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

      {/* Activity & Audit Log */}
      <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0F1623]">
        <div className="flex flex-col gap-3 border-b border-slate-800 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-blue-400" />
            <h2 className="text-sm font-semibold text-white">
              Activity &amp; Security Audit Logs
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Search user, action, details..."
              className="h-9 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="h-9 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">All Modules</option>
              <option value="User">Users &amp; Auth</option>
              <option value="WorkJob">Work Pipeline</option>
              <option value="Product">Inventory</option>
              <option value="Invoice">GST Invoices</option>
              <option value="Expense">Expenses</option>
              <option value="LedgerEntry">Ledgers</option>
              <option value="Report">Excel Reports</option>
            </select>
          </div>
        </div>

        <div className="max-h-[440px] overflow-y-auto divide-y divide-slate-800/60">
          {filteredLogs.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No audit events match your filter.
            </div>
          ) : (
            filteredLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col justify-between gap-2 px-5 py-3 hover:bg-slate-800/30 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-semibold text-blue-300">
                      {log.action}
                    </span>
                    <span className="text-xs font-semibold text-white">
                      {log.userName}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      ({log.userRole} · {log.entityType})
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">{log.details}</p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-slate-500">
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Create Accountant Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Accountant Login"
        subtitle="Grants access strictly to the Accounts & GST Panel (/accounts)"
        maxWidth="md"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Priya Nair"
              className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Email Address *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="priya.accounts@carzonepro.in"
              className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Phone Number
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98470 00000"
              className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Initial Password *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="h-10 rounded-xl border border-slate-700 px-4 text-xs font-semibold text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {submitting ? "Creating..." : "Create Accountant"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={`Reset Password — ${resetTarget?.name ?? ""}`}
        subtitle={resetTarget?.email}
        maxWidth="md"
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              New Password (min 6 characters) *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password"
              className="h-10 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              className="h-10 rounded-xl border border-slate-700 px-4 text-xs font-semibold text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
            >
              {submitting ? "Updating..." : "Update Password"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

