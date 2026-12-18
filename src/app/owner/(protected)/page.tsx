import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AlertCircle, ArrowRight, Clock } from "lucide-react";
import { getMonthlyRateSchedule } from "@/app/actions/rates";
import { requireOwner } from "@/lib/auth/require-owner";
import {
  formatBillingMonthLabel,
  getManilaTodayDateString,
  getMonthDateBounds,
  getRemainingBalance,
  INVOICE_STATUS_STYLES,
  roundCurrency,
} from "@/lib/billing-utils";
import { getEffectiveInvoiceState } from "@/lib/billing/status";
import { formatKwhRate, formatPHP } from "@/lib/format";

export const metadata: Metadata = {
  title: "Portfolio Overview — RentCue Owner",
  description:
    "Live rent receivables, monthly collections, unit occupancy, and overdue statement tracking.",
};

async function OwnerOverviewContent() {
  const { supabase, user } = await requireOwner();
  const todayStr = getManilaTodayDateString();
  const { monthStart } = getMonthDateBounds(todayStr);
  const monthStartIso = `${monthStart}T00:00:00+08:00`;

  const [unitsResponse, invoicesResponse, paymentsResponse, rateSchedule] =
    await Promise.all([
      supabase
        .from("units")
        .select("id, unit_code, rentee_id")
        .eq("owner_id", user.id),
      supabase
        .from("invoices")
        .select(
          `
          id,
          invoice_number,
          due_date,
          billing_period_start,
          billing_period_end,
          total_amount,
          amount_paid,
          status,
          has_pending_items,
          unit:units!invoices_unit_id_fkey (
            id,
            unit_code
          ),
          rentee:profiles!invoices_rentee_id_fkey (
            id,
            full_name,
            email
          ),
          invoice_items (
            id,
            amount,
            amount_paid,
            is_paid,
            is_pending_meter,
            due_date
          )
        `
        )
        .eq("owner_id", user.id)
        .order("due_date", { ascending: true }),
      supabase
        .from("payments")
        .select("id, amount, paid_at")
        .eq("owner_id", user.id)
        .gte("paid_at", monthStartIso),
      getMonthlyRateSchedule(user.id),
    ]);

  if (
    unitsResponse.error ||
    invoicesResponse.error ||
    paymentsResponse.error
  ) {
    console.error("[owner/overview] Failed to fetch dashboard metrics:", {
      unitsError: unitsResponse.error?.message,
      invoicesError: invoicesResponse.error?.message,
      paymentsError: paymentsResponse.error?.message,
    });

    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg p-5 text-sm text-status-overdue-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Unable to load portfolio metrics</p>
          <p className="mt-1 text-xs">
            {unitsResponse.error?.message ??
              invoicesResponse.error?.message ??
              paymentsResponse.error?.message ??
              "Database query failed."}
          </p>
        </div>
      </div>
    );
  }

  const units = unitsResponse.data ?? [];
  const invoices = (invoicesResponse.data ?? []).map((inv) => {
    const rawUnit = Array.isArray(inv.unit) ? inv.unit[0] : inv.unit;
    const rawRentee = Array.isArray(inv.rentee) ? inv.rentee[0] : inv.rentee;
    return {
      ...inv,
      total_amount: Number(inv.total_amount),
      amount_paid: Number(inv.amount_paid),
      has_pending_items: Boolean(inv.has_pending_items),
      unit: rawUnit ?? null,
      rentee: rawRentee ?? null,
      invoice_items: (inv.invoice_items ?? []).map((item) => ({
        ...item,
        amount: Number(item.amount),
        amount_paid: Number(item.amount_paid ?? 0),
        is_paid: Boolean(item.is_paid),
        is_pending_meter: Boolean(item.is_pending_meter),
        due_date: item.due_date ?? null,
      })),
    };
  });
  const monthPayments = paymentsResponse.data ?? [];

  const openInvoices = invoices.filter(
    (inv) =>
      inv.status !== "draft" &&
      inv.status !== "paid" &&
      getRemainingBalance(inv.total_amount, inv.amount_paid) > 0
  );
  const totalReceivables = roundCurrency(
    openInvoices.reduce(
      (sum, inv) => sum + getRemainingBalance(inv.total_amount, inv.amount_paid),
      0
    )
  );

  const collectedThisMonth = roundCurrency(
    monthPayments.reduce((sum, p) => sum + Number(p.amount), 0)
  );

  const totalUnits = units.length;
  const occupiedUnits = units.filter((u) => u.rentee_id !== null).length;
  const occupancyPct =
    totalUnits > 0 ? Math.round((occupiedUnits / totalUnits) * 100) : 0;

  const overdueInvoices = openInvoices.filter(
    (inv) => getEffectiveInvoiceState(inv, todayStr).isOverdue
  );
  const overdueTotal = roundCurrency(
    overdueInvoices.reduce(
      (sum, inv) => sum + getEffectiveInvoiceState(inv, todayStr).overdueAmount,
      0
    )
  );

  const actionRequiredInvoices = [...openInvoices]
    .sort((a, b) => {
      const aState = getEffectiveInvoiceState(a, todayStr);
      const bState = getEffectiveInvoiceState(b, todayStr);
      const aOverdue = aState.isOverdue ? 0 : 1;
      const bOverdue = bState.isOverdue ? 0 : 1;
      if (aOverdue !== bOverdue) return aOverdue - bOverdue;
      return aState.nextDueDate.localeCompare(bState.nextDueDate);
    })
    .slice(0, 8);

  const currentMonthLabel = formatBillingMonthLabel(rateSchedule.currentMonth);
  const referenceMonthLabel = rateSchedule.referenceMonth
    ? formatBillingMonthLabel(rateSchedule.referenceMonth)
    : null;

  const STATUS_DOT: Record<string, string> = {
    overdue: "bg-status-overdue-text",
    paid: "bg-status-paid-text",
    partial: "bg-status-pending-text",
    unpaid: "bg-status-pending-text",
    draft: "bg-muted",
  };
  const STATUS_TEXT: Record<string, string> = {
    overdue: "text-status-overdue-text",
    paid: "text-status-paid-text",
    partial: "text-status-pending-text",
    unpaid: "text-status-pending-text",
    draft: "text-muted",
  };

  const ledgerStats = [
    {
      label: "Total receivables",
      value: formatPHP(totalReceivables),
      note: `${openInvoices.length} open statement${openInvoices.length === 1 ? "" : "s"}`,
      tone: "text-ink",
    },
    {
      label: "Collected this month",
      value: formatPHP(collectedThisMonth),
      note: `${monthPayments.length} receipt${monthPayments.length === 1 ? "" : "s"} since ${monthStart}`,
      tone: "text-status-paid-text",
    },
    {
      label: "Unit occupancy",
      value: `${occupiedUnits} / ${totalUnits}`,
      note: `${occupancyPct}% occupied · ${totalUnits - occupiedUnits} vacant`,
      tone: "text-ink",
    },
    {
      label: "Overdue statements",
      value: String(overdueInvoices.length),
      note:
        overdueInvoices.length > 0
          ? `${formatPHP(overdueTotal)} past due`
          : "Nothing past due",
      tone:
        overdueInvoices.length > 0 ? "text-status-overdue-text" : "text-ink",
    },
  ];

  return (
    <div className="space-y-10">
      {rateSchedule.hasCurrentMonthRate && rateSchedule.activeRate !== null ? (
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted">
          <span>{currentMonthLabel} power rate</span>
          <span className="font-mono font-semibold text-ink tabular-nums">
            {formatKwhRate(rateSchedule.activeRate)}
          </span>
          <span aria-hidden="true">·</span>
          <Link
            href="/owner/billing"
            className="font-medium text-accent underline decoration-accent/30 underline-offset-4 hover:decoration-accent"
          >
            Manage rates
          </Link>
        </p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 border-l-[3px] border-status-pending-text bg-status-pending-bg/60 py-3 pr-4 pl-4">
          <p className="flex items-center gap-2 text-sm text-status-pending-text">
            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              No power rate set for <strong>{currentMonthLabel}</strong>. Set
              the rate before billing electric consumption.
              {rateSchedule.referenceRate !== null && referenceMonthLabel ? (
                <>
                  {" "}
                  <span className="text-xs opacity-85">
                    (Previous: {referenceMonthLabel} —{" "}
                    <span className="font-mono tabular-nums">
                      {formatKwhRate(rateSchedule.referenceRate)}
                    </span>
                    )
                  </span>
                </>
              ) : null}
            </span>
          </p>
          <Link
            href="/owner/billing"
            className="inline-flex h-8 items-center gap-1.5 bg-accent px-3 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
          >
            Set {currentMonthLabel} rate
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}

      <section
        aria-label="Portfolio summary metrics"
        className="glass-card grid overflow-hidden rounded-2xl border-t-2 border-t-ink sm:grid-cols-2 lg:grid-cols-4"
      >
        {ledgerStats.map((stat, idx) => (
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

      <div className="grid gap-10 lg:grid-cols-12">
        <section
          aria-labelledby="action-required-heading"
          className="lg:col-span-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-3 pb-3">
            <div>
              <h2
                id="action-required-heading"
                className="text-xl text-ink"
              >
                Action required
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Overdue, partial and unpaid statements awaiting collection
              </p>
            </div>
            <Link
              href="/owner/billing"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent underline decoration-accent/30 underline-offset-4 hover:decoration-accent"
            >
              Open full ledger
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {actionRequiredInvoices.length === 0 ? (
            <div className="border-y border-border py-10">
              <p className="font-display text-lg text-ink">
                Everything is settled.
              </p>
              <p className="mt-1 text-xs text-muted">
                No unpaid or overdue statements need follow-up right now.
              </p>
            </div>
          ) : (
            <div className="glass-card overflow-hidden rounded-2xl border-t-2 border-t-ink">
              <div className="hidden grid-cols-12 gap-3 border-b border-border px-4 py-2.5 text-[11px] font-medium text-muted sm:grid">
                <span className="col-span-5">Unit &amp; tenant</span>
                <span className="col-span-3">Due</span>
                <span className="col-span-2 text-right">Balance</span>
                <span className="col-span-2 text-right">Status</span>
              </div>

              <div className="divide-y divide-border">
                {actionRequiredInvoices.map((inv) => {
                  const state = getEffectiveInvoiceState(inv, todayStr);
                  const displayStatus = state.displayStatus;
                  const badge = INVOICE_STATUS_STYLES[displayStatus];
                  const remaining = getRemainingBalance(
                    inv.total_amount,
                    inv.amount_paid
                  );

                  return (
                    <div
                      key={inv.id}
                      className="grid grid-cols-12 items-center gap-3 px-4 py-3.5 text-xs"
                    >
                      <div className="col-span-12 min-w-0 sm:col-span-5">
                        <p className="truncate font-semibold text-ink">
                          {inv.unit?.unit_code ?? "Unit"}
                          <span className="font-normal text-muted"> · </span>
                          {inv.rentee?.full_name ?? "Tenant"}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-muted tabular-nums">
                          {inv.invoice_number}
                        </p>
                      </div>

                      <p
                        className={`col-span-4 font-mono text-xs tabular-nums sm:col-span-3 ${
                          state.isOverdue
                            ? "font-medium text-status-overdue-text"
                            : "text-muted"
                        }`}
                      >
                        {state.nextDueDate}
                      </p>

                      <p className="col-span-4 text-right font-mono text-xs font-semibold text-ink tabular-nums sm:col-span-2">
                        {formatPHP(remaining)}
                      </p>

                      <p
                        className={`col-span-4 flex items-center justify-end gap-1.5 text-[11px] font-semibold sm:col-span-2 ${
                          STATUS_TEXT[displayStatus] ?? "text-muted"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            STATUS_DOT[displayStatus] ?? "bg-muted"
                          }`}
                          aria-hidden="true"
                        />
                        {badge.label}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <aside className="lg:col-span-4">
          <h2 className="pb-3 text-xl text-ink">Next steps</h2>
          <div className="divide-y divide-border border-y border-border">
            <Link
              href="/owner/billing"
              className="group flex items-start justify-between gap-4 py-4"
            >
              <span>
                <span className="block text-sm font-semibold text-ink group-hover:text-accent">
                  Create a monthly statement
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                  Enter sub-meter readings, review recurring fees and publish an
                  itemized bill to a tenant.
                </span>
              </span>
              <ArrowRight
                className="mt-0.5 h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                aria-hidden="true"
              />
            </Link>

            <Link
              href="/owner/rentees"
              className="group flex items-start justify-between gap-4 py-4"
            >
              <span>
                <span className="block text-sm font-semibold text-ink group-hover:text-accent">
                  Manage units &amp; tenants
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                  Configure units and recurring charges, or provision and reset
                  portal passwords.
                </span>
              </span>
              <ArrowRight
                className="mt-0.5 h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                aria-hidden="true"
              />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-10">
      <div className="h-28 border-t-2 border-ink border-b border-b-border bg-surface" />
      <div className="h-64 border-t-2 border-ink border-b border-b-border bg-surface" />
    </div>
  );
}

export default function OwnerOverviewPage() {
  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="eyebrow">Owner workspace</p>
          <h1 className="mt-3 text-[2rem] leading-tight text-ink sm:text-4xl">
            Portfolio overview
          </h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Receivables, collections, occupancy and overdue statements across
            your properties.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/owner/rentees"
            className="inline-flex h-10 items-center border border-[#CBD5DC] bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink"
          >
            Units &amp; tenants
          </Link>
          <Link
            href="/owner/billing"
            className="inline-flex h-10 items-center gap-2 bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            Create statement
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      <Suspense fallback={<OverviewSkeleton />}>
        <OwnerOverviewContent />
      </Suspense>
    </div>
  );
}
