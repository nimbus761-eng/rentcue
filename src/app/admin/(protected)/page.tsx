import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AlertCircle, ArrowRight } from "lucide-react";
import { requireAdmin } from "@/lib/auth/require-admin";
import { formatPHP } from "@/lib/format";
import { roundCurrency } from "@/lib/billing-utils";
import {
  PendingOwnersQuickCard,
  type PendingOwnerRow,
} from "@/components/admin/PendingOwnersQuickCard";

export const metadata: Metadata = {
  title: "System Overview — RentCue Super Admin",
  description:
    "Platform-wide owner approvals, tenant oversight, unit counts, and total collections.",
};

async function SystemOverviewContent() {
  const { supabase } = await requireAdmin();

  const [ownersRes, tenantsRes, unitsRes, invoicesRes, paymentsRes] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, business_name, email, status, created_at")
        .eq("role", "owner")
        .order("created_at", { ascending: false }),
      supabase
        .from("profiles")
        .select("id, status", { count: "exact" })
        .eq("role", "tenant"),
      supabase.from("units").select("id, rentee_id", { count: "exact" }),
      supabase.from("invoices").select("id, total_amount, status"),
      supabase.from("payments").select("id, amount"),
    ]);

  if (
    ownersRes.error ||
    tenantsRes.error ||
    unitsRes.error ||
    invoicesRes.error ||
    paymentsRes.error
  ) {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg p-5 text-sm text-status-overdue-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Unable to load platform metrics</p>
          <p className="mt-1 text-xs">
            {ownersRes.error?.message ??
              tenantsRes.error?.message ??
              unitsRes.error?.message ??
              invoicesRes.error?.message ??
              paymentsRes.error?.message ??
              "Database query failed."}
          </p>
        </div>
      </div>
    );
  }

  const owners = ownersRes.data ?? [];
  const activeOwners = owners.filter((o) => o.status === "active").length;
  const pendingOwners: PendingOwnerRow[] = owners.filter(
    (o) => o.status === "pending"
  );
  const suspendedOwners = owners.filter((o) => o.status === "suspended").length;

  const tenants = tenantsRes.data ?? [];
  const activeTenants = tenants.filter((t) => t.status === "active").length;

  const units = unitsRes.data ?? [];
  const occupiedUnits = units.filter((u) => u.rentee_id !== null).length;

  const invoices = invoicesRes.data ?? [];
  const payments = paymentsRes.data ?? [];
  const totalCollected = roundCurrency(
    payments.reduce((sum, p) => sum + Number(p.amount), 0)
  );

  const kpis = [
    {
      label: "Total owners",
      value: String(owners.length),
      note: `${activeOwners} active · ${pendingOwners.length} pending · ${suspendedOwners} suspended`,
      tone: "text-ink",
    },
    {
      label: "Total tenants",
      value: String(tenants.length),
      note: `${activeTenants} active · ${tenants.length - activeTenants} suspended`,
      tone: "text-ink",
    },
    {
      label: "Total units",
      value: String(units.length),
      note: `${occupiedUnits} occupied · ${units.length - occupiedUnits} vacant`,
      tone: "text-ink",
    },
    {
      label: "Platform collected",
      value: formatPHP(totalCollected),
      note: `${invoices.length} statements · ${payments.length} receipts`,
      tone: "text-[#0F6D67]",
    },
  ];

  return (
    <div className="space-y-8">
      <PendingOwnersQuickCard pendingOwners={pendingOwners} />

      <section
        aria-label="Platform-wide metrics"
        className="glass-card grid overflow-hidden rounded-2xl border-t-2 border-t-ink sm:grid-cols-2 lg:grid-cols-4"
      >
        {kpis.map((stat, idx) => (
          <div
            key={stat.label}
            className={`px-5 py-5 ${
              idx > 0 ? "border-t border-border sm:border-t-0" : ""
            } ${idx % 2 === 1 ? "sm:border-l sm:border-border" : ""} ${
              idx >= 2 ? "sm:border-t sm:border-border lg:border-t-0" : ""
            } ${idx > 0 ? "lg:border-l lg:border-border" : ""}`}
          >
            <p className="text-xs text-muted">{stat.label}</p>
            <p
              className={`mt-2 font-mono text-[1.65rem] leading-none font-semibold tracking-tight tabular-nums ${stat.tone}`}
            >
              {stat.value}
            </p>
            <p className="mt-2.5 font-mono text-[11px] text-muted tabular-nums">
              {stat.note}
            </p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 md:grid-cols-3">
        <Link
          href="/admin/owners"
          className="glass-card group flex flex-col justify-between rounded-2xl border-t-2 border-t-ink p-5 transition-colors hover:border-t-[#158A82]"
        >
          <div>
            <p className="text-sm font-semibold text-ink group-hover:text-accent">
              Owner Management &amp; Approvals
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Approve new property owners, inspect unit and tenant counts, or
              suspend/reactivate accounts.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-accent">
            Open owner directory
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        <Link
          href="/admin/tenants"
          className="glass-card group flex flex-col justify-between rounded-2xl border-t-2 border-t-ink p-5 transition-colors hover:border-t-[#158A82]"
        >
          <div>
            <p className="text-sm font-semibold text-ink group-hover:text-accent">
              Tenant Oversight
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Search tenants across every owner portfolio, moderate access
              status, or reset space passwords.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-accent">
            Open tenant directory
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        <Link
          href="/admin/settings"
          className="glass-card group flex flex-col justify-between rounded-2xl border-t-2 border-t-ink p-5 transition-colors hover:border-t-[#158A82]"
        >
          <div>
            <p className="text-sm font-semibold text-ink group-hover:text-accent">
              System Controls &amp; Audit
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Toggle maintenance mode, pause new owner sign-ups, and review the
              platform audit trail.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-accent">
            Configure platform
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      </div>
    </div>
  );
}

export default function SuperAdminOverviewPage() {
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="eyebrow">Platform Governance</p>
          <h1 className="mt-2 text-[2rem] leading-tight text-ink sm:text-4xl">
            System overview
          </h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Monitor multi-owner adoption, pending approvals, tenant accounts,
            and platform-wide billing volume.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/audit"
            className="inline-flex h-10 items-center border border-[#CBD5DC] bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink"
          >
            Audit log
          </Link>
          <Link
            href="/admin/owners"
            className="inline-flex h-10 items-center gap-2 bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            Manage owners
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      <Suspense
        fallback={
          <div className="space-y-6">
            <div className="h-28 rounded-2xl border border-border bg-surface" />
            <div className="h-48 rounded-2xl border border-border bg-surface" />
          </div>
        }
      >
        <SystemOverviewContent />
      </Suspense>
    </div>
  );
}
