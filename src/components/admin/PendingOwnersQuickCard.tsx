"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock,
  X,
} from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import { updateOwnerStatusAction } from "@/app/actions/super-admin";

export interface PendingOwnerRow {
  id: string;
  full_name: string;
  business_name: string | null;
  email: string;
  created_at: string;
}

interface PendingOwnersQuickCardProps {
  pendingOwners: PendingOwnerRow[];
}

export function PendingOwnersQuickCard({
  pendingOwners,
}: PendingOwnersQuickCardProps) {
  const [busyAction, setBusyAction] = useState<{
    id: string;
    action: "approve" | "reject";
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  if (pendingOwners.length === 0) {
    return null;
  }

  function handleAction(ownerId: string, action: "approve" | "reject") {
    setError(null);
    setBusyAction({ id: ownerId, action });
    startTransition(async () => {
      showLoading(
        action === "approve" ? "Approving owner…" : "Rejecting application…",
        "Updating account status and audit log"
      );
      try {
        const result = await updateOwnerStatusAction({ ownerId, action });
        if (!result.ok) {
          setError(result.error);
        }
      } finally {
        setBusyAction(null);
        hideLoading();
      }
    });
  }

  return (
    <section
      aria-labelledby="pending-approvals-heading"
      className="glass-card overflow-hidden rounded-2xl border-l-[4px] border-l-[#158A82]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-status-pending-bg text-status-pending-text">
            <Clock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="pending-approvals-heading"
              className="text-base font-semibold text-ink"
            >
              Pending Owner Approvals{" "}
              <span className="ml-1 inline-flex rounded-full bg-[#158A82] px-2 py-0.5 font-mono text-[11px] font-semibold text-white tabular-nums">
                {pendingOwners.length}
              </span>
            </h2>
            <p className="text-xs text-muted">
              Review newly registered property owners awaiting workspace access.
            </p>
          </div>
        </div>

        <Link
          href="/admin/owners?tab=pending"
          className="inline-flex items-center gap-1 text-xs font-medium text-accent underline decoration-accent/30 underline-offset-4 hover:decoration-accent"
        >
          Manage all owners
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 border-b border-status-overdue-text/20 bg-status-overdue-bg px-5 py-2.5 text-xs text-status-overdue-text"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="divide-y divide-border">
        {pendingOwners.slice(0, 5).map((owner) => {
          const rowBusy = isPending && busyAction?.id === owner.id;
          const approving = rowBusy && busyAction?.action === "approve";
          const rejecting = rowBusy && busyAction?.action === "reject";
          return (
            <div
              key={owner.id}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">
                  {owner.full_name}
                  {owner.business_name ? (
                    <span className="font-normal text-muted">
                      {" "}
                      · {owner.business_name}
                    </span>
                  ) : null}
                </p>
                <p className="mt-0.5 font-mono text-xs text-muted tabular-nums">
                  {owner.email} · Registered{" "}
                  {owner.created_at.slice(0, 10)}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={rowBusy}
                  aria-busy={approving || undefined}
                  onClick={() => handleAction(owner.id, "approve")}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F6D67] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#0B5550] disabled:opacity-60"
                >
                  {approving ? (
                    <Spinner className="h-3.5 w-3.5" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  {approving ? "Approving…" : "Approve"}
                </button>
                <button
                  type="button"
                  disabled={rowBusy}
                  aria-busy={rejecting || undefined}
                  onClick={() => handleAction(owner.id, "reject")}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-status-overdue-text/30 bg-status-overdue-bg px-3 text-xs font-semibold text-status-overdue-text transition-colors hover:bg-status-overdue-text hover:text-white disabled:opacity-60"
                >
                  {rejecting ? (
                    <Spinner className="h-3.5 w-3.5" />
                  ) : (
                    <X className="h-3.5 w-3.5" />
                  )}
                  {rejecting ? "Rejecting…" : "Reject"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
