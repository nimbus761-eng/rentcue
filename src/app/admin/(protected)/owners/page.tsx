import { Suspense } from "react";
import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { requireAdmin } from "@/lib/auth/require-admin";
import {
  OwnersManager,
  type AdminOwnerSummary,
} from "@/components/admin/OwnersManager";

export const metadata: Metadata = {
  title: "Owners & Approvals — RentCue Super Admin",
  description:
    "Approve, reject, suspend, or reactivate RentCue property owner accounts.",
};

async function OwnersContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ supabase }, params] = await Promise.all([
    requireAdmin(),
    searchParams,
  ]);

  const rawTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const initialTab =
    rawTab === "pending" ||
    rawTab === "active" ||
    rawTab === "suspended" ||
    rawTab === "all"
      ? rawTab
      : "all";

  const [ownersRes, unitsRes, tenantsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, full_name, business_name, email, phone, status, is_active, created_at, approved_at"
      )
      .eq("role", "owner")
      .order("created_at", { ascending: false }),
    supabase.from("units").select("id, owner_id"),
    supabase
      .from("profiles")
      .select("id, owner_id")
      .eq("role", "tenant"),
  ]);

  if (ownersRes.error || unitsRes.error || tenantsRes.error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg p-5 text-sm text-status-overdue-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Unable to load property owners</p>
          <p className="mt-1 text-xs">
            {ownersRes.error?.message ??
              unitsRes.error?.message ??
              tenantsRes.error?.message ??
              "Database query failed."}
          </p>
        </div>
      </div>
    );
  }

  const unitCounts = new Map<string, number>();
  for (const unit of unitsRes.data ?? []) {
    unitCounts.set(unit.owner_id, (unitCounts.get(unit.owner_id) ?? 0) + 1);
  }

  const tenantCounts = new Map<string, number>();
  for (const tenant of tenantsRes.data ?? []) {
    if (tenant.owner_id) {
      tenantCounts.set(
        tenant.owner_id,
        (tenantCounts.get(tenant.owner_id) ?? 0) + 1
      );
    }
  }

  const owners: AdminOwnerSummary[] = (ownersRes.data ?? []).map((owner) => ({
    ...owner,
    unitCount: unitCounts.get(owner.id) ?? 0,
    tenantCount: tenantCounts.get(owner.id) ?? 0,
  }));

  return <OwnersManager owners={owners} initialTab={initialTab} />;
}

export default function AdminOwnersPage({
  searchParams,
}: PageProps<"/admin/owners">) {
  return (
    <div className="space-y-8">
      <header className="border-b border-border pb-6">
        <p className="eyebrow">Owner Management</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          Property owners &amp; approvals
        </h1>
        <p className="mt-1 text-sm text-muted">
          Review pending owner registrations, inspect portfolio counts, and
          moderate workspace access.
        </p>
      </header>

      <Suspense
        fallback={
          <div className="h-64 rounded-2xl border border-border bg-surface" />
        }
      >
        <OwnersContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
