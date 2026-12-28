import { Suspense } from "react";
import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { requireOwner } from "@/lib/auth/require-owner";
import { getManilaTodayDateString } from "@/lib/billing-utils";
import {
  buildMonthlyHistoryGroups,
  type RawHistoryInvoice,
} from "@/lib/billing/monthly-history";
import { OwnerMonthlyHistory } from "@/components/owner/OwnerMonthlyHistory";

export const metadata: Metadata = {
  title: "Monthly History — RentCue Owner",
  description:
    "Per-month billing, electricity consumption, and payment collection breakdown across your properties.",
};

async function OwnerHistoryContent() {
  const { supabase, user } = await requireOwner();
  const todayStr = getManilaTodayDateString();

  const [invoicesRes, ratesRes, unitsRes] = await Promise.all([
    supabase
      .from("invoices")
      .select(
        `
        id,
        invoice_number,
        unit_id,
        rentee_id,
        billing_period_start,
        billing_period_end,
        due_date,
        total_amount,
        amount_paid,
        status,
        notes,
        unit:units!invoices_unit_id_fkey (
          id,
          unit_code
        ),
        rentee:profiles!invoices_rentee_id_fkey (
          id,
          full_name
        ),
        invoice_items (
          id,
          item_type,
          description,
          prev_reading,
          curr_reading,
          prev_reading_date,
          curr_reading_date,
          consumption,
          consumption_mode,
          unit_rate,
          amount,
          due_date,
          is_pending_meter,
          billing_mode,
          coverage_period,
          amount_paid,
          is_paid
        ),
        payments (
          id,
          amount,
          payment_method,
          reference_no,
          paid_at,
          payment_allocations (
            id,
            amount,
            invoice_item:invoice_items!payment_allocations_invoice_item_id_fkey (
              id,
              description,
              item_type
            )
          )
        )
      `
      )
      .eq("owner_id", user.id)
      .order("billing_period_start", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("utility_rates")
      .select("billing_month, rate_per_kwh")
      .eq("owner_id", user.id),
    supabase
      .from("units")
      .select(
        `
        id,
        unit_code,
        rentee:profiles!units_rentee_id_fkey (
          full_name
        )
      `
      )
      .eq("owner_id", user.id)
      .order("unit_code", { ascending: true }),
  ]);

  if (invoicesRes.error || ratesRes.error || unitsRes.error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg p-5 text-sm text-status-overdue-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Unable to load monthly history</p>
          <p className="mt-1 text-xs">
            {invoicesRes.error?.message ??
              ratesRes.error?.message ??
              unitsRes.error?.message ??
              "Database query failed."}
          </p>
        </div>
      </div>
    );
  }

  const rateByMonth = new Map<string, number>();
  for (const r of ratesRes.data ?? []) {
    rateByMonth.set(r.billing_month, Number(r.rate_per_kwh));
  }

  const rawInvoices: RawHistoryInvoice[] = (invoicesRes.data ?? []).map(
    (inv) => {
      const unitObj = Array.isArray(inv.unit) ? inv.unit[0] : inv.unit;
      const renteeObj = Array.isArray(inv.rentee) ? inv.rentee[0] : inv.rentee;

      return {
        id: inv.id,
        invoice_number: inv.invoice_number,
        unit_id: inv.unit_id,
        unit_code: unitObj?.unit_code ?? "Unit",
        rentee_id: inv.rentee_id,
        rentee_name: renteeObj?.full_name ?? "Tenant",
        billing_period_start: inv.billing_period_start,
        billing_period_end: inv.billing_period_end,
        due_date: inv.due_date,
        total_amount: Number(inv.total_amount),
        amount_paid: Number(inv.amount_paid),
        status: inv.status,
        notes: inv.notes,
        items: (inv.invoice_items ?? []).map((it) => ({
          ...it,
          prev_reading:
            it.prev_reading !== null ? Number(it.prev_reading) : null,
          curr_reading:
            it.curr_reading !== null ? Number(it.curr_reading) : null,
          prev_reading_date: it.prev_reading_date ?? null,
          curr_reading_date: it.curr_reading_date ?? null,
          consumption: it.consumption !== null ? Number(it.consumption) : null,
          consumption_mode: it.consumption_mode ?? "meter_readings",
          unit_rate: it.unit_rate !== null ? Number(it.unit_rate) : null,
          amount: Number(it.amount),
          due_date: it.due_date ?? null,
          is_pending_meter: Boolean(it.is_pending_meter),
          billing_mode: it.billing_mode ?? "postpaid",
          coverage_period: it.coverage_period ?? null,
          amount_paid: Number(it.amount_paid ?? 0),
          is_paid: Boolean(it.is_paid),
        })),
        payments: (inv.payments ?? [])
          .sort((a, b) => b.paid_at.localeCompare(a.paid_at))
          .map((p) => ({
            id: p.id,
            amount: Number(p.amount),
            payment_method: p.payment_method,
            reference_no: p.reference_no,
            paid_at: p.paid_at,
            allocations: (p.payment_allocations ?? []).map((alloc) => {
              const rawItem = Array.isArray(alloc.invoice_item)
                ? alloc.invoice_item[0]
                : alloc.invoice_item;
              return {
                id: alloc.id,
                amount: Number(alloc.amount),
                invoice_item: rawItem ?? null,
              };
            }),
          })),
      };
    }
  );

  const groups = buildMonthlyHistoryGroups(rawInvoices, rateByMonth, todayStr);

  const units = (unitsRes.data ?? []).map((u) => {
    const r = Array.isArray(u.rentee) ? u.rentee[0] : u.rentee;
    return {
      id: u.id,
      unitCode: u.unit_code,
      renteeName: r?.full_name ?? null,
    };
  });

  return <OwnerMonthlyHistory groups={groups} units={units} />;
}

export default function OwnerHistoryPage() {
  return (
    <div className="space-y-8">
      <header className="border-b border-[#DDE5E8] pb-6">
        <p className="eyebrow">Ledger Archive</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#1B2633] sm:text-3xl">
          Monthly billing history
        </h1>
        <p className="mt-1 text-sm text-[#4B5D6B]">
          Per-month breakdown of rent, electricity readings, prepaid credits,
          and collections across your units.
        </p>
      </header>

      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="skeleton-shimmer h-10 w-80 rounded-xl" />
            <div className="skeleton-shimmer h-40 rounded-2xl" />
            <div className="skeleton-shimmer h-28 rounded-2xl" />
          </div>
        }
      >
        <OwnerHistoryContent />
      </Suspense>
    </div>
  );
}
