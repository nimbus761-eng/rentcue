import {
  formatBillingMonthLabel,
  getManilaTodayDateString,
  roundCurrency,
} from "@/lib/billing-utils";
import { getEffectiveInvoiceState } from "@/lib/billing/status";
import type {
  ConsumptionMode,
  InvoiceItemType,
  InvoiceStatus,
  ItemBillingMode,
} from "@/types/database";

export interface RawHistoryInvoiceItem {
  id: string;
  item_type: InvoiceItemType;
  description: string;
  prev_reading: number | null;
  curr_reading: number | null;
  prev_reading_date: string | null;
  curr_reading_date: string | null;
  consumption: number | null;
  consumption_mode: ConsumptionMode;
  unit_rate: number | null;
  amount: number;
  due_date: string | null;
  is_pending_meter: boolean;
  billing_mode: ItemBillingMode;
  coverage_period: string | null;
  amount_paid: number;
  is_paid: boolean;
}

export interface RawHistoryPaymentAllocation {
  id: string;
  amount: number;
  invoice_item: {
    id: string;
    description: string;
    item_type: InvoiceItemType;
  } | null;
}

export interface RawHistoryPayment {
  id: string;
  amount: number;
  payment_method: string;
  reference_no: string | null;
  paid_at: string;
  allocations: RawHistoryPaymentAllocation[];
}

export interface RawHistoryInvoice {
  id: string;
  invoice_number: string;
  unit_id: string;
  unit_code: string;
  rentee_id: string;
  rentee_name: string;
  billing_period_start: string;
  billing_period_end: string;
  due_date: string;
  total_amount: number;
  amount_paid: number;
  status: InvoiceStatus | "voided";
  notes: string | null;
  items: RawHistoryInvoiceItem[];
  payments: RawHistoryPayment[];
}

export interface HistoryElectricitySummary {
  amount: number;
  prevReading: number | null;
  currReading: number | null;
  consumption: number | null;
  consumptionMode: ConsumptionMode;
  unitRate: number | null;
  isPendingMeter: boolean;
}

export interface MonthlyStatementRow {
  id: string;
  invoiceNumber: string;
  billingMonth: string;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  dueDate: string;
  unitId: string;
  unitCode: string;
  renteeId: string;
  renteeName: string;
  rentAmount: number;
  electricity: HistoryElectricitySummary | null;
  otherAmount: number;
  prepaidApplied: number;
  totalBilled: number;
  amountPaid: number;
  balance: number;
  displayStatus: InvoiceStatus | "voided";
  isVoided: boolean;
  notes: string | null;
  items: RawHistoryInvoiceItem[];
  payments: RawHistoryPayment[];
}

export interface MonthlyHistoryGroup {
  monthKey: string; // YYYY-MM
  monthLabel: string; // e.g. "Dec 2026"
  fullMonthLabel: string; // e.g. "December 2026"
  year: string;
  powerRate: number | null;
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  totalPrepaidApplied: number;
  statusCounts: {
    paid: number;
    partial: number;
    unpaid: number;
    overdue: number;
    voided: number;
  };
  statements: MonthlyStatementRow[];
}

function formatFullMonthLabel(monthKey: string): string {
  const parts = monthKey.split("-");
  if (parts.length !== 2) return monthKey;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return monthKey;
  const date = new Date(Date.UTC(year, month - 1, 1));
  if (Number.isNaN(date.getTime())) return monthKey;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function buildMonthlyHistoryGroups(
  invoices: RawHistoryInvoice[],
  rateByMonth: Map<string, number>,
  todayStr: string = getManilaTodayDateString()
): MonthlyHistoryGroup[] {
  const byMonth = new Map<string, MonthlyStatementRow[]>();

  for (const inv of invoices) {
    const monthKey = inv.billing_period_start.slice(0, 7);
    const isVoided = inv.status === "voided" || inv.status === "draft";

    let rentAmount = 0;
    let otherAmount = 0;
    let prepaidApplied = 0;
    let electricity: HistoryElectricitySummary | null = null;

    for (const item of inv.items) {
      const amt = roundCurrency(Number(item.amount));
      if (item.item_type === "base_rent") {
        rentAmount = roundCurrency(rentAmount + amt);
      } else if (item.item_type === "electricity") {
        const prevAmt: number = electricity ? electricity.amount : 0;
        electricity = {
          amount: roundCurrency(prevAmt + amt),
          prevReading: item.prev_reading,
          currReading: item.curr_reading,
          consumption: item.consumption,
          consumptionMode: item.consumption_mode,
          unitRate: item.unit_rate,
          isPendingMeter: item.is_pending_meter,
        };
      } else if (item.item_type === "custom" && amt < 0) {
        // Negative custom credit / prepaid credit adjustment
        prepaidApplied = roundCurrency(prepaidApplied + Math.abs(amt));
      } else {
        otherAmount = roundCurrency(otherAmount + amt);
      }
    }

    // Derive totals strictly from actual items and actual recorded payments
    const derivedTotal =
      inv.items.length > 0
        ? roundCurrency(
            inv.items.reduce((sum, item) => sum + roundCurrency(Number(item.amount)), 0)
          )
        : roundCurrency(Number(inv.total_amount));

    const derivedPaid = roundCurrency(
      inv.payments.reduce((sum, p) => sum + roundCurrency(Number(p.amount)), 0)
    );

    const balance = Math.max(0, roundCurrency(derivedTotal - derivedPaid));

    let displayStatus: InvoiceStatus | "voided";
    if (inv.status === "voided") {
      displayStatus = "voided";
    } else if (inv.status === "draft") {
      displayStatus = "draft";
    } else {
      const state = getEffectiveInvoiceState(
        {
          status: inv.status,
          due_date: inv.due_date,
          total_amount: derivedTotal,
          amount_paid: derivedPaid,
          invoice_items: inv.items,
        },
        todayStr
      );
      displayStatus = state.displayStatus;
    }

    const row: MonthlyStatementRow = {
      id: inv.id,
      invoiceNumber: inv.invoice_number,
      billingMonth: monthKey,
      billingPeriodStart: inv.billing_period_start,
      billingPeriodEnd: inv.billing_period_end,
      dueDate: inv.due_date,
      unitId: inv.unit_id,
      unitCode: inv.unit_code,
      renteeId: inv.rentee_id,
      renteeName: inv.rentee_name,
      rentAmount,
      electricity,
      otherAmount,
      prepaidApplied,
      totalBilled: derivedTotal,
      amountPaid: derivedPaid,
      balance,
      displayStatus,
      isVoided,
      notes: inv.notes,
      items: inv.items,
      payments: inv.payments,
    };

    const list = byMonth.get(monthKey) ?? [];
    list.push(row);
    byMonth.set(monthKey, list);
  }

  const sortedMonthKeys = [...byMonth.keys()].sort((a, b) =>
    b.localeCompare(a)
  );

  return sortedMonthKeys.map((monthKey) => {
    const statements = (byMonth.get(monthKey) ?? []).sort((a, b) =>
      a.unitCode.localeCompare(b.unitCode)
    );

    let totalBilled = 0;
    let totalCollected = 0;
    let totalOutstanding = 0;
    let totalPrepaidApplied = 0;

    const statusCounts = {
      paid: 0,
      partial: 0,
      unpaid: 0,
      overdue: 0,
      voided: 0,
    };

    for (const stmt of statements) {
      if (stmt.isVoided) {
        statusCounts.voided += 1;
        continue;
      }

      totalBilled = roundCurrency(totalBilled + stmt.totalBilled);
      totalCollected = roundCurrency(totalCollected + stmt.amountPaid);
      totalOutstanding = roundCurrency(totalOutstanding + stmt.balance);
      totalPrepaidApplied = roundCurrency(
        totalPrepaidApplied + stmt.prepaidApplied
      );

      if (stmt.displayStatus === "paid") statusCounts.paid += 1;
      else if (stmt.displayStatus === "partial") statusCounts.partial += 1;
      else if (stmt.displayStatus === "overdue") statusCounts.overdue += 1;
      else statusCounts.unpaid += 1;
    }

    return {
      monthKey,
      monthLabel: formatBillingMonthLabel(monthKey),
      fullMonthLabel: formatFullMonthLabel(monthKey),
      year: monthKey.slice(0, 4),
      powerRate: rateByMonth.get(monthKey) ?? null,
      totalBilled,
      totalCollected,
      totalOutstanding,
      totalPrepaidApplied,
      statusCounts,
      statements,
    };
  });
}
