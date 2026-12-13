"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Printer } from "lucide-react";
import {
  formatReadableDate,
  getRemainingBalance,
  INVOICE_STATUS_STYLES,
  roundCurrency,
} from "@/lib/billing-utils";
import {
  getEffectiveInvoiceState,
  isLineItemOverdue,
} from "@/lib/billing/status";
import { formatKwhRate, formatPHP } from "@/lib/format";
import type { InvoiceItem } from "@/types/database";
import type { PortalInvoice, PortalProfile } from "./types";

interface StatementsSectionProps {
  invoices: PortalInvoice[];
  profile: PortalProfile;
  todayStr: string;
}

type StatementFilter = "open" | "paid" | "all";

function formatCompactNumber(val: number): string {
  return val.toLocaleString("en-PH", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function formatShortMonthDay(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  if (m < 0 || m > 11 || Number.isNaN(d)) return isoDate;
  return `${monthNames[m]} ${d}`;
}

function formatBillingPeriodRange(start: string, end: string): string {
  const startYear = start.slice(0, 4);
  const endYear = end.slice(0, 4);
  if (startYear === endYear) {
    return `${formatShortMonthDay(start)} – ${formatReadableDate(end)}`;
  }
  return `${formatReadableDate(start)} – ${formatReadableDate(end)}`;
}

function cleanItemTitle(
  item: Pick<InvoiceItem, "item_type" | "description">
): string {
  if (item.item_type === "electricity") {
    const stripped = item.description
      .replace(/\s*\([^)]*kWh[^)]*\)\s*/gi, "")
      .replace(/\s*\(Pending Meter Reading\)\s*/gi, "")
      .replace(/^Electricity Usage$/i, "Electricity")
      .trim();
    return stripped || "Electricity";
  }
  return item.description;
}

function buildElectricitySubParts(item: InvoiceItem): string[] {
  const parts: string[] = [];
  const consumption =
    item.consumption !== null
      ? Number(item.consumption)
      : item.curr_reading !== null && item.prev_reading !== null
        ? Number(item.curr_reading) - Number(item.prev_reading)
        : null;
  const hasMeterReadings =
    item.prev_reading !== null &&
    item.curr_reading !== null &&
    item.consumption_mode !== "direct_kwh";

  if (hasMeterReadings) {
    const prevStr = `${formatCompactNumber(item.prev_reading!)}${item.prev_reading_date
      ? ` (${formatShortMonthDay(item.prev_reading_date)})`
      : ""
      }`;
    const currStr = `${formatCompactNumber(item.curr_reading!)}${item.curr_reading_date
      ? ` (${formatShortMonthDay(item.curr_reading_date)})`
      : ""
      }`;
    parts.push(`Meter ${prevStr} → ${currStr}`);
  }
  if (consumption !== null && item.unit_rate !== null) {
    parts.push(
      `${formatCompactNumber(consumption)} kWh × ${formatKwhRate(item.unit_rate)}`
    );
  } else if (consumption !== null) {
    parts.push(`${formatCompactNumber(consumption)} kWh`);
  }
  return parts;
}

export function StatementsSection({
  invoices,
  profile,
  todayStr,
}: StatementsSectionProps) {
  const openCount = invoices.filter(
    (inv) =>
      getEffectiveInvoiceState(inv, todayStr).displayStatus !== "paid" ||
      inv.has_pending_items
  ).length;
  const paidCount = invoices.length - openCount;

  const [filter, setFilter] = useState<StatementFilter>(
    openCount > 0 ? "open" : "all"
  );
  const [printingInvoiceId, setPrintingInvoiceId] = useState<string | null>(
    null
  );

  useEffect(() => {
    function handleAfterPrint() {
      document.body.removeAttribute("data-printing-statement");
      setPrintingInvoiceId(null);
    }

    window.addEventListener("afterprint", handleAfterPrint);
    return () => {
      window.removeEventListener("afterprint", handleAfterPrint);
      document.body.removeAttribute("data-printing-statement");
    };
  }, []);

  function handlePrintStatement(invoiceId: string) {
    setPrintingInvoiceId(invoiceId);
    document.body.setAttribute("data-printing-statement", invoiceId);
    requestAnimationFrame(() => {
      window.print();
    });
  }

  const filteredInvoices = invoices.filter((inv) => {
    const isOpen =
      getEffectiveInvoiceState(inv, todayStr).displayStatus !== "paid" ||
      inv.has_pending_items;
    if (filter === "open") return isOpen;
    if (filter === "paid") return !isOpen;
    return true;
  });

  const filterTabs: { key: StatementFilter; label: string; count: number }[] = [
    { key: "open", label: "Open", count: openCount },
    { key: "paid", label: "Paid", count: paidCount },
    { key: "all", label: "All", count: invoices.length },
  ];

  return (
    <section aria-labelledby="portal-statements-heading" className="space-y-4">
      {/* Simple Section Heading & Clean Tabs */}
      <div
        data-hide-on-single-print="true"
        className="flex flex-wrap items-center justify-between gap-3 print:hidden"
      >
        <h2
          id="portal-statements-heading"
          className="text-base font-semibold tracking-tight text-ink"
        >
          Your Statements
        </h2>

        <div
          role="tablist"
          aria-label="Filter statements"
          className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface p-0.5"
        >
          {filterTabs.map((tab) => {
            const selected = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setFilter(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${selected
                  ? "bg-ink text-canvas"
                  : "text-muted hover:text-ink"
                  }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${selected ? "text-canvas/75" : "text-muted"
                    }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {filteredInvoices.length === 0 ? (
        <div
          data-hide-on-single-print="true"
          className="rounded-xl border border-border bg-surface px-6 py-10 text-center"
        >
          <p className="text-sm font-medium text-ink">
            {invoices.length === 0
              ? "No statements yet"
              : filter === "open"
                ? "No open statements"
                : "No paid statements yet"}
          </p>
          <p className="mt-1 text-xs text-muted">
            {invoices.length === 0
              ? "Your billing statements will appear here once published."
              : "Switch tabs above to view other statements."}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredInvoices.map((invoice) => {
            const state = getEffectiveInvoiceState(invoice, todayStr);
            const displayStatus = state.displayStatus;
            const badge = INVOICE_STATUS_STYLES[displayStatus];
            const isPaid =
              displayStatus === "paid" && !invoice.has_pending_items;
            const remaining = getRemainingBalance(
              invoice.total_amount,
              invoice.amount_paid
            );
            const isPrintTarget = printingInvoiceId === invoice.id;
            const items = invoice.invoice_items ?? [];

            const paidItems = items.filter(
              (item) => !item.is_pending_meter && (item.is_paid || isPaid)
            );
            const openItems = items.filter(
              (item) => item.is_pending_meter || (!item.is_paid && !isPaid)
            );
            const hasBothGroups = openItems.length > 0 && paidItems.length > 0;
            const isFullyPaidStatement =
              openItems.length === 0 && paidItems.length > 0;
            const paidItemsTotal = roundCurrency(
              paidItems.reduce((sum, it) => sum + Number(it.amount), 0)
            );

            return (
              <article
                key={invoice.id}
                data-statement-card="true"
                data-print-target={isPrintTarget ? "true" : undefined}
                className={`glass-card overflow-hidden rounded-2xl border-t-4 print:break-inside-avoid print:rounded-none print:border-ink/30 print:shadow-none ${isPaid ? "border-t-[#1F6E43]" : "border-t-[#16211E]"
                  }`}
              >
                {/* Print-only letterhead */}
                <div className="hidden border-b border-border px-6 py-4 print:flex print:items-center print:justify-between">
                  <div>
                    <p className="text-base font-semibold text-ink">
                      RentCue — Statement
                    </p>
                    <p className="text-xs text-muted">
                      {profile.full_name}
                      {invoice.unit?.unit_code
                        ? ` · ${invoice.unit.unit_code}`
                        : ""}
                    </p>
                  </div>
                  <p className="font-mono text-xs text-muted tabular-nums">
                    Printed {todayStr}
                  </p>
                </div>

                {/* Statement Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="font-mono text-sm font-semibold text-ink tabular-nums">
                        {invoice.invoice_number}
                      </h3>
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      {invoice.has_pending_items ? (
                        <span className="inline-flex items-center rounded-md bg-status-pending-bg px-2 py-0.5 text-[11px] font-medium text-status-pending-text">
                          Meter Pending
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted">
                      {formatBillingPeriodRange(
                        invoice.billing_period_start,
                        invoice.billing_period_end
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handlePrintStatement(invoice.id)}
                    aria-label={`Print statement ${invoice.invoice_number}`}
                    title="Print statement"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-canvas text-muted transition-colors hover:border-accent/40 hover:text-accent print:hidden"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {/* Line Items Body: Split into STILL DUE & ALREADY PAID */}
                <div className="space-y-4 px-5 py-4 sm:px-6">
                  {/* Group 1: Still Due / Open Items */}
                  {openItems.length > 0 ? (
                    <div>
                      {hasBothGroups ? (
                        <div className="mb-1.5 flex items-center justify-between">
                          <span className="font-mono text-[11px] font-bold tracking-wider text-[#C6532D] uppercase">
                            Still Due
                          </span>
                          <span className="font-mono text-[11px] text-muted tabular-nums">
                            {openItems.length} item
                            {openItems.length === 1 ? "" : "s"}
                          </span>
                        </div>
                      ) : null}

                      <div className="divide-y divide-border">
                        {openItems.map((item) => {
                          const isElectricity =
                            item.item_type === "electricity";
                          const effectiveItemDue =
                            item.due_date ?? invoice.due_date;
                          const itemAmountPaid = roundCurrency(
                            Number(item.amount_paid ?? 0)
                          );
                          const itemRemaining = roundCurrency(
                            Math.max(0, Number(item.amount) - itemAmountPaid)
                          );
                          const itemPastDue = isLineItemOverdue(
                            item,
                            invoice.due_date,
                            todayStr
                          );

                          const subParts: string[] = [];
                          if (item.is_pending_meter) {
                            subParts.push("Pending meter reading");
                          } else {
                            if (isElectricity) {
                              subParts.push(...buildElectricitySubParts(item));
                            }
                            subParts.push(
                              `${itemPastDue ? "Overdue" : "Due"} ${formatReadableDate(effectiveItemDue)}`
                            );
                            if (item.coverage_period) {
                              subParts.push(item.coverage_period);
                            }
                          }

                          return (
                            <div
                              key={item.id}
                              className="flex flex-col justify-between gap-1.5 py-3 sm:flex-row sm:items-start sm:gap-4"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <p className="text-sm font-semibold text-[#16211E]">
                                  {cleanItemTitle(item)}
                                </p>
                                {subParts.length > 0 ? (
                                  <p
                                    className={`font-mono text-xs tabular-nums ${item.is_pending_meter
                                      ? "text-status-pending-text"
                                      : itemPastDue
                                        ? "font-medium text-[#A62626]"
                                        : "text-muted"
                                      }`}
                                  >
                                    {subParts.join(" • ")}
                                  </p>
                                ) : null}
                              </div>

                              {item.is_pending_meter ? (
                                <span className="shrink-0 font-mono text-xs font-medium text-status-pending-text">
                                  Pending
                                </span>
                              ) : (
                                <div className="shrink-0 sm:text-right">
                                  <span
                                    className={`block font-mono text-sm font-bold tabular-nums ${Number(item.amount) < 0
                                      ? "text-[#1F6E43]"
                                      : "text-[#16211E]"
                                      }`}
                                  >
                                    {formatPHP(item.amount)}
                                  </span>
                                  {itemAmountPaid > 0 && itemRemaining > 0 ? (
                                    <span className="block font-mono text-[11px] font-medium text-[#C6532D] tabular-nums">
                                      Bal. {formatPHP(itemRemaining)}
                                    </span>
                                  ) : null}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {/* Group 2: Already Paid (or Paid in Full) Soft Green Container */}
                  {paidItems.length > 0 ? (
                    <div className="rounded-xl border border-[#CBE4D4] bg-[#F3FAF6] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider text-[#1F6E43] uppercase">
                          <CheckCircle2
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          {isFullyPaidStatement
                            ? "Paid in Full"
                            : "Already Paid"}
                        </span>
                        <span className="font-mono text-[11px] font-medium text-[#1F6E43] tabular-nums">
                          {paidItems.length} item
                          {paidItems.length === 1 ? "" : "s"} •{" "}
                          {formatPHP(paidItemsTotal)} settled
                        </span>
                      </div>

                      <div className="divide-y divide-[#CBE4D4]/75 border-t border-[#CBE4D4]/75">
                        {paidItems.map((item) => {
                          const isElectricity =
                            item.item_type === "electricity";
                          const subParts: string[] = [];

                          if (isElectricity) {
                            subParts.push(...buildElectricitySubParts(item));
                          }
                          if (item.paid_at) {
                            subParts.push(
                              `Paid ${formatShortMonthDay(item.paid_at)}`
                            );
                          } else {
                            subParts.push("Settled");
                          }

                          return (
                            <div
                              key={item.id}
                              className="flex flex-col justify-between gap-2 py-2.5 first:pt-2.5 last:pb-0.5 sm:flex-row sm:items-start sm:gap-3"
                            >
                              <div className="flex min-w-0 items-start gap-2">
                                <CheckCircle2
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1F6E43]"
                                  aria-hidden="true"
                                />
                                <div className="min-w-0 space-y-0.5">
                                  <p className="text-sm font-medium text-[#16211E]">
                                    {cleanItemTitle(item)}
                                  </p>
                                  <p className="font-mono text-xs text-[#1F6E43]/85 tabular-nums">
                                    {subParts.join(" • ")}
                                  </p>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-2 pl-5.5 sm:pl-0">
                                <span className="rounded bg-[#1F6E43] px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white uppercase">
                                  PAID
                                </span>
                                <span className="font-mono text-sm font-medium text-[#1F6E43] line-through decoration-[#1F6E43]/60 tabular-nums">
                                  {formatPHP(item.amount)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Notes (if any) */}
                {invoice.notes ? (
                  <div className="border-t border-border bg-canvas/40 px-5 py-3 text-xs text-muted sm:px-6">
                    <span className="font-medium text-ink">Note:</span>{" "}
                    {invoice.notes}
                  </div>
                ) : null}

                {/* Footer Totals */}
                <div className="border-t border-border bg-canvas/45 px-5 py-4 sm:px-6">
                  <div className="ml-auto max-w-[260px] space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-muted">
                      <span>Total Billed</span>
                      <span className="font-mono font-medium text-ink tabular-nums">
                        {formatPHP(invoice.total_amount)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-muted">
                      <span>Paid</span>
                      <span className="font-mono font-medium text-[#1F6E43] tabular-nums">
                        {formatPHP(invoice.amount_paid)}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between border-t border-border pt-2">
                      <span className="font-semibold text-ink">
                        Remaining Balance Due
                      </span>
                      <span
                        className={`font-mono text-base font-bold tabular-nums ${remaining > 0
                          ? state.isOverdue
                            ? "text-[#A62626]"
                            : "text-accent"
                          : "text-[#1F6E43]"
                          }`}
                      >
                        {formatPHP(remaining)}
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
