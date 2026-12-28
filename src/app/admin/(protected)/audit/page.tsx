import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AlertCircle, ChevronLeft, ChevronRight, ClipboardList } from "lucide-react";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = {
  title: "Audit Log — RentCue Super Admin",
  description: "Read-only history of administrative and moderation actions.",
};

const PAGE_SIZE = 20;

const ACTION_LABELS: Record<string, string> = {
  owner_approve: "Approved Owner",
  owner_reject: "Rejected Owner",
  owner_suspend: "Suspended Owner",
  owner_reactivate: "Reactivated Owner",
  tenant_suspended: "Suspended Tenant",
  tenant_reactivated: "Reactivated Tenant",
  tenant_password_reset: "Reset Tenant Password",
  system_settings_updated: "Updated System Settings",
  announcement_created: "Published Announcement",
  announcement_deleted: "Deleted Announcement",
  support_ticket_status_updated: "Updated Support Ticket",
};

async function AuditLogContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ supabase }, params] = await Promise.all([
    requireAdmin(),
    searchParams,
  ]);

  const rawPage = Array.isArray(params.page) ? params.page[0] : params.page;
  const page = Math.max(1, Number.parseInt(rawPage ?? "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const [logsRes, actorsRes] = await Promise.all([
    supabase
      .from("audit_logs")
      .select("id, actor_id, action, target_type, target_id, metadata, created_at", {
        count: "exact",
      })
      .order("created_at", { ascending: false })
      .range(from, to),
    supabase.from("profiles").select("id, full_name, email").eq("role", "admin"),
  ]);

  if (logsRes.error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg p-5 text-sm text-status-overdue-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Unable to load audit logs</p>
          <p className="mt-1 text-xs">{logsRes.error.message}</p>
        </div>
      </div>
    );
  }

  const actorMap = new Map(
    (actorsRes.data ?? []).map((a) => [a.id, a.full_name || a.email])
  );

  const rows = logsRes.data ?? [];
  const totalCount = logsRes.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div className="glass-card overflow-hidden rounded-2xl border-t-2 border-t-ink">
        {rows.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <ClipboardList
              className="mx-auto h-8 w-8 text-muted/60"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-semibold text-ink">
              No audit events recorded yet
            </p>
            <p className="mt-1 text-xs text-muted">
              Owner approvals, suspensions, password resets, and platform
              setting updates will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-canvas/50 text-[11px] font-semibold text-muted">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Admin Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((log) => {
                  const meta = (log.metadata ?? {}) as Record<string, unknown>;
                  const targetName =
                    typeof meta.owner_name === "string"
                      ? meta.owner_name
                      : typeof meta.tenant_name === "string"
                        ? meta.tenant_name
                        : log.target_id ?? "—";

                  return (
                    <tr
                      key={log.id}
                      className="transition-colors hover:bg-canvas/40"
                    >
                      <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap text-muted tabular-nums">
                        {new Date(log.created_at).toLocaleString("en-PH")}
                      </td>
                      <td className="px-4 py-3 font-medium text-ink">
                        {log.actor_id
                          ? (actorMap.get(log.actor_id) ?? log.actor_id.slice(0, 8))
                          : "System"}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-md border border-border bg-canvas px-2 py-0.5 font-mono text-[10px] font-semibold text-ink">
                          {ACTION_LABELS[log.action] ?? log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-ink">
                          {targetName}
                        </span>
                        <span className="ml-1.5 font-mono text-[10px] text-muted uppercase">
                          ({log.target_type})
                        </span>
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 font-mono text-[11px] text-muted">
                        {Object.keys(meta).length > 0
                          ? JSON.stringify(meta)
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination Controls */}
      <div className="flex items-center justify-between text-xs text-muted">
        <p className="font-mono tabular-nums">
          Page {page} of {totalPages} · {totalCount} total event
          {totalCount === 1 ? "" : "s"}
        </p>

        <div className="flex items-center gap-2">
          {page > 1 ? (
            <Link
              href={`/admin/audit?page=${page - 1}`}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-3 font-medium text-ink hover:border-ink"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </Link>
          ) : (
            <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-border/60 bg-canvas px-3 text-muted/60">
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </span>
          )}

          {page < totalPages ? (
            <Link
              href={`/admin/audit?page=${page + 1}`}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-3 font-medium text-ink hover:border-ink"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-border/60 bg-canvas px-3 text-muted/60">
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AdminAuditPage({
  searchParams,
}: PageProps<"/admin/audit">) {
  return (
    <div className="space-y-8">
      <header className="border-b border-border pb-6">
        <p className="eyebrow">Governance Trail</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          Audit log
        </h1>
        <p className="mt-1 text-sm text-muted">
          Read-only chronological record of platform administration and
          moderation actions.
        </p>
      </header>

      <Suspense
        fallback={
          <div className="h-64 rounded-2xl border border-border bg-surface" />
        }
      >
        <AuditLogContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
