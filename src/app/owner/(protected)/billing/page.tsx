import { Suspense } from "react";
import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { requireOwner } from "@/lib/auth/require-owner";
import { getMonthlyRateSchedule } from "@/app/actions/rates";
import { getManilaTodayDateString } from "@/lib/billing-utils";
import { BillingWorkspace } from "@/components/admin/BillingWorkspace";
import type {
  InvoiceWithDetails,
  UnitWithDetails,
} from "@/components/admin/types";

export const metadata: Metadata = {
  title: "Billing & Meters — RentCue Owner",
  description:
    "Generate dynamic rent and electric sub-meter statements and record tenant payments.",
};

const ITEM_ORDER: Record<string, number> = {
  base_rent: 0,
  electricity: 1,
  recurring: 2,
  custom: 3,
};

async function BillingContent() {
  const { supabase, user } = await requireOwner();
  const todayStr = getManilaTodayDateString();

  const [unitsResponse, invoicesResponse, rateSchedule] = await Promise.all([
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
      .not("rentee_id", "is", null)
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
          id,
          unit_code,
          default_kwh_rate,
          last_electric_reading_date
        ),
        rentee:profiles!invoices_rentee_id_fkey (
          id,
          full_name,
          email,
          phone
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
        ),
        payments (
          id,
          owner_id,
          invoice_id,
          rentee_id,
          amount,
          payment_method,
          reference_no,
          paid_at
        )
      `
      )
      .eq("owner_id", user.id)
      .order("billing_period_start", { ascending: false })
      .order("created_at", { ascending: false }),
    getMonthlyRateSchedule(user.id),
  ]);

  if (unitsResponse.error || invoicesResponse.error) {
    console.error("[owner/billing] Failed to load billing data:", {
      unitsError: unitsResponse.error?.message,
      invoicesError: invoicesResponse.error?.message,
    });

    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg p-5 text-sm text-status-overdue-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Unable to load Billing &amp; Meters</p>
          <p className="mt-1 text-xs">
            {unitsResponse.error?.message ??
              invoicesResponse.error?.message ??
              "Database query failed."}
          </p>
        </div>
      </div>
    );
  }

  const occupiedUnits: UnitWithDetails[] = (unitsResponse.data ?? []).map(
    (row) => {
      const rawRentee = Array.isArray(row.rentee) ? row.rentee[0] : row.rentee;
      const activeCharges = (row.unit_recurring_charges ?? [])
        .filter((c) => c.is_active)
        .sort((a, b) => a.label.localeCompare(b.label))
        .map((c) => ({ ...c, amount: Number(c.amount) }));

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
        unit_recurring_charges: activeCharges.map((c) => ({
          ...c,
          due_day: c.due_day ?? null,
          billing_mode: c.billing_mode ?? "postpaid",
        })),
      };
    }
  );

  const invoices: InvoiceWithDetails[] = (invoicesResponse.data ?? []).map(
    (row) => {
      const rawUnit = Array.isArray(row.unit) ? row.unit[0] : row.unit;
      const rawRentee = Array.isArray(row.rentee) ? row.rentee[0] : row.rentee;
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

      const sortedPayments = [...(row.payments ?? [])]
        .sort((a, b) => b.paid_at.localeCompare(a.paid_at))
        .map((payment) => ({
          ...payment,
          amount: Number(payment.amount),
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
        unit: rawUnit
          ? {
              id: rawUnit.id,
              unit_code: rawUnit.unit_code,
              default_kwh_rate:
                rawUnit.default_kwh_rate !== null
                  ? Number(rawUnit.default_kwh_rate)
                  : null,
              last_electric_reading_date:
                rawUnit.last_electric_reading_date ?? null,
            }
          : null,
        rentee: rawRentee ?? null,
        invoice_items: sortedItems,
        payments: sortedPayments,
      };
    }
  );

  return (
    <BillingWorkspace
      occupiedUnits={occupiedUnits}
      invoices={invoices}
      rateSchedule={rateSchedule}
      todayStr={todayStr}
    />
  );
}

function BillingSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-10 w-48 rounded bg-border/60" />
      <div className="h-72 rounded-lg border border-border bg-surface" />
    </div>
  );
}

export default function OwnerBillingPage() {
  return (
    <Suspense fallback={<BillingSkeleton />}>
      <BillingContent />
    </Suspense>
  );
}
