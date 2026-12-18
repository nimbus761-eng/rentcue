import { getManilaTodayDateString, roundCurrency } from "@/lib/billing-utils";
import type { InvoiceStatus } from "@/types/database";

export interface EffectiveInvoiceItemLike {
  amount: number | string;
  amount_paid?: number | string | null;
  is_paid?: boolean | null;
  is_pending_meter?: boolean | null;
  due_date?: string | null;
}

export interface EffectiveInvoiceLike {
  status: InvoiceStatus;
  due_date: string;
  total_amount: number | string;
  amount_paid: number | string;
  has_pending_items?: boolean | null;
  invoice_items?: EffectiveInvoiceItemLike[] | null;
}

export interface EffectiveInvoiceState {
  displayStatus: InvoiceStatus;
  isOverdue: boolean;
  nextDueDate: string;
  overdueAmount: number;
  unpaidItemCount: number;
}

export function getItemRemainingAmount(
  item: EffectiveInvoiceItemLike
): number {
  if (item.is_paid || item.is_pending_meter) return 0;
  return roundCurrency(
    Math.max(0, Number(item.amount) - Number(item.amount_paid ?? 0))
  );
}

export function isLineItemOverdue(
  item: EffectiveInvoiceItemLike,
  invoiceDueDate: string,
  todayStr: string = getManilaTodayDateString()
): boolean {
  if (item.is_paid || item.is_pending_meter) return false;
  const remaining = getItemRemainingAmount(item);
  if (remaining <= 0) return false;
  const effectiveDueDate = item.due_date || invoiceDueDate;
  return effectiveDueDate < todayStr;
}

export function getEffectiveInvoiceState(
  invoice: EffectiveInvoiceLike,
  todayStr: string = getManilaTodayDateString()
): EffectiveInvoiceState {
  if (invoice.status === "draft") {
    return {
      displayStatus: "draft",
      isOverdue: false,
      nextDueDate: invoice.due_date,
      overdueAmount: 0,
      unpaidItemCount: 0,
    };
  }

  const totalAmount = roundCurrency(Number(invoice.total_amount));
  const amountPaid = roundCurrency(Number(invoice.amount_paid));
  const items = invoice.invoice_items ?? [];

  // Fallback when invoice_items were not loaded
  if (items.length === 0) {
    const remaining = roundCurrency(Math.max(0, totalAmount - amountPaid));
    if (invoice.status === "paid" || remaining <= 0) {
      return {
        displayStatus: "paid",
        isOverdue: false,
        nextDueDate: invoice.due_date,
        overdueAmount: 0,
        unpaidItemCount: 0,
      };
    }

    const isOverdue = invoice.due_date < todayStr;
    return {
      displayStatus: isOverdue
        ? "overdue"
        : amountPaid > 0
          ? "partial"
          : "unpaid",
      isOverdue,
      nextDueDate: invoice.due_date,
      overdueAmount: isOverdue ? remaining : 0,
      unpaidItemCount: 1,
    };
  }

  const hasExplicitItemPayments = items.some(
    (item) => item.is_paid || Number(item.amount_paid ?? 0) > 0
  );

  // If invoice has a legacy lump-sum partial payment without item allocations,
  // simulate FIFO allocation by earliest due date so overdue checks stay accurate.
  const evaluatedItems = (() => {
    if (hasExplicitItemPayments || amountPaid <= 0) {
      return items.map((item) => ({
        item,
        effectiveDueDate: item.due_date || invoice.due_date,
        remaining: getItemRemainingAmount(item),
      }));
    }

    let pool = amountPaid;
    return [...items]
      .sort((a, b) =>
        (a.due_date || invoice.due_date).localeCompare(
          b.due_date || invoice.due_date
        )
      )
      .map((item) => {
        const effectiveDueDate = item.due_date || invoice.due_date;
        if (item.is_paid || item.is_pending_meter) {
          return { item, effectiveDueDate, remaining: 0 };
        }
        const itemAmt = roundCurrency(Math.max(0, Number(item.amount)));
        const applied = roundCurrency(Math.min(pool, itemAmt));
        pool = roundCurrency(pool - applied);
        return {
          item,
          effectiveDueDate,
          remaining: roundCurrency(Math.max(0, itemAmt - applied)),
        };
      });
  })();

  const unpaidItems = evaluatedItems.filter(
    (entry) => !entry.item.is_paid && entry.remaining > 0
  );

  const overdueItems = unpaidItems.filter(
    (entry) => entry.effectiveDueDate < todayStr
  );

  const isOverdue = overdueItems.length > 0;
  const overdueAmount = roundCurrency(
    overdueItems.reduce((sum, entry) => sum + entry.remaining, 0)
  );

  const nextDueDate =
    unpaidItems.length > 0
      ? [...unpaidItems]
          .map((entry) => entry.effectiveDueDate)
          .sort()[0]
      : invoice.due_date;

  let displayStatus: InvoiceStatus;
  if (invoice.status === "paid" || unpaidItems.length === 0) {
    displayStatus = "paid";
  } else if (isOverdue) {
    displayStatus = "overdue";
  } else if (amountPaid > 0) {
    displayStatus = "partial";
  } else {
    displayStatus = "unpaid";
  }

  return {
    displayStatus,
    isOverdue,
    nextDueDate,
    overdueAmount,
    unpaidItemCount: unpaidItems.length,
  };
}
