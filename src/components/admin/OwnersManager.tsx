"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertCircle,
  Ban,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  RotateCcw,
  Search,
  ShieldOff,
  X,
} from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import { updateOwnerStatusAction } from "@/app/actions/super-admin";
import type { AccountStatus } from "@/types/database";

export interface AdminOwnerSummary {
  id: string;
  full_name: string;
  business_name: string | null;
  email: string;
  phone: string | null;
  status: AccountStatus;
  is_active: boolean;
  created_at: string;
  approved_at: string | null;
  unitCount: number;
  tenantCount: number;
}

type OwnerTab = "all" | "pending" | "active" | "suspended";

interface OwnersManagerProps {
  owners: AdminOwnerSummary[];
  initialTab?: OwnerTab;
}

const STATUS_BADGE: Record<AccountStatus, { label: string; className: string }> = {
  pending: {
    label: "Pending",
    className: "bg-[#FFFBEB] text-[#B45309]",
  },
  active: {
    label: "Active",
    className: "bg-[#EDF7F6] text-[#0F6D67]",
  },
  suspended: {
    label: "Suspended",
    className: "bg-[#FEF2F2] text-[#B91C1C]",
  },
  rejected: {
    label: "Rejected",
    className: "bg-[#EEF2F5] text-[#4B5D6B]",
  },
};

export function OwnersManager({
  owners,
  initialTab = "all",
}: OwnersManagerProps) {
  const [activeTab, setActiveTab] = useState<OwnerTab>(initialTab);
  const [search, setSearch] = useState("");
  const [selectedOwner, setSelectedOwner] = useState<AdminOwnerSummary | null>(
    null
  );
  const [busyAction, setBusyAction] = useState<{
    id: string;
    action: "approve" | "reject" | "suspend" | "reactivate";
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  const counts = useMemo(() => {
    return {
      all: owners.length,
      pending: owners.filter((o) => o.status === "pending").length,
      active: owners.filter((o) => o.status === "active").length,
      suspended: owners.filter((o) => o.status === "suspended").length,
    };
  }, [owners]);

  const filteredOwners = useMemo(() => {
    const q = search.trim().toLowerCase();
    return owners.filter((owner) => {
      if (activeTab !== "all" && owner.status !== activeTab) {
        return false;
      }
      if (!q) return true;
      return (
        owner.full_name.toLowerCase().includes(q) ||
        owner.email.toLowerCase().includes(q) ||
        (owner.business_name?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [owners, activeTab, search]);

  function handleStatusAction(
    ownerId: string,
    action: "approve" | "reject" | "suspend" | "reactivate"
  ) {
    setFeedback(null);
    setBusyAction({ id: ownerId, action });
    const messageMap = {
      approve: "Approving owner…",
      reject: "Rejecting application…",
      suspend: "Suspending owner…",
      reactivate: "Reactivating owner…",
    } as const;
    startTransition(async () => {
      showLoading(messageMap[action], "Updating account status and audit log");
      try {
        const result = await updateOwnerStatusAction({ ownerId, action });
        if (result.ok) {
          setFeedback({
            type: "success",
            text: result.message ?? "Owner status updated.",
          });
          if (selectedOwner?.id === ownerId) {
            setSelectedOwner(null);
          }
        } else {
          setFeedback({ type: "error", text: result.error });
        }
      } finally {
        setBusyAction(null);
        hideLoading();
      }
    });
  }

  const tabs: { id: OwnerTab; label: string; count: number }[] = [
    { id: "pending", label: "Pending", count: counts.pending },
    { id: "active", label: "Active", count: counts.active },
    { id: "suspended", label: "Suspended", count: counts.suspended },
    { id: "all", label: "All", count: counts.all },
  ];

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

      {/* Filter Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Filter owners by status"
          className="inline-flex flex-wrap gap-1.5 rounded-xl border border-border bg-white/75 p-1"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[#1E2B3A] text-[#FFFFFF]"
                    : "text-muted hover:bg-canvas hover:text-ink"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                    active
                      ? "bg-white/15 text-[#FFFFFF]"
                      : "bg-border/60 text-ink"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search owner, business, email..."
            className="h-10 w-full rounded-xl border border-[#CBD5DC] bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-muted/70 focus:border-[#158A82] focus:outline-none"
          />
        </div>
      </div>

      {/* Owners Table */}
      <div className="glass-card overflow-hidden rounded-2xl border-t-2 border-t-ink">
        {filteredOwners.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Building2
              className="mx-auto h-8 w-8 text-muted/60"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-semibold text-ink">
              No property owners match this filter
            </p>
            <p className="mt-1 text-xs text-muted">
              Switch tabs or clear your search query to see other accounts.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-canvas/50 text-[11px] font-semibold text-muted">
                  <th className="px-4 py-3">Owner &amp; Property</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Units</th>
                  <th className="px-4 py-3 text-right">Tenants</th>
                  <th className="px-4 py-3">Registered</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredOwners.map((owner) => {
                  const badge = STATUS_BADGE[owner.status];
                  const rowBusy = isPending && busyAction?.id === owner.id;
                  const activeAction = rowBusy ? busyAction?.action : null;

                  return (
                    <tr
                      key={owner.id}
                      className="transition-colors hover:bg-canvas/40"
                    >
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-ink">
                          {owner.full_name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {owner.business_name
                            ? `${owner.business_name} · `
                            : ""}
                          <span className="font-mono">{owner.email}</span>
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-right font-mono font-semibold text-ink tabular-nums">
                        {owner.unitCount}
                      </td>

                      <td className="px-4 py-3.5 text-right font-mono font-semibold text-ink tabular-nums">
                        {owner.tenantCount}
                      </td>

                      <td className="px-4 py-3.5 font-mono text-muted tabular-nums">
                        {owner.created_at.slice(0, 10)}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedOwner(owner)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-[11px] font-medium text-ink hover:border-ink"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Details
                          </button>

                          {owner.status === "pending" ? (
                            <>
                              <button
                                type="button"
                                disabled={rowBusy}
                                aria-busy={activeAction === "approve" || undefined}
                                onClick={() =>
                                  handleStatusAction(owner.id, "approve")
                                }
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0F6D67] px-2.5 text-[11px] font-semibold text-white hover:bg-[#0B5550] disabled:opacity-60"
                              >
                                {activeAction === "approve" ? (
                                  <Spinner className="h-3.5 w-3.5" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                                {activeAction === "approve"
                                  ? "Approving…"
                                  : "Approve"}
                              </button>
                              <button
                                type="button"
                                disabled={rowBusy}
                                aria-busy={activeAction === "reject" || undefined}
                                onClick={() =>
                                  handleStatusAction(owner.id, "reject")
                                }
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-status-overdue-text/30 bg-status-overdue-bg px-2.5 text-[11px] font-semibold text-status-overdue-text hover:bg-status-overdue-text hover:text-white disabled:opacity-60"
                              >
                                {activeAction === "reject" ? (
                                  <Spinner className="h-3.5 w-3.5" />
                                ) : (
                                  <Ban className="h-3.5 w-3.5" />
                                )}
                                {activeAction === "reject"
                                  ? "Rejecting…"
                                  : "Reject"}
                              </button>
                            </>
                          ) : null}

                          {owner.status === "active" ? (
                            <button
                              type="button"
                              disabled={rowBusy}
                              aria-busy={activeAction === "suspend" || undefined}
                              onClick={() =>
                                handleStatusAction(owner.id, "suspend")
                              }
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-status-overdue-text/30 bg-status-overdue-bg px-2.5 text-[11px] font-semibold text-status-overdue-text hover:bg-status-overdue-text hover:text-white disabled:opacity-60"
                            >
                              {activeAction === "suspend" ? (
                                <Spinner className="h-3.5 w-3.5" />
                              ) : (
                                <ShieldOff className="h-3.5 w-3.5" />
                              )}
                              {activeAction === "suspend"
                                ? "Suspending…"
                                : "Suspend"}
                            </button>
                          ) : null}

                          {owner.status === "suspended" ||
                          owner.status === "rejected" ? (
                            <button
                              type="button"
                              disabled={rowBusy}
                              aria-busy={
                                activeAction === "reactivate" || undefined
                              }
                              onClick={() =>
                                handleStatusAction(owner.id, "reactivate")
                              }
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0F6D67] px-2.5 text-[11px] font-semibold text-white hover:bg-[#0B5550] disabled:opacity-60"
                            >
                              {activeAction === "reactivate" ? (
                                <Spinner className="h-3.5 w-3.5" />
                              ) : (
                                <RotateCcw className="h-3.5 w-3.5" />
                              )}
                              {activeAction === "reactivate"
                                ? "Reactivating…"
                                : "Reactivate"}
                            </button>
                          ) : null}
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

      {/* Owner Detail Modal */}
      {selectedOwner ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="owner-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E2B3A]/55 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-border bg-[#1E2B3A] px-5 py-4 text-[#FFFFFF]">
              <div>
                <p className="font-mono text-[10px] tracking-wider text-[#9EB0C0] uppercase">
                  Owner Account Detail
                </p>
                <h3
                  id="owner-detail-title"
                  className="mt-0.5 text-base font-semibold"
                >
                  {selectedOwner.full_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOwner(null)}
                aria-label="Close detail dialog"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#FFFFFF]/70 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-border bg-canvas/60 p-3">
                  <p className="text-[11px] text-muted">Managed Units</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-ink tabular-nums">
                    {selectedOwner.unitCount}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-canvas/60 p-3">
                  <p className="text-[11px] text-muted">Managed Tenants</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-ink tabular-nums">
                    {selectedOwner.tenantCount}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-border rounded-xl border border-border px-3.5">
                <div className="flex justify-between gap-2 py-2.5">
                  <span className="text-muted">Property / Business</span>
                  <span className="font-medium text-ink">
                    {selectedOwner.business_name || "—"}
                  </span>
                </div>
                <div className="flex justify-between gap-2 py-2.5">
                  <span className="text-muted">Email</span>
                  <span className="font-mono text-ink">
                    {selectedOwner.email}
                  </span>
                </div>
                <div className="flex justify-between gap-2 py-2.5">
                  <span className="text-muted">Status</span>
                  <span className="font-mono font-semibold uppercase text-ink">
                    {selectedOwner.status}
                  </span>
                </div>
                <div className="flex justify-between gap-2 py-2.5">
                  <span className="text-muted">Created Date</span>
                  <span className="font-mono text-ink tabular-nums">
                    {selectedOwner.created_at.slice(0, 10)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 py-2.5">
                  <span className="text-muted">Approved Date</span>
                  <span className="font-mono text-ink tabular-nums">
                    {selectedOwner.approved_at
                      ? selectedOwner.approved_at.slice(0, 10)
                      : "—"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
