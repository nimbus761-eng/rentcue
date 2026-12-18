"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  Check,
  Loader2,
  Lock,
  Plus,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  updateInvoiceAction,
  type UpdateInvoiceInput,
} from "@/app/actions/billing";
import {
  BILLING_MODE_STYLES,
  computeDefaultCoveragePeriod,
  roundCurrency,
} from "@/lib/billing-utils";
import { formatMeterReading, formatPHP } from "@/lib/format";
import type {
  ConsumptionMode,
  InvoiceItemType,
  ItemBillingMode,
} from "@/types/database";
import type { InvoiceWithDetails } from "./types";

function nextBillingMode(current: ItemBillingMode): ItemBillingMode {
  if (current === "prepaid") return "postpaid";
  if (current === "postpaid") return "one_time";
  return "prepaid";
}

interface EditInvoiceModalProps {
  invoice: InvoiceWithDetails | null;
  latestGlobalRate: number | null;
  onClose: () => void;
}

interface EditableItemRow {
  localId: string;
  item_type: InvoiceItemType;
  description: string;
  consumption_mode: ConsumptionMode;
  prev_reading: string;
  curr_reading: string;
  prev_reading_date: string;
  curr_reading_date: string;
  consumption: string;
  unit_rate: string;
  amount: string;
  due_date: string;
  is_pending_meter: boolean;
  billing_mode: ItemBillingMode;
  coverage_period: string;
}

export function EditInvoiceModal({
  invoice,
  latestGlobalRate,
  onClose,
}: EditInvoiceModalProps) {
  const [periodStart, setPeriodStart] = useState(
    invoice?.billing_period_start ?? ""
  );
  const [periodEnd, setPeriodEnd] = useState(invoice?.billing_period_end ?? "");
  const [dueDate, setDueDate] = useState(invoice?.due_date ?? "");
  const [notes, setNotes] = useState(invoice?.notes ?? "");

  const [items, setItems] = useState<EditableItemRow[]>(
    (invoice?.invoice_items ?? []).map((item, idx) => ({
      localId: item.id || `item-${idx}`,
      item_type: item.item_type,
      description: item.description,
      consumption_mode:
        item.consumption_mode ??
        (item.item_type === "electricity" &&
        !item.is_pending_meter &&
        item.prev_reading === null &&
        item.consumption !== null
          ? "direct_kwh"
          : "meter_readings"),
      prev_reading:
        item.prev_reading !== null ? String(item.prev_reading) : "0",
      curr_reading: item.curr_reading !== null ? String(item.curr_reading) : "",
      prev_reading_date: item.prev_reading_date ?? "",
      curr_reading_date: item.curr_reading_date ?? "",
      consumption: item.consumption !== null ? String(item.consumption) : "",
      unit_rate:
        item.unit_rate !== null
          ? String(item.unit_rate)
          : latestGlobalRate !== null
            ? String(latestGlobalRate)
            : "",
      amount: String(item.amount),
      due_date: item.due_date ?? invoice?.due_date ?? "",
      is_pending_meter: Boolean(item.is_pending_meter),
      billing_mode: item.billing_mode ?? "postpaid",
      coverage_period:
        item.coverage_period ??
        computeDefaultCoveragePeriod(
          invoice?.billing_period_start ?? "",
          item.billing_mode ?? "postpaid"
        ),
    }))
  );

  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!invoice) return null;

  function updateRow(
    localId: string,
    patch: Partial<EditableItemRow>
  ) {
    setItems((prev) =>
      prev.map((row) => (row.localId === localId ? { ...row, ...patch } : row))
    );
  }

  function addRow() {
    setItems((prev) => [
      ...prev,
      {
        localId: `new-${Date.now()}-${prev.length}`,
        item_type: "custom",
        description: "",
        consumption_mode: "meter_readings",
        prev_reading: "0",
        curr_reading: "",
        prev_reading_date: "",
        curr_reading_date: "",
        consumption: "",
        unit_rate: latestGlobalRate !== null ? String(latestGlobalRate) : "",
        amount: "0",
        due_date: dueDate,
        is_pending_meter: false,
        billing_mode: "one_time",
        coverage_period: computeDefaultCoveragePeriod(periodStart, "one_time"),
      },
    ]);
  }

  function removeRow(localId: string) {
    setItems((prev) => prev.filter((row) => row.localId !== localId));
  }

  function computeRowAmount(row: EditableItemRow): number {
    if (row.item_type === "electricity") {
      if (row.is_pending_meter) return 0;
      const rate = Number(row.unit_rate);
      if (!Number.isFinite(rate) || rate < 0) return 0;
      if (row.consumption_mode === "direct_kwh") {
        const consumed = Number(row.consumption);
        if (row.consumption === "" || !Number.isFinite(consumed) || consumed < 0) {
          return 0;
        }
        return roundCurrency(consumed * rate);
      }
      const prev = Number(row.prev_reading);
      const curr = Number(row.curr_reading);
      if (
        row.curr_reading === "" ||
        !Number.isFinite(prev) ||
        !Number.isFinite(curr) ||
        curr < prev
      ) {
        return 0;
      }
      return roundCurrency((curr - prev) * rate);
    }
    const amt = Number(row.amount);
    return Number.isFinite(amt) ? roundCurrency(amt) : 0;
  }

  const computedTotal = roundCurrency(
    items.reduce((sum, row) => sum + computeRowAmount(row), 0)
  );
  const amountPaid = roundCurrency(Number(invoice.amount_paid));
  const projectedRemaining = Math.max(
    0,
    roundCurrency(computedTotal - amountPaid)
  );

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!invoice) return;
    setError(null);

    if (items.length === 0) {
      setError("Statement must contain at least one line item.");
      return;
    }

    const payloadItems: UpdateInvoiceInput["items"] = [];

    for (const row of items) {
      if (row.item_type === "electricity") {
        if (row.is_pending_meter) {
          payloadItems.push({
            item_type: "electricity",
            description:
              row.description.trim() || "Electricity (Pending Meter Reading)",
            prev_reading:
              row.consumption_mode === "meter_readings" &&
              row.prev_reading !== ""
                ? Number(row.prev_reading)
                : null,
            curr_reading: null,
            prev_reading_date: null,
            curr_reading_date: null,
            consumption: null,
            consumption_mode: row.consumption_mode,
            unit_rate: null,
            amount: 0,
            due_date: row.due_date || null,
            is_pending_meter: true,
            billing_mode: row.billing_mode,
            coverage_period: row.coverage_period.trim() || null,
          });
        } else if (row.consumption_mode === "direct_kwh") {
          if (row.consumption.trim() === "") {
            setError(
              "Enter kWh consumed for electricity or mark it as pending."
            );
            return;
          }
          const consumed = roundCurrency(Number(row.consumption));
          const rate = Number(row.unit_rate);
          if (!Number.isFinite(consumed) || consumed < 0) {
            setError("kWh consumed must be 0 or greater.");
            return;
          }
          if (!Number.isFinite(rate) || rate < 0) {
            setError("Electricity rate per kWh cannot be negative.");
            return;
          }
          const amt = roundCurrency(consumed * rate);
          const formattedKwh = consumed.toLocaleString("en-PH", {
            maximumFractionDigits: 2,
          });
          const formattedRate = rate.toLocaleString("en-PH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 4,
          });
          payloadItems.push({
            item_type: "electricity",
            description:
              row.description.trim() ||
              `Electricity Usage (${formattedKwh} kWh @ ₱${formattedRate}/kWh)`,
            prev_reading: null,
            curr_reading: null,
            prev_reading_date: null,
            curr_reading_date: null,
            consumption: consumed,
            consumption_mode: "direct_kwh",
            unit_rate: rate,
            amount: amt,
            due_date: row.due_date || null,
            is_pending_meter: false,
            billing_mode: row.billing_mode,
            coverage_period: row.coverage_period.trim() || null,
          });
        } else {
          if (row.curr_reading.trim() === "") {
            setError(
              "Enter the current meter reading for electricity or mark it as pending."
            );
            return;
          }
          const prev = Number(row.prev_reading);
          const curr = Number(row.curr_reading);
          const rate = Number(row.unit_rate);
          if (curr < prev) {
            setError(
              "Current electric meter reading cannot be lower than previous reading."
            );
            return;
          }
          const consumed = roundCurrency(curr - prev);
          const amt = roundCurrency(consumed * rate);
          payloadItems.push({
            item_type: "electricity",
            description:
              row.description.trim() ||
              `Electricity (${consumed.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kWh @ ₱${rate}/kWh)`,
            prev_reading: prev,
            curr_reading: curr,
            prev_reading_date: row.prev_reading_date || null,
            curr_reading_date: row.curr_reading_date || null,
            consumption: consumed,
            consumption_mode: "meter_readings",
            unit_rate: rate,
            amount: amt,
            due_date: row.due_date || null,
            is_pending_meter: false,
            billing_mode: row.billing_mode,
            coverage_period: row.coverage_period.trim() || null,
          });
        }
      } else {
        if (!row.description.trim()) {
          setError("Every line item must have a description.");
          return;
        }
        payloadItems.push({
          item_type: row.item_type,
          description: row.description.trim(),
          amount: roundCurrency(Number(row.amount)),
          due_date: row.due_date || null,
          is_pending_meter: false,
          billing_mode: row.billing_mode,
          coverage_period: row.coverage_period.trim() || null,
        });
      }
    }

    startTransition(async () => {
      const res = await updateInvoiceAction({
        invoiceId: invoice.id,
        billingPeriodStart: periodStart,
        billingPeriodEnd: periodEnd,
        dueDate,
        notes: notes.trim() || null,
        items: payloadItems,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      onClose();
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-invoice-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
    >
      <div className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-3xl overflow-y-auto scroll-smooth rounded-xl border border-border bg-surface shadow-lg">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-border bg-surface px-4 py-4 sm:px-6">
          <div>
            <p className="eyebrow">
              Edit Statement
            </p>
            <h3
              id="edit-invoice-title"
              className="mt-0.5 font-mono text-base font-semibold text-ink tabular-nums"
            >
              {invoice.invoice_number} · {invoice.unit?.unit_code ?? "Unit"} ·{" "}
              {invoice.rentee?.full_name ?? "Rentee"}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close edit statement modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-canvas text-muted hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 px-4 py-4 sm:px-6 sm:py-5">
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-status-overdue-text/20 bg-status-overdue-bg px-3.5 py-2.5 text-xs text-status-overdue-text"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          ) : null}

          {/* Statement Dates */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-ink">
                Period Start
              </label>
              <input
                type="date"
                required
                disabled={isPending}
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-canvas/40 px-2.5 font-mono text-xs text-ink tabular-nums focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-ink">
                Period End
              </label>
              <input
                type="date"
                required
                disabled={isPending}
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-canvas/40 px-2.5 font-mono text-xs text-ink tabular-nums focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-ink">
                Default Due Date
              </label>
              <input
                type="date"
                required
                disabled={isPending}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-canvas/40 px-2.5 font-mono text-xs text-ink tabular-nums focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-wide text-ink uppercase">
                Line Items ({items.length})
              </p>
              <button
                type="button"
                onClick={addRow}
                disabled={isPending}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-canvas px-3 text-xs font-medium text-ink hover:border-accent/40 hover:text-accent"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Line Item
              </button>
            </div>

            <div className="space-y-2.5">
              {items.map((row) => {
                const isElec = row.item_type === "electricity";
                const isDirectKwh = row.consumption_mode === "direct_kwh";
                const elecConsumed =
                  isElec && !row.is_pending_meter
                    ? isDirectKwh
                      ? row.consumption !== "" &&
                        Number.isFinite(Number(row.consumption)) &&
                        Number(row.consumption) >= 0
                        ? roundCurrency(Number(row.consumption))
                        : null
                      : row.curr_reading !== "" &&
                          Number(row.curr_reading) >= Number(row.prev_reading)
                        ? roundCurrency(
                            Number(row.curr_reading) - Number(row.prev_reading)
                          )
                        : null
                    : null;

                return (
                  <div
                    key={row.localId}
                    className="space-y-2.5 rounded-lg border border-border bg-canvas/35 p-3"
                  >
                    <div className="grid gap-2 sm:grid-cols-12">
                      <div className="sm:col-span-3">
                        <select
                          value={row.item_type}
                          disabled={isPending}
                          onChange={(e) =>
                            updateRow(row.localId, {
                              item_type: e.target.value as InvoiceItemType,
                              is_pending_meter: false,
                            })
                          }
                          className="h-8 w-full rounded-md border border-border bg-surface px-2 text-xs text-ink focus:border-accent focus:outline-none"
                        >
                          <option value="base_rent">Base Rent</option>
                          <option value="electricity">Electricity</option>
                          <option value="recurring">Recurring Fee</option>
                          <option value="custom">Custom / Credit</option>
                        </select>
                      </div>

                      <div className="sm:col-span-4">
                        <input
                          type="text"
                          required
                          disabled={isPending}
                          value={row.description}
                          onChange={(e) =>
                            updateRow(row.localId, {
                              description: e.target.value,
                            })
                          }
                          placeholder="Line item description"
                          className="h-8 w-full rounded-md border border-border bg-surface px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <input
                          type="date"
                          disabled={isPending}
                          value={row.due_date}
                          onChange={(e) =>
                            updateRow(row.localId, { due_date: e.target.value })
                          }
                          title="Item Due Date"
                          className="h-8 w-full rounded-md border border-border bg-surface px-1.5 font-mono text-[11px] text-ink tabular-nums focus:border-accent focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 sm:col-span-3">
                        {isElec ? (
                          <span className="flex h-8 flex-1 items-center justify-end gap-1 rounded-md border border-dashed border-[#CBD5DC] bg-[#F4F7F8] px-2 font-mono text-xs font-semibold text-[#1B2633] tabular-nums">
                            <Lock
                              className="h-2.5 w-2.5 text-[#4B5D6B]"
                              aria-hidden="true"
                            />
                            {row.is_pending_meter
                              ? "Pending"
                              : formatPHP(computeRowAmount(row))}
                          </span>
                        ) : (
                          <div className="flex h-8 w-full items-center overflow-hidden rounded-md border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] focus-within:border-[#158A82]">
                            <span className="flex h-full items-center border-r border-[#CBD5DC] bg-[#FFFFFF] px-1.5 font-mono text-[11px] font-semibold text-[#4B5D6B]">
                              ₱
                            </span>
                            <input
                              type="number"
                              step="0.01"
                              required
                              disabled={isPending}
                              value={row.amount}
                              onChange={(e) =>
                                updateRow(row.localId, { amount: e.target.value })
                              }
                              placeholder="0.00"
                              className="h-full w-full bg-transparent px-2 text-right font-mono text-xs text-[#1B2633] tabular-nums focus:outline-none"
                            />
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={isPending || items.length <= 1}
                          onClick={() => removeRow(row.localId)}
                          aria-label="Remove line item"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-muted hover:bg-status-overdue-bg hover:text-status-overdue-text disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Billing Mode & Coverage Period Row */}
                    <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          const nextMode = nextBillingMode(row.billing_mode);
                          updateRow(row.localId, {
                            billing_mode: nextMode,
                            coverage_period: computeDefaultCoveragePeriod(
                              periodStart,
                              nextMode
                            ),
                          });
                        }}
                        title="Click to switch Prepaid / Postpaid / One-Time"
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase transition-colors ${
                          BILLING_MODE_STYLES[row.billing_mode].className
                        }`}
                      >
                        {BILLING_MODE_STYLES[row.billing_mode].shortLabel}
                      </button>

                      <input
                        type="text"
                        disabled={isPending}
                        value={row.coverage_period}
                        onChange={(e) =>
                          updateRow(row.localId, {
                            coverage_period: e.target.value,
                          })
                        }
                        placeholder="Coverage period (e.g. Jan 2027)"
                        className="h-7 w-44 rounded-md border border-border bg-surface px-2 font-mono text-[11px] text-ink focus:border-accent focus:outline-none"
                      />
                    </div>

                    {isElec ? (
                      <div className="space-y-2 border-t border-border/70 pt-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="flex items-center gap-1 text-[11px] font-medium text-accent">
                              <Zap className="h-3 w-3" aria-hidden="true" />
                              Electricity Input
                            </span>
                            <div
                              role="tablist"
                              aria-label="Electricity calculation mode"
                              className="inline-flex rounded-md border border-border bg-surface p-0.5"
                            >
                              <button
                                type="button"
                                role="tab"
                                aria-selected={!isDirectKwh}
                                disabled={isPending}
                                onClick={() =>
                                  updateRow(row.localId, {
                                    consumption_mode: "meter_readings",
                                  })
                                }
                                className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                                  !isDirectKwh
                                    ? "bg-ink text-canvas"
                                    : "text-muted hover:text-ink"
                                }`}
                              >
                                Meter Readings (Prev → Curr)
                              </button>
                              <button
                                type="button"
                                role="tab"
                                aria-selected={isDirectKwh}
                                disabled={isPending}
                                onClick={() =>
                                  updateRow(row.localId, {
                                    consumption_mode: "direct_kwh",
                                  })
                                }
                                className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                                  isDirectKwh
                                    ? "bg-accent text-white"
                                    : "text-muted hover:text-ink"
                                }`}
                              >
                                Direct kWh Consumed
                              </button>
                            </div>
                          </div>

                          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-status-pending-text">
                            <input
                              type="checkbox"
                              checked={row.is_pending_meter}
                              disabled={isPending}
                              onChange={(e) =>
                                updateRow(row.localId, {
                                  is_pending_meter: e.target.checked,
                                })
                              }
                              className="h-3.5 w-3.5 rounded border-border accent-accent"
                            />
                            Pending meter reading
                          </label>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-4">
                          {isDirectKwh ? (
                            <div className="sm:col-span-2">
                              <label className="block text-[10px] text-muted">
                                kWh Consumed
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                disabled={isPending || row.is_pending_meter}
                                value={
                                  row.is_pending_meter ? "" : row.consumption
                                }
                                onChange={(e) =>
                                  updateRow(row.localId, {
                                    consumption: e.target.value,
                                  })
                                }
                                placeholder={
                                  row.is_pending_meter ? "Pending" : "0.00"
                                }
                                className="mt-0.5 h-8 w-full rounded-md border border-border bg-surface px-2 font-mono text-xs text-ink tabular-nums disabled:bg-canvas/60"
                              />
                            </div>
                          ) : (
                            <>
                              <div>
                                <label className="block text-[10px] text-muted">
                                  Prev (kWh)
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  disabled={isPending}
                                  value={row.prev_reading}
                                  onChange={(e) =>
                                    updateRow(row.localId, {
                                      prev_reading: e.target.value,
                                    })
                                  }
                                  className="mt-0.5 h-8 w-full rounded-md border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] px-2 font-mono text-xs text-ink tabular-nums"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] text-muted">
                                  Curr (kWh)
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  disabled={isPending || row.is_pending_meter}
                                  value={
                                    row.is_pending_meter ? "" : row.curr_reading
                                  }
                                  onChange={(e) =>
                                    updateRow(row.localId, {
                                      curr_reading: e.target.value,
                                    })
                                  }
                                  placeholder={
                                    row.is_pending_meter ? "Pending" : "0.00"
                                  }
                                  className="mt-0.5 h-8 w-full rounded-md border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] px-2 font-mono text-xs text-ink tabular-nums disabled:bg-canvas/60"
                                />
                              </div>
                            </>
                          )}

                          <div>
                            <label className="block text-[10px] text-muted">
                              Rate (₱/kWh)
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.0001"
                              disabled={isPending || row.is_pending_meter}
                              value={row.is_pending_meter ? "" : row.unit_rate}
                              onChange={(e) =>
                                updateRow(row.localId, {
                                  unit_rate: e.target.value,
                                })
                              }
                              placeholder={
                                row.is_pending_meter
                                  ? "Pending"
                                  : latestGlobalRate !== null
                                    ? String(latestGlobalRate)
                                    : "Enter ₱/kWh"
                              }
                              className="mt-0.5 h-8 w-full rounded-md border border-border bg-surface px-2 font-mono text-xs text-ink tabular-nums disabled:bg-canvas/60"
                            />
                          </div>

                          <div className="flex flex-col justify-end rounded-md border border-dashed border-[#CBD5DC] bg-[#F4F7F8] px-2.5 py-1.5">
                            <span className="flex items-center justify-between text-[10px] text-[#4B5D6B]">
                              <span>Consumed</span>
                              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                            </span>
                            <span className="font-mono text-xs font-semibold text-[#1B2633] tabular-nums">
                              {row.is_pending_meter
                                ? "Pending"
                                : elecConsumed !== null
                                  ? formatMeterReading(elecConsumed)
                                  : "—"}
                            </span>
                          </div>
                        </div>

                        {!isDirectKwh ? (
                          <div className="grid gap-2 sm:grid-cols-2">
                            <div>
                              <label className="block text-[10px] text-muted">
                                Prev. Reading Date (Optional)
                              </label>
                              <div className="mt-0.5 flex h-8 items-center overflow-hidden rounded-md border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF]">
                                <input
                                  type="date"
                                  disabled={isPending || row.is_pending_meter}
                                  value={
                                    row.is_pending_meter
                                      ? ""
                                      : row.prev_reading_date
                                  }
                                  onChange={(e) =>
                                    updateRow(row.localId, {
                                      prev_reading_date: e.target.value,
                                    })
                                  }
                                  className="h-full w-full bg-transparent px-2 font-mono text-[11px] text-ink tabular-nums focus:outline-none disabled:bg-canvas/60"
                                />
                                {row.prev_reading_date &&
                                !row.is_pending_meter ? (
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() =>
                                      updateRow(row.localId, {
                                        prev_reading_date: "",
                                      })
                                    }
                                    aria-label="Clear previous reading date"
                                    className="flex h-full items-center border-l border-[#CBD5DC] px-1.5 text-muted hover:text-[#B91C1C]"
                                  >
                                    <X
                                      className="h-3 w-3"
                                      aria-hidden="true"
                                    />
                                  </button>
                                ) : null}
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] text-muted">
                                Curr. Reading Date
                              </label>
                              <input
                                type="date"
                                disabled={isPending || row.is_pending_meter}
                                value={
                                  row.is_pending_meter
                                    ? ""
                                    : row.curr_reading_date
                                }
                                onChange={(e) =>
                                  updateRow(row.localId, {
                                    curr_reading_date: e.target.value,
                                  })
                                }
                                className="mt-0.5 h-8 w-full rounded-md border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] px-2 font-mono text-[11px] text-ink tabular-nums disabled:bg-canvas/60"
                              />
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-ink">
              Statement Notes (Optional)
            </label>
            <textarea
              rows={2}
              disabled={isPending}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-border bg-canvas/40 px-3 py-2 text-xs text-ink focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>

          {/* Footer Totals & Submit */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
            <div className="flex flex-wrap items-center gap-5 text-xs">
              <div>
                <p className="text-[10px] text-muted uppercase">New Total</p>
                <p className="font-mono text-base font-semibold text-ink tabular-nums">
                  {formatPHP(computedTotal)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-muted uppercase">Paid</p>
                <p className="font-mono text-sm font-semibold text-status-paid-text tabular-nums">
                  {formatPHP(amountPaid)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-muted uppercase">Remaining</p>
                <p className="font-mono text-sm font-semibold text-accent tabular-nums">
                  {formatPHP(projectedRemaining)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isPending}
                className="h-9 rounded-lg border border-border bg-canvas px-4 text-xs font-medium text-ink hover:border-ink/30"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending || computedTotal < 0}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-60"
              >
                {isPending ? (
                  <>
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    Saving Statement...
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Save Statement
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
