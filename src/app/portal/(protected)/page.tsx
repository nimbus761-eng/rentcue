import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import {
  getManilaTodayDateString,
  getRemainingBalance,
  roundCurrency,
} from "@/lib/billing-utils";
import { getEffectiveInvoiceState } from "@/lib/billing/status";
import {
  BalanceBanner,
  type UpcomingDueGroup,
} from "@/components/portal/BalanceBanner";
import { PaymentHistorySection } from "@/components/portal/PaymentHistorySection";
import { StatementsSection } from "@/components/portal/StatementsSection";
import { TenantContactCard } from "@/components/portal/TenantContactCard";
import type {
  PortalInvoice,
  PortalPayment,
  PortalProfile,
  PortalUnit,
} from "@/components/portal/types";

export const metadata: Metadata = {
  title: "Account Statement — RentCue",
  description:
    "View your balance due, itemized billing statements, electricity sub-meter readings, and payment history.",
};

const ITEM_ORDER: Record<string, number> = {
  base_rent: 0,
  electricity: 1,
  recurring: 2,
  custom: 3,
};

function labelForItemType(itemType: string): string {
  if (itemType === "base_rent") return "Rent";
  if (itemType === "electricity") return "Electricity";
  if (itemType === "recurring") return "Utilities & Fees";
  return "Adjustments";
}

function buildUpcomingSchedule(
  openInvoices: PortalInvoice[],
  todayStr: string
): UpcomingDueGroup[] {
  const byDate = new Map<
    string,
    { amount: number; labels: Set<string>; hasPendingMeter: boolean }
  >();

  for (const inv of openInvoices) {
    const items = inv.invoice_items ?? [];
    const hasExplicitItemPayments = items.some(
      (it) => it.is_paid || Number(it.amount_paid ?? 0) > 0
    );

    const invBuckets = new Map<
      string,
      { amount: number; labels: Set<string>; hasPendingMeter: boolean }
    >();

    for (const item of items) {
      if (item.is_paid) continue;
      const effectiveDate = item.due_date ?? inv.due_date;
      const bucket = invBuckets.get(effectiveDate) ?? {
        amount: 0,
        labels: new Set<string>(),
        hasPendingMeter: false,
      };

      bucket.labels.add(labelForItemType(item.item_type));
      if (item.is_pending_meter) {
        bucket.hasPendingMeter = true;
      } else {
        const itemRemaining = hasExplicitItemPayments
          ? roundCurrency(
              Math.max(0, Number(item.amount) - Number(item.amount_paid ?? 0))
            )
          : roundCurrency(Number(item.amount));
        bucket.amount = roundCurrency(bucket.amount + itemRemaining);
      }
      invBuckets.set(effectiveDate, bucket);
    }

    let paidPool = hasExplicitItemPayments
      ? 0
      : roundCurrency(Number(inv.amount_paid));
    const sortedDates = [...invBuckets.keys()].sort();

    for (const date of sortedDates) {
      const bucket = invBuckets.get(date)!;
      let remainingForBucket = bucket.amount;

      if (paidPool > 0 && remainingForBucket > 0) {
        const applied = Math.min(paidPool, remainingForBucket);
        remainingForBucket = roundCurrency(remainingForBucket - applied);
        paidPool = roundCurrency(paidPool - applied);
      }

      if (remainingForBucket <= 0 && !bucket.hasPendingMeter) {
        continue;
      }

      const globalBucket = byDate.get(date) ?? {
        amount: 0,
        labels: new Set<string>(),
        hasPendingMeter: false,
      };
      globalBucket.amount = roundCurrency(
        globalBucket.amount + Math.max(0, remainingForBucket)
      );
      for (const lbl of bucket.labels) {
        globalBucket.labels.add(lbl);
      }
      if (bucket.hasPendingMeter) {
        globalBucket.hasPendingMeter = true;
      }
      byDate.set(date, globalBucket);
    }
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dueDate, data]) => ({
      dueDate,
      amount: data.amount,
      summaryLabel: [...data.labels].join(" & "),
      hasPendingMeter: data.hasPendingMeter,
      isPastDue: dueDate < todayStr && data.amount > 0,
    }));
}

async function PortalContent() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/portal/login");
  }

  const todayStr = getManilaTodayDateString();

  const [profileRes, unitsRes, invoicesRes, paymentsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, phone")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("units")
      .select(
        "id, unit_code, base_monthly_rent, default_kwh_rate, last_electric_reading, rent_billing_mode, prepaid_rent_held, security_deposit_held"
      )
      .eq("rentee_id", user.id)
      .order("unit_code", { ascending: true }),
    supabase
      .from("invoices")
      .select(
        `
        id,
        owner_id,
        invoice_number,
        unit_id,
        rentee_id,
        billing_period_start,
        billing_period_end,
        due_date,
        total_amount,
        amount_paid,
        status,
        has_pending_items,
        notes,
        created_at,
        unit:units!invoices_unit_id_fkey (
          unit_code
        ),
        invoice_items (
          id,
          invoice_id,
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
          is_paid,
          paid_at
        )
      `
      )
      .eq("rentee_id", user.id)
      .neq("status", "draft")
      .order("billing_period_start", { ascending: false })
      .order("due_date", { ascending: false }),
    supabase
      .from("payments")
      .select(
        `
        id,
        owner_id,
        invoice_id,
        rentee_id,
        amount,
        payment_method,
        reference_no,
        paid_at,
        invoice:invoices!payments_invoice_id_fkey (
          invoice_number
        ),
        payment_allocations (
          id,
          amount,
          invoice_item:invoice_items!payment_allocations_invoice_item_id_fkey (
            id,
            description,
            item_type
          )
        )
      `
      )
      .eq("rentee_id", user.id)
      .order("paid_at", { ascending: false }),
  ]);

  if (
    profileRes.error ||
    unitsRes.error ||
    invoicesRes.error ||
    paymentsRes.error ||
    !profileRes.data
  ) {
    console.error("[portal] Failed to load portal data:", {
      profileError: profileRes.error?.message,
      unitsError: unitsRes.error?.message,
      invoicesError: invoicesRes.error?.message,
      paymentsError: paymentsRes.error?.message,
    });

    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg p-5 text-sm text-status-overdue-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Unable to load your account statement</p>
          <p className="mt-1 text-xs">
            Please refresh the page or contact your administrator if this
            persists.
          </p>
        </div>
      </div>
    );
  }

  const profile: PortalProfile = profileRes.data;

  const units: PortalUnit[] = (unitsRes.data ?? []).map((u) => ({
    id: u.id,
    unit_code: u.unit_code,
    base_monthly_rent: Number(u.base_monthly_rent),
    default_kwh_rate:
      u.default_kwh_rate !== null ? Number(u.default_kwh_rate) : null,
    last_electric_reading: Number(u.last_electric_reading),
    rent_billing_mode: u.rent_billing_mode ?? "prepaid",
    prepaid_rent_held: Number(u.prepaid_rent_held ?? 0),
    security_deposit_held: Number(u.security_deposit_held ?? 0),
  }));

  const invoices: PortalInvoice[] = (invoicesRes.data ?? []).map((row) => {
    const rawUnit = Array.isArray(row.unit) ? row.unit[0] : row.unit;
    const sortedItems = [...(row.invoice_items ?? [])]
      .sort(
        (a, b) =>
          (ITEM_ORDER[a.item_type] ?? 99) - (ITEM_ORDER[b.item_type] ?? 99)
      )
      .map((item) => ({
        ...item,
        prev_reading:
          item.prev_reading !== null ? Number(item.prev_reading) : null,
        curr_reading:
          item.curr_reading !== null ? Number(item.curr_reading) : null,
        prev_reading_date: item.prev_reading_date ?? null,
        curr_reading_date: item.curr_reading_date ?? null,
        consumption:
          item.consumption !== null ? Number(item.consumption) : null,
        consumption_mode: item.consumption_mode ?? "meter_readings",
        unit_rate: item.unit_rate !== null ? Number(item.unit_rate) : null,
        amount: Number(item.amount),
        due_date: item.due_date ?? null,
        is_pending_meter: Boolean(item.is_pending_meter),
        billing_mode: item.billing_mode ?? "postpaid",
        coverage_period: item.coverage_period ?? null,
        amount_paid: Number(item.amount_paid ?? 0),
        is_paid: Boolean(item.is_paid),
        paid_at: item.paid_at ?? null,
      }));

    return {
      id: row.id,
      owner_id: row.owner_id,
      invoice_number: row.invoice_number,
      unit_id: row.unit_id,
      rentee_id: row.rentee_id,
      billing_period_start: row.billing_period_start,
      billing_period_end: row.billing_period_end,
      due_date: row.due_date,
      total_amount: Number(row.total_amount),
      amount_paid: Number(row.amount_paid),
      status: row.status,
      has_pending_items: Boolean(row.has_pending_items),
      notes: row.notes,
      created_at: row.created_at,
      unit: rawUnit ?? null,
      invoice_items: sortedItems,
    };
  });

  const payments: PortalPayment[] = (paymentsRes.data ?? []).map((row) => {
    const rawInvoice = Array.isArray(row.invoice)
      ? row.invoice[0]
      : row.invoice;
    const rawAllocs = (row.payment_allocations ?? []).map((alloc) => {
      const rawItem = Array.isArray(alloc.invoice_item)
        ? alloc.invoice_item[0]
        : alloc.invoice_item;
      return {
        id: alloc.id,
        amount: Number(alloc.amount),
        invoice_item: rawItem ?? null,
      };
    });
    return {
      id: row.id,
      owner_id: row.owner_id ?? null,
      invoice_id: row.invoice_id,
      rentee_id: row.rentee_id,
      amount: Number(row.amount),
      payment_method: row.payment_method,
      reference_no: row.reference_no,
      paid_at: row.paid_at,
      invoice: rawInvoice ?? null,
      payment_allocations: rawAllocs,
    };
  });

  const openInvoices = invoices.filter(
    (inv) =>
      inv.status !== "paid" &&
      (getRemainingBalance(inv.total_amount, inv.amount_paid) > 0 ||
        inv.has_pending_items)
  );

  const totalBalanceDue = roundCurrency(
    openInvoices.reduce(
      (sum, inv) => sum + getRemainingBalance(inv.total_amount, inv.amount_paid),
      0
    )
  );

  const overdueInvoices = openInvoices.filter(
    (inv) => getEffectiveInvoiceState(inv, todayStr).isOverdue
  );
  const totalOverdueAmount = roundCurrency(
    overdueInvoices.reduce(
      (sum, inv) => sum + getEffectiveInvoiceState(inv, todayStr).overdueAmount,
      0
    )
  );

  const upcomingSchedule = buildUpcomingSchedule(openInvoices, todayStr);
  const hasAnyPendingMeter = openInvoices.some((inv) => inv.has_pending_items);

  const nextDueDate =
    upcomingSchedule.length > 0
      ? upcomingSchedule[0].dueDate
      : openInvoices.length > 0
        ? [...openInvoices]
            .map((inv) => getEffectiveInvoiceState(inv, todayStr).nextDueDate)
            .sort()[0]
        : null;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr] lg:items-start lg:gap-8 xl:grid-cols-[380px_1fr] print:block print:space-y-4">
      {/* Left Sticky Rail: High-Contrast Balance Card & Compact Contact */}
      <aside className="space-y-4 lg:sticky lg:top-24 print:hidden">
        <BalanceBanner
          profile={profile}
          units={units}
          totalBalanceDue={totalBalanceDue}
          openInvoiceCount={openInvoices.length}
          overdueCount={overdueInvoices.length}
          overdueAmount={totalOverdueAmount}
          hasPendingMeter={hasAnyPendingMeter}
          nextDueDate={nextDueDate}
          upcomingSchedule={upcomingSchedule}
        />

        <TenantContactCard initialPhone={profile.phone} />
      </aside>

      {/* Right Main Column: Clean Statements & Payment History */}
      <div className="min-w-0 space-y-8 print:space-y-4">
        <StatementsSection
          invoices={invoices}
          profile={profile}
          todayStr={todayStr}
        />

        <PaymentHistorySection payments={payments} />
      </div>
    </div>
  );
}

function PortalSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr] lg:items-start lg:gap-8 xl:grid-cols-[380px_1fr]">
      <div className="space-y-4">
        <div className="h-56 rounded-2xl bg-ink/15" />
        <div className="h-16 rounded-xl border border-border bg-surface" />
      </div>
      <div className="space-y-6">
        <div className="h-72 rounded-xl border border-border bg-surface" />
        <div className="h-36 rounded-xl border border-border bg-surface" />
      </div>
    </div>
  );
}

export default function PortalHomePage() {
  return (
    <Suspense fallback={<PortalSkeleton />}>
      <PortalContent />
    </Suspense>
  );
}
