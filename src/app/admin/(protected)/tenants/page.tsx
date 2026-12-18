import { Suspense } from "react";
import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { requireAdmin } from "@/lib/auth/require-admin";
import {
  TenantsOversight,
  type AdminTenantRow,
} from "@/components/admin/TenantsOversight";

export const metadata: Metadata = {
  title: "Tenant Oversight — RentCue Super Admin",
  description:
    "Platform-wide tenant directory with account moderation and password resets.",
};

async function TenantsContent() {
  const { supabase } = await requireAdmin();

  const [tenantsRes, ownersRes, unitsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, phone, status, is_active, owner_id, created_at")
      .eq("role", "tenant")
      .order("created_at", { ascending: false }),
    supabase
      .from("profiles")
      .select("id, full_name, business_name")
      .eq("role", "owner"),
    supabase
      .from("units")
      .select("id, unit_code, rentee_id")
      .not("rentee_id", "is", null),
  ]);

  if (tenantsRes.error || ownersRes.error || unitsRes.error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg p-5 text-sm text-status-overdue-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Unable to load tenant directory</p>
          <p className="mt-1 text-xs">
            {tenantsRes.error?.message ??
              ownersRes.error?.message ??
              unitsRes.error?.message ??
              "Database query failed."}
          </p>
        </div>
      </div>
    );
  }

  const ownerMap = new Map(
    (ownersRes.data ?? []).map((o) => [
      o.id,
      { name: o.full_name, business: o.business_name },
    ])
  );

  const unitByTenant = new Map<string, string>();
  for (const unit of unitsRes.data ?? []) {
    if (unit.rentee_id) {
      unitByTenant.set(unit.rentee_id, unit.unit_code);
    }
  }

  const tenants: AdminTenantRow[] = (tenantsRes.data ?? []).map((t) => {
    const ownerInfo = t.owner_id ? ownerMap.get(t.owner_id) : null;
    return {
      id: t.id,
      full_name: t.full_name,
      phone: t.phone,
      status: t.status,
      is_active: t.is_active,
      created_at: t.created_at,
      unitCode: unitByTenant.get(t.id) ?? null,
      ownerName: ownerInfo?.name ?? null,
      ownerBusiness: ownerInfo?.business ?? null,
    };
  });

  return <TenantsOversight tenants={tenants} />;
}

export default function AdminTenantsPage() {
  return (
    <div className="space-y-8">
      <header className="border-b border-border pb-6">
        <p className="eyebrow">Tenant Oversight</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          Platform tenant directory
        </h1>
        <p className="mt-1 text-sm text-muted">
          Search tenants across all property owners, suspend or reactivate
          portal access, or trigger password resets.
        </p>
      </header>

      <Suspense
        fallback={
          <div className="h-64 rounded-2xl border border-border bg-surface" />
        }
      >
        <TenantsContent />
      </Suspense>
    </div>
  );
}
