import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { getManilaTodayDateString } from "@/lib/billing-utils";
import {
  buildMonthlyHistoryGroups,
  type RawHistoryInvoice,
} from "@/lib/billing/monthly-history";
import { TenantMonthlyHistory } from "@/components/portal/TenantMonthlyHistory";

export const metadata: Metadata = {
  title: "Monthly History — RentCue Portal",
  description:
    "View your per-month rent, electricity readings, and payment history.",
};

async function TenantHistoryContent() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/portal/login");
  }

  const todayStr = getManilaTodayDateString();

  const { data: invoicesData, error } = await supabase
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
    .eq("rentee_id", user.id)
    .neq("status", "draft")
    .order("billing_period_start", { ascending: false })
    .order("due_date", { ascending: false });

  if (error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg p-5 text-sm text-status-overdue-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Unable to load your monthly history</p>
          <p className="mt-1 text-xs">{error.message}</p>
        </div>
      </div>
    );
  }

  const rawInvoices: RawHistoryInvoice[] = (invoicesData ?? []).map((inv) => {
    const unitObj = Array.isArray(inv.unit) ? inv.unit[0] : inv.unit;
    return {
      id: inv.id,
      invoice_number: inv.invoice_number,
      unit_id: inv.unit_id,
      unit_code: unitObj?.unit_code ?? "Unit",
      rentee_id: inv.rentee_id,
      rentee_name: "You",
      billing_period_start: inv.billing_period_start,
      billing_period_end: inv.billing_period_end,
      due_date: inv.due_date,
      total_amount: Number(inv.total_amount),
      amount_paid: Number(inv.amount_paid),
      status: inv.status,
      notes: inv.notes,
      items: (inv.invoice_items ?? []).map((it) => ({
        ...it,
        prev_reading: it.prev_reading !== null ? Number(it.prev_reading) : null,
        curr_reading: it.curr_reading !== null ? Number(it.curr_reading) : null,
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
  });

  const groups = buildMonthlyHistoryGroups(rawInvoices, new Map(), todayStr);

  return <TenantMonthlyHistory groups={groups} />;
}

export default function PortalHistoryPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DDE5E8] pb-5">
        <div>
          <Link
            href="/portal"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5D6B] transition-colors hover:text-[#1B2633]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to overview
          </Link>
          <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-[#1B2633]">
            Monthly history
          </h1>
          <p className="mt-1 text-sm text-[#4B5D6B]">
            Your statements, electricity readings, and payment receipts grouped
            by billing month.
          </p>
        </div>
      </div>

      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="skeleton-shimmer h-36 rounded-2xl" />
            <div className="skeleton-shimmer h-28 rounded-2xl" />
          </div>
        }
      >
        <TenantHistoryContent />
      </Suspense>
    </div>
  );
}
