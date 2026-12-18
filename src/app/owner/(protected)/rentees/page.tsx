import { Suspense } from "react";
import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { requireOwner } from "@/lib/auth/require-owner";
import { getLatestPowerRate } from "@/app/actions/rates";
import { RenteesSection } from "@/components/admin/rentees-section";
import { UnitsSection } from "@/components/admin/units-section";
import type { RenteeSummary, UnitWithDetails } from "@/components/admin/types";

export const metadata: Metadata = {
  title: "Units & Tenants — RentCue Owner",
  description:
    "Manage rental units, recurring monthly charges, and tenant portal credentials.",
};

async function UnitsAndTenantsContent() {
  const { supabase, user } = await requireOwner();

  const [unitsResponse, renteesResponse, latestRate] = await Promise.all([
    supabase
      .from("units")
      .select(
        `
        id,
        owner_id,
        unit_code,
        rentee_id,
        base_monthly_rent,
        default_kwh_rate,
        last_electric_reading,
        last_electric_reading_date,
        rent_due_day,
        rent_billing_mode,
        prepaid_rent_held,
        security_deposit_held,
        created_at,
        rentee:profiles!units_rentee_id_fkey (
          id,
          full_name,
          email,
          phone,
          is_active,
          created_at
        ),
        unit_recurring_charges (
          id,
          unit_id,
          label,
          amount,
          is_active,
          due_day,
          billing_mode
        )
      `
      )
      .eq("owner_id", user.id)
      .order("unit_code", { ascending: true }),
    supabase
      .from("profiles")
      .select("id, full_name, email, phone, is_active, created_at")
      .eq("role", "tenant")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false }),
    getLatestPowerRate(user.id),
  ]);

  if (unitsResponse.error || renteesResponse.error) {
    console.error("[owner/rentees] Failed to load units or tenants:", {
      unitsError: unitsResponse.error?.message,
      renteesError: renteesResponse.error?.message,
    });

    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg p-5 text-sm text-status-overdue-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Unable to load Units &amp; Tenants</p>
          <p className="mt-1 text-xs">
            {unitsResponse.error?.message ??
              renteesResponse.error?.message ??
              "Database query failed."}
          </p>
        </div>
      </div>
    );
  }

  const rentees: RenteeSummary[] = renteesResponse.data ?? [];

  const units: UnitWithDetails[] = (unitsResponse.data ?? []).map((row) => {
    const rawRentee = Array.isArray(row.rentee) ? row.rentee[0] : row.rentee;
    const sortedCharges = [...(row.unit_recurring_charges ?? [])].sort((a, b) =>
      a.label.localeCompare(b.label)
    );

    return {
      id: row.id,
      owner_id: row.owner_id,
      unit_code: row.unit_code,
      rentee_id: row.rentee_id,
      base_monthly_rent: Number(row.base_monthly_rent),
      default_kwh_rate:
        row.default_kwh_rate !== null ? Number(row.default_kwh_rate) : null,
      last_electric_reading: Number(row.last_electric_reading),
      last_electric_reading_date: row.last_electric_reading_date ?? null,
      rent_due_day: row.rent_due_day ?? null,
      rent_billing_mode: row.rent_billing_mode ?? "prepaid",
      prepaid_rent_held: Number(row.prepaid_rent_held ?? 0),
      security_deposit_held: Number(row.security_deposit_held ?? 0),
      created_at: row.created_at,
      rentee: rawRentee ?? null,
      unit_recurring_charges: sortedCharges.map((c) => ({
        ...c,
        amount: Number(c.amount),
        due_day: c.due_day ?? null,
        billing_mode: c.billing_mode ?? "postpaid",
      })),
    };
  });

  return (
    <div className="space-y-12">
      <UnitsSection
        units={units}
        rentees={rentees}
        latestGlobalRate={latestRate.ratePerKwh}
      />
      <hr className="border-border" />
      <RenteesSection rentees={rentees} units={units} />
    </div>
  );
}

function UnitsAndTenantsSkeleton() {
  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-20 rounded-xl border border-border bg-surface p-4"
          >
            <div className="h-3 w-20 rounded bg-border/60" />
            <div className="mt-3 h-6 w-16 rounded bg-border/60" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <div
            key={i}
            className="h-64 rounded-xl border border-border bg-surface p-5"
          />
        ))}
      </div>
    </div>
  );
}

export default function OwnerRenteesPage() {
  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow">Property Directory</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          Units &amp; Tenants
        </h1>
        <p className="mt-1 text-sm text-muted">
          Manage your rental units, per-unit monthly recurring fees, and
          owner-provisioned tenant credentials.
        </p>
      </div>

      <Suspense fallback={<UnitsAndTenantsSkeleton />}>
        <UnitsAndTenantsContent />
      </Suspense>
    </div>
  );
}
