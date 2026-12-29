"use client";

import { useState, useTransition } from "react";
import { AlertCircle, CheckCircle2, Loader2, Wallet, X } from "lucide-react";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import { recordPaymentAction } from "@/app/actions/billing";
import {
  DEFAULT_PAYMENT_METHOD,
  formatReadableDate,
  getRemainingBalance,
  PAYMENT_METHODS,
  roundCurrency,
} from "@/lib/billing-utils";
import { formatPHP } from "@/lib/format";
import type { InvoiceWithDetails } from "./types";

interface RecordPaymentModalProps {
  invoice: InvoiceWithDetails | null;
  todayStr: string;
  onClose: () => void;
}

interface OpenItemEntry {
  id: string;
  description: string;
  dueDate: string;
  totalAmount: number;
  amountPaid: number;
  remaining: number;
}

export function RecordPaymentModal({
  invoice,
  todayStr,
  onClose,
}: RecordPaymentModalProps) {
  const remaining = invoice
    ? getRemainingBalance(invoice.total_amount, invoice.amount_paid)
    : 0;

  const openItems: OpenItemEntry[] = (invoice?.invoice_items ?? [])
    .filter((item) => !item.is_pending_meter && Number(item.amount) > 0)
    .map((item) => {
      const totalAmt = roundCurrency(Number(item.amount));
      const paidAmt = roundCurrency(Number(item.amount_paid ?? 0));
      const itemRem = item.is_paid
        ? 0
        : roundCurrency(Math.max(0, totalAmt - paidAmt));
      return {
        id: item.id,
        description: item.description,
        dueDate: item.due_date ?? invoice?.due_date ?? todayStr,
        totalAmount: totalAmt,
        amountPaid: paidAmt,
        remaining: itemRem,
      };
    })
    .filter((item) => item.remaining > 0)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const [selectedItemIds, setSelectedItemIds] = useState<string[]>(() =>
    openItems.map((it) => it.id)
  );
  const [amount, setAmount] = useState(
    invoice ? remaining.toFixed(2) : ""
  );
  const [paymentMethod, setPaymentMethod] = useState<string>(
    DEFAULT_PAYMENT_METHOD
  );
  const [referenceNo, setReferenceNo] = useState("");
  const [paidAt, setPaidAt] = useState(todayStr);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  function handleClose() {
    setPaymentMethod(DEFAULT_PAYMENT_METHOD);
    setReferenceNo("");
    setError(null);
    onClose();
  }

  if (!invoice) return null;

  // Group open items by due date for quick-select pills
  const dateGroupsMap = new Map<string, { ids: string[]; total: number }>();
  for (const item of openItems) {
    const entry = dateGroupsMap.get(item.dueDate) ?? { ids: [], total: 0 };
    entry.ids.push(item.id);
    entry.total = roundCurrency(entry.total + item.remaining);
    dateGroupsMap.set(item.dueDate, entry);
  }
  const dateGroups = [...dateGroupsMap.entries()].sort(([a], [b]) =>
    a.localeCompare(b)
  );
  const hasMultipleDueDates = dateGroups.length > 1;

  function applySelection(nextIds: string[]) {
    setSelectedItemIds(nextIds);
    const idSet = new Set(nextIds);
    const sum = roundCurrency(
      openItems
        .filter((it) => idSet.has(it.id))
        .reduce((acc, it) => acc + it.remaining, 0)
    );
    const capped = Math.min(sum, remaining);
    setAmount(capped > 0 ? capped.toFixed(2) : "");
  }

  function toggleItem(itemId: string) {
    const next = selectedItemIds.includes(itemId)
      ? selectedItemIds.filter((id) => id !== itemId)
      : [...selectedItemIds, itemId];
    applySelection(next);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!invoice) return;
    setError(null);

    const numericAmount = roundCurrency(Number(amount));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Enter a valid payment amount greater than ₱0.00.");
      return;
    }

    // Build item allocations from checked items (distributing manual partial amounts across checked items)
    let allocations: { invoiceItemId: string; amount: number }[] | undefined;

    if (openItems.length > 0 && selectedItemIds.length > 0) {
      const selectedSet = new Set(selectedItemIds);
      const checkedItems = openItems.filter((it) => selectedSet.has(it.id));
      const checkedTotal = roundCurrency(
        checkedItems.reduce((sum, it) => sum + it.remaining, 0)
      );

      if (numericAmount <= checkedTotal + 0.01) {
        let pool = numericAmount;
        const built: { invoiceItemId: string; amount: number }[] = [];
        for (const item of checkedItems) {
          if (pool <= 0) break;
          const applied = roundCurrency(Math.min(pool, item.remaining));
          if (applied > 0) {
            built.push({ invoiceItemId: item.id, amount: applied });
            pool = roundCurrency(pool - applied);
          }
        }
        if (built.length > 0) {
          allocations = built;
        }
      }
    }

    startTransition(async () => {
      showLoading("Saving payment…", "Recording receipt and updating balances");
      try {
        const result = await recordPaymentAction({
          invoiceId: invoice.id,
          amount: numericAmount,
          paymentMethod,
          referenceNo: referenceNo.trim() || null,
          paidAt,
          allocations,
        });

        if (!result.ok) {
          setError(result.error);
          return;
        }

        handleClose();
      } finally {
        hideLoading();
      }
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-payment-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
    >
      <div className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto scroll-smooth rounded-xl border border-[#CBD5DC] bg-[#FFFFFF] shadow-lg">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#CBD5DC] bg-[#FFFFFF] px-4 py-4 sm:px-6">
          <div>
            <p className="eyebrow">
              Payment Receipt
            </p>
            <h3
              id="record-payment-title"
              className="mt-0.5 text-base font-semibold text-[#1B2633]"
            >
              Record Payment
            </h3>
            <p className="mt-0.5 font-mono text-xs text-[#4B5D6B] tabular-nums">
              {invoice.invoice_number} · {invoice.unit?.unit_code ?? "Unit"} ·{" "}
              {invoice.rentee?.full_name ?? "Rentee"}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close payment modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#CBD5DC] bg-[#FFFFFF] text-[#4B5D6B] hover:text-[#1B2633]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Balance Summary Strip */}
        <div className="grid grid-cols-3 divide-x divide-[#CBD5DC] border-b border-[#CBD5DC] bg-[#FFFFFF]/65 text-center">
          <div className="px-3 py-3">
            <p className="text-[11px] text-[#4B5D6B]">Total Billed</p>
            <p className="mt-0.5 font-mono text-xs font-semibold text-[#1B2633] tabular-nums">
              {formatPHP(invoice.total_amount)}
            </p>
          </div>
          <div className="px-3 py-3">
            <p className="text-[11px] text-[#4B5D6B]">Already Paid</p>
            <p className="mt-0.5 font-mono text-xs font-semibold text-[#0F6D67] tabular-nums">
              {formatPHP(invoice.amount_paid)}
            </p>
          </div>
          <div className="px-3 py-3">
            <p className="text-[11px] text-[#4B5D6B]">Remaining</p>
            <p className="mt-0.5 font-mono text-xs font-semibold text-[#158A82] tabular-nums">
              {formatPHP(remaining)}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-4 py-4 sm:px-6 sm:py-5">
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#B91C1C]/20 bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#B91C1C]"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          ) : null}

          {/* Item-Level Allocation Checklist */}
          {openItems.length > 0 ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[#4B5D6B] uppercase">
                  Apply Payment To Charges
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => applySelection(openItems.map((it) => it.id))}
                    className="rounded border border-[#CBD5DC] bg-[#FFFFFF] px-2 py-0.5 text-[11px] font-medium text-[#1B2633] hover:border-[#158A82] hover:text-[#158A82]"
                  >
                    Select All Open Items
                  </button>
                  {hasMultipleDueDates
                    ? dateGroups.map(([groupDate, group]) => (
                        <button
                          key={groupDate}
                          type="button"
                          disabled={isPending}
                          onClick={() => applySelection(group.ids)}
                          className="rounded border border-[#158A82]/30 bg-[#158A82]/8 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#158A82] tabular-nums hover:bg-[#158A82] hover:text-white"
                        >
                          Select {formatReadableDate(groupDate)} Due (
                          {formatPHP(group.total)})
                        </button>
                      ))
                    : null}
                </div>
              </div>

              <div className="divide-y divide-[#CBD5DC] overflow-hidden rounded-lg border border-[#CBD5DC] bg-[#FFFFFF]/45">
                {openItems.map((item) => {
                  const checked = selectedItemIds.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors ${
                        checked ? "bg-[#FFFFFF]" : "opacity-65 hover:opacity-90"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isPending}
                          onChange={() => toggleItem(item.id)}
                          className="h-4 w-4 rounded border-[#CBD5DC] accent-[#158A82]"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#1B2633]">
                            {item.description}
                          </p>
                          <p className="font-mono text-[10px] text-[#4B5D6B] tabular-nums">
                            Due {formatReadableDate(item.dueDate)}
                            {item.amountPaid > 0
                              ? ` · Paid ${formatPHP(item.amountPaid)}`
                              : ""}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-semibold text-[#1B2633] tabular-nums">
                        {formatPHP(item.remaining)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="payment-amount"
                className="block text-xs font-semibold text-[#1B2633]"
              >
                Payment Amount (PHP)
              </label>
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  setSelectedItemIds(openItems.map((it) => it.id));
                  setAmount(remaining.toFixed(2));
                }}
                className="text-[11px] font-medium text-[#158A82] transition-colors hover:text-[#0F6D67]"
              >
                Pay Full Remaining Balance
              </button>
            </div>
            <div className="flex h-10 items-center overflow-hidden rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] focus-within:border-[#158A82] focus-within:ring-1 focus-within:ring-accent">
              <span className="flex h-full items-center border-r border-[#CBD5DC] bg-[#FFFFFF] px-3 font-mono text-sm font-semibold text-[#4B5D6B]">
                ₱
              </span>
              <input
                id="payment-amount"
                type="number"
                min="0.01"
                max={remaining.toFixed(2)}
                step="0.01"
                required
                disabled={isPending}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-full w-full bg-transparent px-3 font-mono text-sm font-semibold text-[#1B2633] tabular-nums focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="payment-method"
                className="block text-xs font-medium text-[#4B5D6B]"
              >
                Payment Method
              </label>
              <select
                id="payment-method"
                required
                disabled={isPending}
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="h-10 w-full rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] px-3 text-sm text-[#1B2633] focus:border-[#158A82] focus:outline-none"
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="payment-date"
                className="block text-xs font-medium text-[#4B5D6B]"
              >
                Payment Date
              </label>
              <input
                id="payment-date"
                type="date"
                required
                disabled={isPending}
                value={paidAt}
                onChange={(e) => setPaidAt(e.target.value)}
                className="h-10 w-full rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] px-3 font-mono text-xs text-[#1B2633] tabular-nums focus:border-[#158A82] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="payment-ref"
              className="block text-xs font-medium text-[#4B5D6B]"
            >
              Reference Number (Optional)
            </label>
            <input
              id="payment-ref"
              type="text"
              disabled={isPending}
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder="e.g. GCash Ref #1029384756 or BPI Transfer ID"
              className="h-10 w-full rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] px-3 font-mono text-xs text-[#1B2633] placeholder:font-sans placeholder:text-[#4B5D6B]/70 focus:border-[#158A82] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#CBD5DC] pt-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={isPending}
              className="h-9 rounded-lg border border-[#CBD5DC] bg-[#FFFFFF] px-4 text-xs font-medium text-[#1B2633] hover:border-[#2D3E52]/30"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#158A82] px-4 text-xs font-medium text-white transition-colors hover:bg-[#0F6D67] disabled:opacity-60"
            >
              {isPending ? (
                <>
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  Saving Receipt...
                </>
              ) : (
                <>
                  {Number(amount) >= remaining ? (
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Record Payment
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
