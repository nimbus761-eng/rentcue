import type {
  InvoiceStatus,
  ItemBillingMode,
  UtilityRate,
} from "@/types/database";

export const PAYMENT_METHODS = [
  "GCash",
  "Bank Transfer",
  "Cash",
  "Maya",
  "Check",
  "Other",
] as const;

export type PaymentMethodOption = (typeof PAYMENT_METHODS)[number];

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getManilaTodayDateString(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function getMonthDateBounds(todayStr: string): {
  monthStart: string;
  monthEnd: string;
  nextMonthDue: string;
} {
  const [yearStr, monthStr] = todayStr.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr); // 1-12

  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const nextMonthDate = new Date(Date.UTC(year, month, 5));
  const nextYear = nextMonthDate.getUTCFullYear();
  const nextMonth = String(nextMonthDate.getUTCMonth() + 1).padStart(2, "0");

  return {
    monthStart: `${year}-${String(month).padStart(2, "0")}-01`,
    monthEnd: `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
    nextMonthDue: `${nextYear}-${nextMonth}-05`,
  };
}

export function buildDateForMonthDay(
  referenceDateStr: string,
  dayOfMonth: number
): string {
  const [yearStr, monthStr] = referenceDateStr.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const clamped = Math.min(Math.max(1, Math.trunc(dayOfMonth)), maxDay);
  return `${year}-${String(month).padStart(2, "0")}-${String(clamped).padStart(2, "0")}`;
}

export function formatReadableDate(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const date = new Date(
    Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
  );
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function getRemainingBalance(
  totalAmount: number | string,
  amountPaid: number | string
): number {
  return Math.max(
    0,
    roundCurrency(Number(totalAmount) - Number(amountPaid))
  );
}

export function isInvoiceEffectivelyOverdue(
  invoice: {
    status: InvoiceStatus;
    due_date: string;
    total_amount: number | string;
    amount_paid: number | string;
  },
  todayStr: string = getManilaTodayDateString()
): boolean {
  if (invoice.status === "paid" || invoice.status === "draft") {
    return false;
  }
  const remaining = getRemainingBalance(
    invoice.total_amount,
    invoice.amount_paid
  );
  if (remaining <= 0) {
    return false;
  }
  return invoice.status === "overdue" || invoice.due_date < todayStr;
}

export type DisplayInvoiceStatus =
  | "paid"
  | "partial"
  | "unpaid"
  | "overdue"
  | "draft";

export function getDisplayInvoiceStatus(
  invoice: {
    status: InvoiceStatus;
    due_date: string;
    total_amount: number | string;
    amount_paid: number | string;
  },
  todayStr: string = getManilaTodayDateString()
): DisplayInvoiceStatus {
  if (invoice.status === "draft") return "draft";
  if (
    invoice.status === "paid" ||
    getRemainingBalance(invoice.total_amount, invoice.amount_paid) <= 0
  ) {
    return "paid";
  }
  if (isInvoiceEffectivelyOverdue(invoice, todayStr)) {
    return "overdue";
  }
  return invoice.status;
}

export const INVOICE_STATUS_STYLES: Record<
  DisplayInvoiceStatus,
  { label: string; className: string }
> = {
  paid: {
    label: "Paid",
    className: "bg-status-paid-bg text-status-paid-text",
  },
  partial: {
    label: "Partial",
    className: "bg-status-pending-bg text-status-pending-text",
  },
  unpaid: {
    label: "Unpaid",
    className: "bg-status-pending-bg text-status-pending-text",
  },
  overdue: {
    label: "Overdue",
    className: "bg-status-overdue-bg text-status-overdue-text",
  },
  draft: {
    label: "Draft",
    className: "border border-border bg-canvas text-muted",
  },
};

export function computeDefaultCoveragePeriod(
  billingPeriodStart: string,
  mode: ItemBillingMode
): string {
  const parts = billingPeriodStart.split("-");
  if (parts.length !== 3) {
    return mode === "one_time" ? "One-Time" : "";
  }

  const year = Number(parts[0]);
  const month = Number(parts[1]); // 1-12
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    return "";
  }

  const offsetMonths = mode === "prepaid" ? 1 : 0;
  const targetDate = new Date(Date.UTC(year, month - 1 + offsetMonths, 1));
  if (Number.isNaN(targetDate.getTime())) return "";

  const monthLabel = new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    year: "numeric",
  }).format(targetDate);

  return mode === "prepaid" ? `${monthLabel} (Prepaid)` : monthLabel;
}

export const BILLING_MODE_STYLES: Record<
  ItemBillingMode,
  { shortLabel: string; className: string }
> = {
  prepaid: {
    shortLabel: "PREPAID",
    className: "border border-ink/20 bg-ink/10 text-ink",
  },
  postpaid: {
    shortLabel: "POSTPAID",
    className:
      "border border-status-pending-text/25 bg-status-pending-bg text-status-pending-text",
  },
  one_time: {
    shortLabel: "ONE-TIME",
    className: "border border-border bg-canvas text-muted",
  },
};

export function formatBillingMonthLabel(billingMonth: string): string {
  const parts = billingMonth.split("-");
  if (parts.length !== 2) return billingMonth;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return billingMonth;
  const date = new Date(Date.UTC(year, month - 1, 1));
  if (Number.isNaN(date.getTime())) return billingMonth;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    year: "numeric",
  }).format(date);
}

export interface ResolvedMonthlyRate {
  rate: number;
  isFallback: boolean;
  matchedMonth: string | null;
}

export function resolveRateForBillingMonth(
  billingMonth: string,
  schedule: Pick<UtilityRate, "billing_month" | "rate_per_kwh">[],
  fallbackRate = 12.5
): ResolvedMonthlyRate {
  const exact = schedule.find((r) => r.billing_month === billingMonth);
  if (exact) {
    return {
      rate: Number(exact.rate_per_kwh),
      isFallback: false,
      matchedMonth: exact.billing_month,
    };
  }

  // Fallback to most recent logged month (preferring <= billingMonth, else latest overall)
  const sortedDesc = [...schedule].sort((a, b) =>
    b.billing_month.localeCompare(a.billing_month)
  );
  const prior = sortedDesc.find((r) => r.billing_month <= billingMonth);
  const chosen = prior ?? sortedDesc[0] ?? null;

  if (chosen) {
    return {
      rate: Number(chosen.rate_per_kwh),
      isFallback: true,
      matchedMonth: chosen.billing_month,
    };
  }

  return {
    rate: fallbackRate,
    isFallback: true,
    matchedMonth: null,
  };
}
