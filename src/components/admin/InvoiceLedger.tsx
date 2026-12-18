"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Gauge,
  Loader2,
  Pencil,
  Receipt,
  Trash2,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import {
  completePendingMeterAction,
  deletePaymentAction,
  updatePaymentAction,
  voidUnpaidInvoiceAction,
} from "@/app/actions/billing";
import {
  BILLING_MODE_STYLES,
  formatBillingMonthLabel,
  formatReadableDate,
  getRemainingBalance,
  INVOICE_STATUS_STYLES,
  PAYMENT_METHODS,
  resolveRateForBillingMonth,
  roundCurrency,
} from "@/lib/billing-utils";
import {
  getEffectiveInvoiceState,
  isLineItemOverdue,
} from "@/lib/billing/status";
import { formatKwhRate, formatMeterReading, formatPHP } from "@/lib/format";
import type { ConsumptionMode, UtilityRate } from "@/types/database";
import { EditInvoiceModal } from "./EditInvoiceModal";
import { RecordPaymentModal } from "./RecordPaymentModal";
import type { InvoiceWithDetails } from "./types";

interface InvoiceLedgerProps {
  invoices: InvoiceWithDetails[];
  monthlyRates: UtilityRate[];
  latestGlobalRate: number | null;
  todayStr: string;
  onCreateNew?: () => void;
}

type FilterTab = "all" | "unpaid" | "partial" | "overdue" | "paid";

const ITEM_TYPE_LABELS: Record<string, string> = {
  base_rent: "Base Rent",
  electricity: "Electricity",
  recurring: "Recurring",
  custom: "Custom",
};

interface PendingMeterDraft {
  invoiceId: string;
  itemId: string;
  consumptionMode: ConsumptionMode;
  prevReading: string;
  currReading: string;
  prevReadingDate: string;
  currReadingDate: string;
  consumption: string;
  unitRate: string;
  dueDate: string;
  rateSourceLabel: string;
}

interface PaymentEditDraft {
  paymentId: string;
  amount: string;
  paymentMethod: string;
  referenceNo: string;
  paidAt: string;
}

export function InvoiceLedger({
  invoices,
  monthlyRates,
  latestGlobalRate,
  todayStr,
  onCreateNew,
}: InvoiceLedgerProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [paymentModalInvoice, setPaymentModalInvoice] =
    useState<InvoiceWithDetails | null>(null);
  const [editingInvoice, setEditingInvoice] =
    useState<InvoiceWithDetails | null>(null);
  const [confirmVoidId, setConfirmVoidId] = useState<string | null>(null);
  const [meterDraft, setMeterDraft] = useState<PendingMeterDraft | null>(null);
  const [meterError, setMeterError] = useState<string | null>(null);
  const [paymentDraft, setPaymentDraft] = useState<PaymentEditDraft | null>(
    null
  );
  const [confirmDeletePaymentId, setConfirmDeletePaymentId] = useState<
    string | null
  >(null);
  const [paymentEditError, setPaymentEditError] = useState<string | null>(null);
  const [ledgerError, setLedgerError] = useState<string | null>(null);
  const [isMutating, startTransition] = useTransition();

  function matchesTab(invoice: InvoiceWithDetails, tab: FilterTab): boolean {
    const state = getEffectiveInvoiceState(invoice, todayStr);
    if (tab === "all") return true;
    if (tab === "overdue") return state.isOverdue;
    if (tab === "paid") return state.displayStatus === "paid";
    if (tab === "partial") return state.displayStatus === "partial";
    if (tab === "unpaid") return state.displayStatus === "unpaid";
    return true;
  }

  const tabs: { key: FilterTab; label: string; count: number }[] = [
    { key: "all", label: "All", count: invoices.length },
    {
      key: "unpaid",
      label: "Unpaid",
      count: invoices.filter((i) => matchesTab(i, "unpaid")).length,
    },
    {
      key: "partial",
      label: "Partial",
      count: invoices.filter((i) => matchesTab(i, "partial")).length,
    },
    {
      key: "overdue",
      label: "Overdue",
      count: invoices.filter((i) => matchesTab(i, "overdue")).length,
    },
    {
      key: "paid",
      label: "Paid",
      count: invoices.filter((i) => matchesTab(i, "paid")).length,
    },
  ];

  const filteredInvoices = invoices.filter((inv) => matchesTab(inv, activeTab));

  function toggleExpand(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function openMeterForm(
    invoice: InvoiceWithDetails,
    item: InvoiceWithDetails["invoice_items"][number]
  ) {
    setMeterError(null);
    const statementMonth = invoice.billing_period_start.slice(0, 7);
    const matched = resolveRateForBillingMonth(
      statementMonth,
      monthlyRates
    );
    const rateSourceLabel =
      matched.rate !== null
        ? `Pre-filled from ${formatBillingMonthLabel(statementMonth)} rate`
        : matched.referenceRate !== null && matched.referenceMonth
          ? `No rate set for ${formatBillingMonthLabel(statementMonth)} (Ref: ${matched.referenceMonth} ₱${matched.referenceRate.toFixed(2)}/kWh)`
          : `No power rate set for ${formatBillingMonthLabel(statementMonth)} — enter ₱/kWh`;

    setMeterDraft({
      invoiceId: invoice.id,
      itemId: item.id,
      consumptionMode: item.consumption_mode ?? "meter_readings",
      prevReading: String(item.prev_reading ?? 0),
      currReading: "",
      prevReadingDate:
        item.prev_reading_date ??
        invoice.unit?.last_electric_reading_date ??
        "",
      currReadingDate: todayStr,
      consumption: "",
      unitRate: matched.rate !== null ? String(matched.rate) : "",
      dueDate: item.due_date ?? invoice.due_date,
      rateSourceLabel,
    });
  }

  function handleSavePendingMeter(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!meterDraft) return;
    setMeterError(null);

    startTransition(async () => {
      const isDirect = meterDraft.consumptionMode === "direct_kwh";
      const res = await completePendingMeterAction({
        invoiceId: meterDraft.invoiceId,
        itemId: meterDraft.itemId,
        consumptionMode: meterDraft.consumptionMode,
        prevReading: isDirect ? null : Number(meterDraft.prevReading),
        currReading: isDirect ? null : Number(meterDraft.currReading),
        prevReadingDate: isDirect ? null : meterDraft.prevReadingDate || null,
        currReadingDate: isDirect ? null : meterDraft.currReadingDate || null,
        consumption: isDirect ? Number(meterDraft.consumption) : null,
        unitRate: Number(meterDraft.unitRate),
        dueDate: meterDraft.dueDate || null,
      });

      if (!res.ok) {
        setMeterError(res.error);
        return;
      }

      setMeterDraft(null);
    });
  }

  function handleConfirmVoid(invoiceId: string) {
    setLedgerError(null);
    startTransition(async () => {
      const res = await voidUnpaidInvoiceAction(invoiceId);
      if (!res.ok) {
        setLedgerError(res.error);
        return;
      }
      setConfirmVoidId(null);
    });
  }

  function openPaymentEdit(
    payment: InvoiceWithDetails["payments"][number]
  ) {
    setConfirmDeletePaymentId(null);
    setPaymentEditError(null);
    setPaymentDraft({
      paymentId: payment.id,
      amount: String(payment.amount),
      paymentMethod: payment.payment_method,
      referenceNo: payment.reference_no ?? "",
      paidAt: payment.paid_at.slice(0, 10),
    });
  }

  function handleSavePaymentEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!paymentDraft) return;
    setPaymentEditError(null);

    startTransition(async () => {
      const res = await updatePaymentAction({
        paymentId: paymentDraft.paymentId,
        amount: Number(paymentDraft.amount),
        paymentMethod: paymentDraft.paymentMethod,
        referenceNo: paymentDraft.referenceNo.trim() || null,
        paidAt: paymentDraft.paidAt,
      });

      if (!res.ok) {
        setPaymentEditError(res.error);
        return;
      }

      setPaymentDraft(null);
    });
  }

  function handleConfirmDeletePayment(paymentId: string) {
    setPaymentEditError(null);
    startTransition(async () => {
      const res = await deletePaymentAction(paymentId);
      if (!res.ok) {
        setPaymentEditError(res.error);
        return;
      }
      setConfirmDeletePaymentId(null);
    });
  }

  return (
    <section aria-label="Issued statements" className="space-y-4">
      {/* Compact Status Filter Bar */}
      <div
        role="tablist"
        aria-label="Filter statements by status"
        className="flex flex-wrap items-center gap-1.5"
      >
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                isSelected
                  ? "bg-ink text-canvas"
                  : "border border-border bg-surface text-muted hover:text-ink"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  isSelected
                    ? "text-canvas/75"
                    : tab.key === "overdue" && tab.count > 0
                      ? "font-semibold text-status-overdue-text"
                      : "text-muted"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {ledgerError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-status-overdue-text/20 bg-status-overdue-bg px-4 py-3 text-sm text-status-overdue-text"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{ledgerError}</span>
        </div>
      ) : null}

      {filteredInvoices.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface px-6 py-12 text-center">
          <p className="text-sm font-medium text-ink">
            {invoices.length === 0
              ? "No statements yet"
              : `No ${activeTab} statements`}
          </p>
          <p className="mt-1 text-xs text-muted">
            {invoices.length === 0
              ? "Create your first statement to publish charges to a rentee."
              : "Switch status filters above to view other statements."}
          </p>
          {invoices.length === 0 && onCreateNew ? (
            <button
              type="button"
              onClick={onCreateNew}
              className="mt-4 inline-flex h-9 items-center rounded-md bg-accent px-4 text-xs font-medium text-white hover:bg-accent-hover"
            >
              Create Statement
            </button>
          ) : null}
        </div>
      ) : (
        <div className="glass-card overflow-hidden rounded-2xl">
          <div className="hidden grid-cols-12 gap-3 border-b border-border bg-canvas/50 px-5 py-3 text-[11px] font-semibold tracking-wider text-muted uppercase lg:grid">
            <div className="col-span-3">Statement &amp; Unit</div>
            <div className="col-span-2">Period &amp; Due</div>
            <div className="col-span-2 text-right">Total / Paid</div>
            <div className="col-span-2 text-right">Remaining</div>
            <div className="col-span-1 text-center">Status</div>
            <div className="col-span-2 text-right">Actions</div>
          </div>

          <div className="divide-y divide-border">
            {filteredInvoices.map((invoice) => {
              const isExpanded = Boolean(expandedIds[invoice.id]);
              const state = getEffectiveInvoiceState(invoice, todayStr);
              const displayStatus = state.displayStatus;
              const badge = INVOICE_STATUS_STYLES[displayStatus];
              const remaining = getRemainingBalance(
                invoice.total_amount,
                invoice.amount_paid
              );
              const canRecordPayment =
                displayStatus !== "paid" &&
                displayStatus !== "draft" &&
                remaining > 0;
              const canVoid =
                Number(invoice.amount_paid) === 0 &&
                (invoice.payments?.length ?? 0) === 0;
              const isConfirmingVoid = confirmVoidId === invoice.id;

              return (
                <div key={invoice.id}>
                  {/* Main Summary Row */}
                  <div className="grid items-center gap-3 px-5 py-4 lg:grid-cols-12">
                    <div className="flex items-start gap-2.5 lg:col-span-3">
                      <button
                        type="button"
                        onClick={() => toggleExpand(invoice.id)}
                        aria-expanded={isExpanded}
                        aria-label={`Toggle details for ${invoice.invoice_number}`}
                        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-canvas text-muted transition-colors hover:text-ink"
                      >
                        {isExpanded ? (
                          <ChevronDown
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <ChevronRight
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        )}
                      </button>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-mono text-xs font-semibold text-ink tabular-nums">
                            {invoice.invoice_number}
                          </p>
                          {invoice.has_pending_items ? (
                            <span className="inline-flex items-center gap-1 rounded bg-status-pending-bg px-1.5 py-0.5 text-[10px] font-medium text-status-pending-text">
                              <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                              Awaiting Meter
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted">
                          <span className="font-medium text-ink">
                            {invoice.unit?.unit_code ?? "Unit"}
                          </span>{" "}
                          · {invoice.rentee?.full_name ?? "Rentee"}
                        </p>
                      </div>
                    </div>

                    <div className="lg:col-span-2">
                      <p className="font-mono text-xs text-ink tabular-nums">
                        {invoice.billing_period_start} →{" "}
                        {invoice.billing_period_end}
                      </p>
                      <p
                        className={`mt-0.5 font-mono text-[11px] tabular-nums ${
                          state.isOverdue
                            ? "font-medium text-status-overdue-text"
                            : "text-muted"
                        }`}
                      >
                        {displayStatus === "paid"
                          ? `Due ${formatReadableDate(state.nextDueDate)}`
                          : `Next Due ${formatReadableDate(state.nextDueDate)}`}
                      </p>
                    </div>

                    <div className="lg:col-span-2 lg:text-right">
                      <p className="font-mono text-sm font-semibold text-ink tabular-nums">
                        {formatPHP(invoice.total_amount)}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-status-paid-text tabular-nums">
                        Paid {formatPHP(invoice.amount_paid)}
                      </p>
                    </div>

                    <div className="lg:col-span-2 lg:text-right">
                      <p
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          remaining > 0 ? "text-ink" : "text-muted"
                        }`}
                      >
                        {formatPHP(remaining)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {invoice.has_pending_items
                          ? "Excl. pending meter"
                          : "Balance due"}
                      </p>
                    </div>

                    <div className="lg:col-span-1 lg:text-center">
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 lg:col-span-2 lg:justify-end">
                      {canRecordPayment ? (
                        <button
                          type="button"
                          onClick={() => setPaymentModalInvoice(invoice)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-accent px-2.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
                        >
                          <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                          Pay
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => setEditingInvoice(invoice)}
                        aria-label={`Edit statement ${invoice.invoice_number}`}
                        title="Edit statement"
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-canvas px-2.5 text-xs font-medium text-ink transition-colors hover:border-accent/40 hover:text-accent"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </button>

                      {canVoid ? (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() =>
                            setConfirmVoidId(
                              isConfirmingVoid ? null : invoice.id
                            )
                          }
                          aria-label={`Void ${invoice.invoice_number}`}
                          title="Void unpaid statement"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-canvas text-muted transition-colors hover:border-status-overdue-text/30 hover:bg-status-overdue-bg hover:text-status-overdue-text"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Inline Void Confirmation */}
                  {isConfirmingVoid ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-status-overdue-text/20 bg-status-overdue-bg/70 px-5 py-3 text-xs">
                      <p className="text-status-overdue-text">
                        Void unpaid statement{" "}
                        <span className="font-mono font-semibold">
                          {invoice.invoice_number}
                        </span>
                        ? This deletes the statement and restores the
                        unit&apos;s previous meter baseline if applicable.
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => setConfirmVoidId(null)}
                          className="h-7 rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => handleConfirmVoid(invoice.id)}
                          className="inline-flex h-7 items-center gap-1.5 rounded-md bg-status-overdue-text px-3 text-xs font-medium text-white"
                        >
                          {isMutating ? (
                            <Loader2
                              className="h-3 w-3 animate-spin"
                              aria-hidden="true"
                            />
                          ) : null}
                          Confirm Void
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* Expanded Breakdown Drawer */}
                  {isExpanded ? (
                    <div className="grid gap-5 border-t border-border bg-canvas/45 px-5 py-5 lg:grid-cols-12">
                      {/* Line Items */}
                      <div className="space-y-2.5 lg:col-span-7">
                        <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                          Itemized Charges &amp; Meter Breakdown
                        </p>

                        <div className="overflow-hidden rounded-lg border border-border bg-surface">
                          <div className="divide-y divide-border">
                            {(invoice.invoice_items ?? []).map((item) => {
                              const isMeterFormOpen =
                                meterDraft?.itemId === item.id;
                              const isDraftDirect =
                                meterDraft?.consumptionMode === "direct_kwh";
                              const draftPrev = Number(
                                meterDraft?.prevReading ?? 0
                              );
                              const draftCurr =
                                meterDraft && meterDraft.currReading !== ""
                                  ? Number(meterDraft.currReading)
                                  : null;
                              const draftDirectKwh =
                                meterDraft && meterDraft.consumption !== ""
                                  ? Number(meterDraft.consumption)
                                  : null;
                              const draftRate = Number(
                                meterDraft?.unitRate ?? 0
                              );
                              const draftConsumed = isDraftDirect
                                ? draftDirectKwh !== null &&
                                  Number.isFinite(draftDirectKwh) &&
                                  draftDirectKwh >= 0
                                  ? roundCurrency(draftDirectKwh)
                                  : null
                                : draftCurr !== null && draftCurr >= draftPrev
                                  ? roundCurrency(draftCurr - draftPrev)
                                  : null;
                              const draftAmount =
                                draftConsumed !== null &&
                                Number.isFinite(draftRate) &&
                                draftRate >= 0
                                  ? Number(
                                      (draftConsumed * draftRate).toFixed(2)
                                    )
                                  : null;
                              const hasMeterReadings =
                                item.prev_reading !== null &&
                                item.curr_reading !== null &&
                                item.consumption_mode !== "direct_kwh";
                              const resolvedItemConsumption =
                                item.consumption !== null
                                  ? Number(item.consumption)
                                  : item.curr_reading !== null &&
                                      item.prev_reading !== null
                                    ? Number(item.curr_reading) -
                                      Number(item.prev_reading)
                                    : null;

                              return (
                                <div key={item.id} className="px-4 py-3 text-xs">
                                  <div className="flex items-start justify-between gap-4">
                                    <div className="space-y-1">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="rounded border border-border bg-canvas px-1.5 py-0.5 text-[10px] font-medium text-muted uppercase">
                                          {ITEM_TYPE_LABELS[item.item_type] ??
                                            item.item_type}
                                        </span>
                                        <span className="font-medium text-ink">
                                          {item.description}
                                        </span>
                                        <span
                                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                            BILLING_MODE_STYLES[
                                              item.billing_mode ?? "postpaid"
                                            ].className
                                          }`}
                                        >
                                          {
                                            BILLING_MODE_STYLES[
                                              item.billing_mode ?? "postpaid"
                                            ].shortLabel
                                          }
                                          {item.coverage_period
                                            ? ` • ${item.coverage_period}`
                                            : ""}
                                        </span>
                                        {item.is_paid ? (
                                          <span className="rounded bg-status-paid-bg px-1.5 py-0.5 font-mono text-[10px] font-semibold text-status-paid-text uppercase tabular-nums">
                                            PAID
                                            {item.paid_at
                                              ? ` · ${item.paid_at.slice(0, 10)}`
                                              : ""}
                                          </span>
                                        ) : isLineItemOverdue(
                                            item,
                                            invoice.due_date,
                                            todayStr
                                          ) ? (
                                          <>
                                            <span className="rounded bg-status-overdue-bg px-1.5 py-0.5 font-mono text-[10px] font-semibold text-status-overdue-text uppercase">
                                              OVERDUE
                                            </span>
                                            <span className="rounded border border-status-overdue-text/25 bg-status-overdue-bg/50 px-1.5 py-0.5 font-mono text-[10px] text-status-overdue-text tabular-nums">
                                              Due{" "}
                                              {item.due_date ||
                                                invoice.due_date}
                                            </span>
                                          </>
                                        ) : item.due_date ? (
                                          <span className="rounded border border-border bg-canvas/70 px-1.5 py-0.5 font-mono text-[10px] text-muted tabular-nums">
                                            Due {item.due_date}
                                          </span>
                                        ) : null}
                                      </div>

                                      {item.is_pending_meter ? (
                                        <p className="flex items-center gap-1.5 text-[11px] text-status-pending-text">
                                          <Clock
                                            className="h-3 w-3"
                                            aria-hidden="true"
                                          />
                                          Awaiting current meter reading &amp;
                                          rate
                                          {item.prev_reading !== null
                                            ? ` (Prev: ${formatMeterReading(item.prev_reading)})`
                                            : ""}
                                        </p>
                                      ) : item.item_type === "electricity" &&
                                        hasMeterReadings ? (
                                        <p className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-muted tabular-nums">
                                          <Zap
                                            className="h-3 w-3 text-accent"
                                            aria-hidden="true"
                                          />
                                          <span>
                                            Prev:{" "}
                                            {formatMeterReading(
                                              item.prev_reading
                                            )}
                                            {item.prev_reading_date
                                              ? ` (${formatReadableDate(item.prev_reading_date)})`
                                              : ""}{" "}
                                            → Curr:{" "}
                                            {formatMeterReading(
                                              item.curr_reading
                                            )}
                                            {item.curr_reading_date
                                              ? ` (${formatReadableDate(item.curr_reading_date)})`
                                              : ""}
                                          </span>
                                          <span>|</span>
                                          <span>
                                            Usage:{" "}
                                            {formatMeterReading(
                                              resolvedItemConsumption ?? 0
                                            )}
                                          </span>
                                          {item.unit_rate !== null ? (
                                            <>
                                              <span>|</span>
                                              <span>
                                                Rate:{" "}
                                                {formatKwhRate(item.unit_rate)}
                                              </span>
                                            </>
                                          ) : null}
                                        </p>
                                      ) : item.item_type === "electricity" &&
                                        resolvedItemConsumption !== null ? (
                                        <p className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-muted tabular-nums">
                                          <Zap
                                            className="h-3 w-3 text-accent"
                                            aria-hidden="true"
                                          />
                                          <span>
                                            Usage:{" "}
                                            {formatMeterReading(
                                              resolvedItemConsumption
                                            )}
                                          </span>
                                          {item.unit_rate !== null ? (
                                            <>
                                              <span>•</span>
                                              <span>
                                                Rate:{" "}
                                                {formatKwhRate(item.unit_rate)}
                                              </span>
                                            </>
                                          ) : null}
                                        </p>
                                      ) : null}
                                    </div>

                                    <div className="flex shrink-0 items-center gap-2">
                                      {item.is_pending_meter ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            isMeterFormOpen
                                              ? setMeterDraft(null)
                                              : openMeterForm(invoice, item)
                                          }
                                          className="inline-flex h-7 items-center gap-1 rounded-md bg-accent px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-accent-hover"
                                        >
                                          {isMeterFormOpen ? (
                                            <>
                                              <X
                                                className="h-3 w-3"
                                                aria-hidden="true"
                                              />
                                              Close
                                            </>
                                          ) : (
                                            <>
                                              <Gauge
                                                className="h-3 w-3"
                                                aria-hidden="true"
                                              />
                                              Input Meter Reading
                                            </>
                                          )}
                                        </button>
                                      ) : (
                                        <span
                                          className={`font-mono text-xs font-semibold tabular-nums ${
                                            Number(item.amount) < 0
                                              ? "text-status-paid-text"
                                              : "text-ink"
                                          }`}
                                        >
                                          {formatPHP(item.amount)}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {/* Inline Complete Pending Meter Form */}
                                  {isMeterFormOpen && meterDraft ? (
                                    <form
                                      onSubmit={handleSavePendingMeter}
                                      className="mt-3 space-y-3 rounded-lg border border-border bg-canvas/60 p-3.5"
                                    >
                                      {meterError ? (
                                        <p className="text-xs text-status-overdue-text">
                                          {meterError}
                                        </p>
                                      ) : null}

                                      {/* Mode Segmented Toggle */}
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div
                                          role="tablist"
                                          aria-label="Pending electricity input mode"
                                          className="inline-flex rounded-md border border-border bg-surface p-0.5"
                                        >
                                          <button
                                            type="button"
                                            role="tab"
                                            aria-selected={!isDraftDirect}
                                            disabled={isMutating}
                                            onClick={() =>
                                              setMeterDraft({
                                                ...meterDraft,
                                                consumptionMode:
                                                  "meter_readings",
                                              })
                                            }
                                            className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                              !isDraftDirect
                                                ? "bg-ink text-canvas"
                                                : "text-muted hover:text-ink"
                                            }`}
                                          >
                                            Meter Readings (Prev → Curr)
                                          </button>
                                          <button
                                            type="button"
                                            role="tab"
                                            aria-selected={isDraftDirect}
                                            disabled={isMutating}
                                            onClick={() =>
                                              setMeterDraft({
                                                ...meterDraft,
                                                consumptionMode: "direct_kwh",
                                              })
                                            }
                                            className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                              isDraftDirect
                                                ? "bg-accent text-white"
                                                : "text-muted hover:text-ink"
                                            }`}
                                          >
                                            Direct kWh Consumed
                                          </button>
                                        </div>
                                      </div>

                                      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                                        {isDraftDirect ? (
                                          <div className="space-y-1 sm:col-span-2">
                                            <label className="block text-[10px] font-medium text-ink">
                                              kWh Consumed
                                            </label>
                                            <input
                                              type="number"
                                              min="0"
                                              step="0.01"
                                              required
                                              autoFocus
                                              disabled={isMutating}
                                              value={meterDraft.consumption}
                                              onChange={(e) =>
                                                setMeterDraft({
                                                  ...meterDraft,
                                                  consumption: e.target.value,
                                                })
                                              }
                                              placeholder="e.g. 85.50"
                                              className="h-8 w-full rounded-md border border-border bg-surface px-2 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
                                            />
                                          </div>
                                        ) : (
                                          <>
                                            <div className="space-y-1">
                                              <label className="block text-[10px] font-medium text-muted">
                                                Prev Reading (kWh)
                                              </label>
                                              <input
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                required
                                                disabled={isMutating}
                                                value={meterDraft.prevReading}
                                                onChange={(e) =>
                                                  setMeterDraft({
                                                    ...meterDraft,
                                                    prevReading: e.target.value,
                                                  })
                                                }
                                                className="h-8 w-full rounded-md border border-border bg-surface px-2 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
                                              />
                                            </div>

                                            <div className="space-y-1">
                                              <label className="block text-[10px] font-medium text-ink">
                                                Curr Reading (kWh)
                                              </label>
                                              <input
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                required
                                                autoFocus
                                                disabled={isMutating}
                                                value={meterDraft.currReading}
                                                onChange={(e) =>
                                                  setMeterDraft({
                                                    ...meterDraft,
                                                    currReading: e.target.value,
                                                  })
                                                }
                                                placeholder={`>= ${meterDraft.prevReading}`}
                                                className="h-8 w-full rounded-md border border-border bg-surface px-2 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
                                              />
                                            </div>
                                          </>
                                        )}

                                        <div className="space-y-1">
                                          <label className="block text-[10px] font-medium text-muted">
                                            Rate (₱/kWh)
                                          </label>
                                          <input
                                            type="number"
                                            min="0"
                                            step="0.0001"
                                            required
                                            disabled={isMutating}
                                            value={meterDraft.unitRate}
                                            onChange={(e) =>
                                              setMeterDraft({
                                                ...meterDraft,
                                                unitRate: e.target.value,
                                              })
                                            }
                                            className="h-8 w-full rounded-md border border-border bg-surface px-2 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
                                          />
                                        </div>

                                        <div className="space-y-1">
                                          <label className="block text-[10px] font-medium text-muted">
                                            Due Date
                                          </label>
                                          <input
                                            type="date"
                                            disabled={isMutating}
                                            value={meterDraft.dueDate}
                                            onChange={(e) =>
                                              setMeterDraft({
                                                ...meterDraft,
                                                dueDate: e.target.value,
                                              })
                                            }
                                            className="h-8 w-full rounded-md border border-border bg-surface px-2 font-mono text-[11px] text-ink tabular-nums focus:border-accent focus:outline-none"
                                          />
                                        </div>
                                      </div>

                                      {!isDraftDirect ? (
                                        <div className="grid gap-2.5 sm:grid-cols-2">
                                          <div className="space-y-1">
                                            <label className="block text-[10px] font-medium text-muted">
                                              Prev. Reading Date (Optional)
                                            </label>
                                            <div className="flex h-8 items-center overflow-hidden rounded-md border border-border bg-surface">
                                              <input
                                                type="date"
                                                disabled={isMutating}
                                                value={
                                                  meterDraft.prevReadingDate
                                                }
                                                onChange={(e) =>
                                                  setMeterDraft({
                                                    ...meterDraft,
                                                    prevReadingDate:
                                                      e.target.value,
                                                  })
                                                }
                                                className="h-full w-full bg-transparent px-2 font-mono text-[11px] text-ink tabular-nums focus:outline-none"
                                              />
                                              {meterDraft.prevReadingDate ? (
                                                <button
                                                  type="button"
                                                  disabled={isMutating}
                                                  onClick={() =>
                                                    setMeterDraft({
                                                      ...meterDraft,
                                                      prevReadingDate: "",
                                                    })
                                                  }
                                                  aria-label="Clear previous reading date"
                                                  className="flex h-full items-center border-l border-border px-1.5 text-muted hover:text-status-overdue-text"
                                                >
                                                  <X
                                                    className="h-3 w-3"
                                                    aria-hidden="true"
                                                  />
                                                </button>
                                              ) : null}
                                            </div>
                                          </div>

                                          <div className="space-y-1">
                                            <label className="block text-[10px] font-medium text-ink">
                                              Curr. Reading Date
                                            </label>
                                            <input
                                              type="date"
                                              disabled={isMutating}
                                              value={meterDraft.currReadingDate}
                                              onChange={(e) =>
                                                setMeterDraft({
                                                  ...meterDraft,
                                                  currReadingDate:
                                                    e.target.value,
                                                })
                                              }
                                              className="h-8 w-full rounded-md border border-border bg-surface px-2 font-mono text-[11px] text-ink tabular-nums focus:border-accent focus:outline-none"
                                            />
                                          </div>
                                        </div>
                                      ) : null}

                                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
                                        <div className="space-y-0.5">
                                          <p className="font-mono text-[11px] text-ink tabular-nums">
                                            {draftConsumed !== null &&
                                            draftAmount !== null ? (
                                              <>
                                                Usage{" "}
                                                <strong>
                                                  {formatMeterReading(
                                                    draftConsumed
                                                  )}
                                                </strong>{" "}
                                                →{" "}
                                                <strong className="text-accent">
                                                  {formatPHP(draftAmount)}
                                                </strong>
                                              </>
                                            ) : (
                                              <span className="text-muted">
                                                {isDraftDirect
                                                  ? "Enter kWh consumed to calculate"
                                                  : "Enter current reading to calculate"}
                                              </span>
                                            )}
                                          </p>
                                          <p className="text-[10px] text-muted">
                                            {meterDraft.rateSourceLabel}
                                          </p>
                                        </div>

                                        <button
                                          type="submit"
                                          disabled={
                                            isMutating ||
                                            draftConsumed === null ||
                                            draftAmount === null
                                          }
                                          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-60"
                                        >
                                          {isMutating ? (
                                            <Loader2
                                              className="h-3.5 w-3.5 animate-spin"
                                              aria-hidden="true"
                                            />
                                          ) : (
                                            <Check
                                              className="h-3.5 w-3.5"
                                              aria-hidden="true"
                                            />
                                          )}
                                          Save &amp; Update Total
                                        </button>
                                      </div>
                                    </form>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {invoice.notes ? (
                          <div className="rounded-lg border border-border bg-surface px-4 py-3">
                            <p className="text-[11px] font-medium text-muted">
                              Statement Notes
                            </p>
                            <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink">
                              {invoice.notes}
                            </p>
                          </div>
                        ) : null}
                      </div>

                      {/* Payment Receipts */}
                      <div className="space-y-2.5 lg:col-span-5">
                        <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                          Recorded Payments ({invoice.payments?.length ?? 0})
                        </p>

                        {paymentEditError ? (
                          <div
                            role="alert"
                            className="rounded-lg border border-status-overdue-text/20 bg-status-overdue-bg px-3 py-2 text-xs text-status-overdue-text"
                          >
                            {paymentEditError}
                          </div>
                        ) : null}

                        {(invoice.payments?.length ?? 0) === 0 ? (
                          <div className="rounded-lg border border-dashed border-border bg-surface px-4 py-6 text-center text-xs text-muted">
                            <Receipt
                              className="mx-auto h-4 w-4 text-muted"
                              aria-hidden="true"
                            />
                            <p className="mt-2">No payments recorded yet.</p>
                          </div>
                        ) : (
                          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
                            {invoice.payments.map((payment) => {
                              const isEditingPay =
                                paymentDraft?.paymentId === payment.id;
                              const isDeletingPay =
                                confirmDeletePaymentId === payment.id;

                              return (
                                <div key={payment.id} className="px-4 py-3 text-xs">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="font-medium text-ink">
                                        {payment.payment_method}
                                      </p>
                                      <p className="mt-0.5 truncate font-mono text-[11px] text-muted tabular-nums">
                                        {payment.paid_at.slice(0, 10)}
                                        {payment.reference_no
                                          ? ` · Ref: ${payment.reference_no}`
                                          : ""}
                                      </p>
                                    </div>

                                    <div className="flex shrink-0 items-center gap-1.5">
                                      <span className="font-mono text-xs font-semibold text-status-paid-text tabular-nums">
                                        +{formatPHP(payment.amount)}
                                      </span>

                                      <button
                                        type="button"
                                        disabled={isMutating}
                                        onClick={() =>
                                          isEditingPay
                                            ? setPaymentDraft(null)
                                            : openPaymentEdit(payment)
                                        }
                                        aria-label="Edit payment"
                                        title="Edit payment"
                                        className="flex h-6 w-6 items-center justify-center rounded text-muted hover:bg-canvas hover:text-ink"
                                      >
                                        <Pencil
                                          className="h-3 w-3"
                                          aria-hidden="true"
                                        />
                                      </button>

                                      <button
                                        type="button"
                                        disabled={isMutating}
                                        onClick={() => {
                                          setPaymentDraft(null);
                                          setConfirmDeletePaymentId(
                                            isDeletingPay ? null : payment.id
                                          );
                                        }}
                                        aria-label="Delete payment"
                                        title="Delete payment"
                                        className="flex h-6 w-6 items-center justify-center rounded text-muted hover:bg-status-overdue-bg hover:text-status-overdue-text"
                                      >
                                        <Trash2
                                          className="h-3 w-3"
                                          aria-hidden="true"
                                        />
                                      </button>
                                    </div>
                                  </div>

                                  {isDeletingPay ? (
                                    <div className="mt-2.5 flex items-center justify-between gap-2 rounded-md border border-status-overdue-text/20 bg-status-overdue-bg px-2.5 py-2">
                                      <span className="text-[11px] font-medium text-status-overdue-text">
                                        Delete this payment?
                                      </span>
                                      <div className="flex gap-1.5">
                                        <button
                                          type="button"
                                          disabled={isMutating}
                                          onClick={() =>
                                            setConfirmDeletePaymentId(null)
                                          }
                                          className="h-6 rounded border border-border bg-surface px-2 text-[11px] text-ink"
                                        >
                                          Cancel
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isMutating}
                                          onClick={() =>
                                            handleConfirmDeletePayment(
                                              payment.id
                                            )
                                          }
                                          className="h-6 rounded bg-status-overdue-text px-2 text-[11px] font-medium text-white"
                                        >
                                          Delete
                                        </button>
                                      </div>
                                    </div>
                                  ) : null}

                                  {isEditingPay && paymentDraft ? (
                                    <form
                                      onSubmit={handleSavePaymentEdit}
                                      className="mt-2.5 space-y-2 rounded-md border border-border bg-canvas/60 p-2.5"
                                    >
                                      <div className="grid grid-cols-2 gap-2">
                                        <input
                                          type="number"
                                          min="0.01"
                                          step="0.01"
                                          required
                                          disabled={isMutating}
                                          value={paymentDraft.amount}
                                          onChange={(e) =>
                                            setPaymentDraft({
                                              ...paymentDraft,
                                              amount: e.target.value,
                                            })
                                          }
                                          placeholder="₱ Amount"
                                          className="h-8 rounded border border-border bg-surface px-2 font-mono text-xs text-ink tabular-nums"
                                        />

                                        <select
                                          required
                                          disabled={isMutating}
                                          value={paymentDraft.paymentMethod}
                                          onChange={(e) =>
                                            setPaymentDraft({
                                              ...paymentDraft,
                                              paymentMethod: e.target.value,
                                            })
                                          }
                                          className="h-8 rounded border border-border bg-surface px-2 text-xs text-ink"
                                        >
                                          {PAYMENT_METHODS.map((m) => (
                                            <option key={m} value={m}>
                                              {m}
                                            </option>
                                          ))}
                                        </select>

                                        <input
                                          type="date"
                                          required
                                          disabled={isMutating}
                                          value={paymentDraft.paidAt}
                                          onChange={(e) =>
                                            setPaymentDraft({
                                              ...paymentDraft,
                                              paidAt: e.target.value,
                                            })
                                          }
                                          className="h-8 rounded border border-border bg-surface px-2 font-mono text-[11px] text-ink tabular-nums"
                                        />

                                        <input
                                          type="text"
                                          disabled={isMutating}
                                          value={paymentDraft.referenceNo}
                                          onChange={(e) =>
                                            setPaymentDraft({
                                              ...paymentDraft,
                                              referenceNo: e.target.value,
                                            })
                                          }
                                          placeholder="Ref # (Optional)"
                                          className="h-8 rounded border border-border bg-surface px-2 font-mono text-[11px] text-ink"
                                        />
                                      </div>

                                      <div className="flex justify-end gap-1.5">
                                        <button
                                          type="button"
                                          disabled={isMutating}
                                          onClick={() => setPaymentDraft(null)}
                                          className="h-7 rounded border border-border bg-surface px-2.5 text-[11px] text-ink"
                                        >
                                          Cancel
                                        </button>
                                        <button
                                          type="submit"
                                          disabled={isMutating}
                                          className="inline-flex h-7 items-center gap-1 rounded bg-accent px-2.5 text-[11px] font-medium text-white hover:bg-accent-hover"
                                        >
                                          {isMutating ? (
                                            <Loader2
                                              className="h-3 w-3 animate-spin"
                                              aria-hidden="true"
                                            />
                                          ) : null}
                                          Save
                                        </button>
                                      </div>
                                    </form>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Payment Modal (keyed by invoice id so state resets cleanly per statement) */}
      <RecordPaymentModal
        key={paymentModalInvoice?.id ?? "closed"}
        invoice={paymentModalInvoice}
        todayStr={todayStr}
        onClose={() => setPaymentModalInvoice(null)}
      />

      {/* Full Statement Edit Modal */}
      <EditInvoiceModal
        key={editingInvoice?.id ?? "closed-edit"}
        invoice={editingInvoice}
        latestGlobalRate={latestGlobalRate}
        onClose={() => setEditingInvoice(null)}
      />
    </section>
  );
}
