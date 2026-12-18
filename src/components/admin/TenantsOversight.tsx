"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  RotateCcw,
  Search,
  ShieldOff,
  Users,
  X,
} from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import {
  resetTenantPasswordAdminAction,
  toggleTenantStatusAdminAction,
} from "@/app/actions/super-admin";
import type { AccountStatus } from "@/types/database";

export interface AdminTenantRow {
  id: string;
  full_name: string;
  phone: string | null;
  status: AccountStatus;
  is_active: boolean;
  created_at: string;
  unitCode: string | null;
  ownerName: string | null;
  ownerBusiness: string | null;
}

interface TenantsOversightProps {
  tenants: AdminTenantRow[];
}

export function TenantsOversight({ tenants }: TenantsOversightProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "suspended">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<AdminTenantRow | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  const filteredTenants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tenants.filter((t) => {
      const isSuspended = t.status !== "active" || !t.is_active;
      if (statusFilter === "active" && isSuspended) return false;
      if (statusFilter === "suspended" && !isSuspended) return false;
      if (!q) return true;
      return (
        t.full_name.toLowerCase().includes(q) ||
        (t.unitCode?.toLowerCase().includes(q) ?? false) ||
        (t.ownerName?.toLowerCase().includes(q) ?? false) ||
        (t.ownerBusiness?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [tenants, search, statusFilter]);

  function handleToggleStatus(tenant: AdminTenantRow) {
    setFeedback(null);
    setBusyId(tenant.id);
    const suspend = tenant.status === "active" && tenant.is_active;
    startTransition(async () => {
      showLoading(
        suspend ? "Suspending tenant…" : "Reactivating tenant…",
        "Updating tenant access and audit log"
      );
      try {
        const result = await toggleTenantStatusAdminAction({
          tenantId: tenant.id,
          suspend,
        });
        if (result.ok) {
          setFeedback({
            type: "success",
            text: result.message ?? "Tenant status updated.",
          });
        } else {
          setFeedback({ type: "error", text: result.error });
        }
      } finally {
        setBusyId(null);
        hideLoading();
      }
    });
  }

  function handlePasswordResetSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!resetTarget) return;
    setFeedback(null);
    setBusyId(resetTarget.id);
    startTransition(async () => {
      showLoading("Resetting password…", "Updating tenant access credentials");
      try {
        const result = await resetTenantPasswordAdminAction({
          tenantId: resetTarget.id,
          newPassword,
        });
        if (result.ok) {
          setFeedback({
            type: "success",
            text: result.message ?? "Tenant password reset.",
          });
          setResetTarget(null);
          setNewPassword("");
        } else {
          setFeedback({ type: "error", text: result.error });
        }
      } finally {
        setBusyId(null);
        hideLoading();
      }
    });
  }

  return (
    <div className="space-y-6">
      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-status-overdue-text/25 bg-status-overdue-bg text-status-overdue-text"
              : "border-status-paid-text/25 bg-status-paid-bg text-status-paid-text"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex gap-1.5 rounded-xl border border-border bg-white/75 p-1">
          {(["all", "active", "suspended"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                statusFilter === tab
                  ? "bg-[#1E2B3A] text-[#FFFFFF]"
                  : "text-muted hover:bg-canvas hover:text-ink"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-80">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tenant, unit, or managing owner..."
            className="h-10 w-full rounded-xl border border-[#CBD5DC] bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-muted/70 focus:border-[#158A82] focus:outline-none"
          />
        </div>
      </div>

      <div className="glass-card overflow-hidden rounded-2xl border-t-2 border-t-ink">
        {filteredTenants.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Users
              className="mx-auto h-8 w-8 text-muted/60"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-semibold text-ink">
              No tenants found
            </p>
            <p className="mt-1 text-xs text-muted">
              Try clearing your search or switching the status filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-canvas/50 text-[11px] font-semibold text-muted">
                  <th className="px-4 py-3">Tenant</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Managing Owner</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredTenants.map((tenant) => {
                  const isActive =
                    tenant.status === "active" && tenant.is_active;
                  const rowBusy = isPending && busyId === tenant.id;

                  return (
                    <tr
                      key={tenant.id}
                      className="transition-colors hover:bg-canvas/40"
                    >
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-ink">
                          {tenant.full_name}
                        </p>
                        {tenant.phone ? (
                          <p className="mt-0.5 font-mono text-[11px] text-muted tabular-nums">
                            {tenant.phone}
                          </p>
                        ) : null}
                      </td>

                      <td className="px-4 py-3.5 font-mono font-medium text-ink">
                        {tenant.unitCode ?? (
                          <span className="text-muted">Unassigned</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-medium text-ink">
                          {tenant.ownerName ?? "—"}
                        </p>
                        {tenant.ownerBusiness ? (
                          <p className="text-[11px] text-muted">
                            {tenant.ownerBusiness}
                          </p>
                        ) : null}
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            isActive
                              ? "bg-[#EDF7F6] text-[#0F6D67]"
                              : "bg-[#FEF2F2] text-[#B91C1C]"
                          }`}
                        >
                          {isActive ? "Active" : "Suspended"}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={rowBusy}
                            onClick={() => {
                              setResetTarget(tenant);
                              setNewPassword("");
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-[11px] font-medium text-ink hover:border-ink disabled:opacity-60"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            Reset Password
                          </button>

                          <button
                            type="button"
                            disabled={rowBusy}
                            aria-busy={rowBusy || undefined}
                            onClick={() => handleToggleStatus(tenant)}
                            className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                              isActive
                                ? "border border-status-overdue-text/30 bg-status-overdue-bg text-status-overdue-text hover:bg-status-overdue-text hover:text-white"
                                : "bg-[#0F6D67] text-white hover:bg-[#0B5550]"
                            }`}
                          >
                            {rowBusy ? (
                              <Spinner className="h-3.5 w-3.5" />
                            ) : isActive ? (
                              <ShieldOff className="h-3.5 w-3.5" />
                            ) : (
                              <RotateCcw className="h-3.5 w-3.5" />
                            )}
                            {rowBusy
                              ? isActive
                                ? "Suspending…"
                                : "Reactivating…"
                              : isActive
                                ? "Suspend"
                                : "Reactivate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Password Reset Modal */}
      {resetTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-tenant-pw-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E2B3A]/55 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-border bg-[#1E2B3A] px-5 py-4 text-[#FFFFFF]">
              <div>
                <p className="font-mono text-[10px] tracking-wider text-[#9EB0C0] uppercase">
                  Super Admin Action
                </p>
                <h3
                  id="reset-tenant-pw-title"
                  className="mt-0.5 text-base font-semibold"
                >
                  Reset Password — {resetTarget.full_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#FFFFFF]/70 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handlePasswordResetSubmit} className="space-y-4 p-5">
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-reset-tenant-password"
                  className="block text-xs font-semibold text-ink"
                >
                  New Space Access Password
                </label>
                <input
                  id="admin-reset-tenant-password"
                  type="text"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter unique password (min 8 chars)"
                  className="h-11 w-full rounded-xl border border-[#CBD5DC] bg-surface px-3.5 font-mono text-sm text-ink focus:border-[#158A82] focus:outline-none"
                />
                <p className="text-[11px] text-muted">
                  This action will be recorded in the platform audit log.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="h-10 rounded-xl border border-border px-4 text-xs font-semibold text-ink hover:bg-canvas"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  aria-busy={isPending || undefined}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#158A82] px-4 text-xs font-semibold text-white hover:bg-[#0F6D67] disabled:opacity-60"
                >
                  {isPending ? <Spinner className="h-3.5 w-3.5" /> : null}
                  {isPending ? "Updating…" : "Update Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
