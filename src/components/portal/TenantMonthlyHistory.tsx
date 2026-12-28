"use client";

import { useState } from "react";
import { CalendarRange, ChevronDown } from "lucide-react";
import { formatKwhRate, formatPHP } from "@/lib/format";
import { formatReadableDate } from "@/lib/billing-utils";
import type {
  MonthlyHistoryGroup,
  MonthlyStatementRow,
} from "@/lib/billing/monthly-history";

interface TenantMonthlyHistoryProps {
  groups: MonthlyHistoryGroup[];
}

const STATUS_CHIP: Record<
  MonthlyStatementRow["displayStatus"],
  { label: string; className: string }
> = {
  paid: { label: "Paid", className: "bg-[#EDF7F6] text-[#0F6D67]" },
  partial: { label: "Partial", className: "bg-[#FFFBEB] text-[#B45309]" },
  unpaid: { label: "Unpaid", className: "bg-[#FFFBEB] text-[#B45309]" },
  overdue: { label: "Overdue", className: "bg-[#FEF2F2] text-[#B91C1C]" },
  draft: { label: "Draft", className: "bg-[#EEF2F5] text-[#4B5D6B]" },
  voided: { label: "Voided", className: "bg-[#EEF2F5] text-[#6B7D8C]" },
};

function deriveMonthChip(group: MonthlyHistoryGroup) {
  if (group.statusCounts.overdue > 0) return STATUS_CHIP.overdue;
  if (group.totalOutstanding <= 0 && group.totalBilled > 0) {
    return STATUS_CHIP.paid;
  }
  if (group.totalCollected > 0 && group.totalOutstanding > 0) {
    return STATUS_CHIP.partial;
  }
  return STATUS_CHIP.unpaid;
}

export function TenantMonthlyHistory({ groups }: TenantMonthlyHistoryProps) {
  const [openMonths, setOpenMonths] = useState<Record<string, boolean>>(() =>
    groups[0] ? { [groups[0].monthKey]: true } : {}
  );

  function toggleMonth(monthKey: string) {
    setOpenMonths((prev) => ({ ...prev, [monthKey]: !prev[monthKey] }));
  }

  if (groups.length === 0) {
    return (
      <div className="rounded-2xl border border-[#DDE5E8] bg-white px-6 py-14 text-center">
        <CalendarRange
          className="mx-auto h-7 w-7 text-[#6B7D8C]/60"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <p className="mt-3 text-sm font-semibold text-[#1B2633]">
          No billing history for this period yet.
        </p>
        <p className="mt-1 text-xs text-[#6B7D8C]">
          Your monthly statements, utility readings, and payment receipts will
          appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => {
        const isOpen = Boolean(openMonths[group.monthKey]);
        const monthChip = deriveMonthChip(group);
        const allPayments = group.statements
          .flatMap((s) =>
            s.payments.map((p) => ({ ...p, invoiceNumber: s.invoiceNumber }))
          )
          .sort((a, b) => b.paid_at.localeCompare(a.paid_at));

        return (
          <section
            key={group.monthKey}
            className="overflow-hidden rounded-2xl border border-[#DDE5E8] bg-white shadow-xs"
          >
            {/* Collapsible Month Header */}
            <button
              type="button"
              onClick={() => toggleMonth(group.monthKey)}
              aria-expanded={isOpen}
              className="flex w-full flex-wrap items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#F4F7F8]/70"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-semibold text-[#1B2633]">
                  {group.fullMonthLabel}
                </h2>
                <span
                  className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${monthChip.className}`}
                >
                  {monthChip.label}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-5">
                <div className="grid grid-cols-3 gap-4 text-right sm:gap-6">
                  <div>
                    <p className="text-[11px] text-[#6B7D8C]">Billed</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-[#1B2633] tabular-nums">
                      {formatPHP(group.totalBilled)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#6B7D8C]">Paid</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F6D67] tabular-nums">
                      {formatPHP(group.totalCollected)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#6B7D8C]">Balance</p>
                    <p
                      className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                        group.totalOutstanding > 0
                          ? "text-[#B45309]"
                          : "text-[#6B7D8C]"
                      }`}
                    >
                      {formatPHP(group.totalOutstanding)}
                    </p>
                  </div>
                </div>

                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#6B7D8C] transition-transform duration-200 motion-reduce:transition-none ${
                    isOpen ? "rotate-180" : "rotate-0"
                  }`}
                  aria-hidden="true"
                />
              </div>
            </button>

            {/* Expanded Month Body */}
            {isOpen ? (
              <div className="space-y-6 border-t border-[#DDE5E8] bg-[#F4F7F8]/45 p-5">
                {/* Itemized Charges per Statement */}
                <div className="space-y-4">
                  <p className="text-[11px] font-semibold tracking-wider text-[#6B7D8C] uppercase">
                    Itemized Charges
                  </p>

                  {group.statements.map((stmt) => (
                    <div
                      key={stmt.id}
                      className="overflow-hidden rounded-xl border border-[#DDE5E8] bg-white"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE5E8] bg-[#F4F7F8]/60 px-4 py-2.5 text-xs">
                        <span className="font-semibold text-[#1B2633]">
                          {stmt.unitCode} ·{" "}
                          <span className="font-mono font-normal text-[#4B5D6B]">
                            {stmt.invoiceNumber}
                          </span>
                        </span>
                        <span className="font-mono text-[11px] text-[#6B7D8C] tabular-nums">
                          Due {formatReadableDate(stmt.dueDate)}
                        </span>
                      </div>

                      <div className="divide-y divide-[#DDE5E8] text-xs">
                        {stmt.items.map((item) => {
                          const isCredit = item.amount < 0;
                          return (
                            <div
                              key={item.id}
                              className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
                            >
                              <div className="min-w-0">
                                <p className="font-medium text-[#1B2633]">
                                  {item.description}
                                </p>

                                {item.item_type === "electricity" &&
                                !item.is_pending_meter ? (
                                  <p className="mt-0.5 font-mono text-[11px] text-[#6B7D8C] tabular-nums">
                                    {item.consumption_mode ===
                                      "meter_readings" &&
                                    item.prev_reading !== null &&
                                    item.curr_reading !== null
                                      ? `${item.prev_reading} → ${item.curr_reading} kWh (${item.consumption ?? 0} kWh)`
                                      : `${item.consumption ?? 0} kWh`}
                                    {item.unit_rate !== null
                                      ? ` @ ${formatKwhRate(item.unit_rate)}`
                                      : ""}
                                  </p>
                                ) : item.is_pending_meter ? (
                                  <p className="mt-0.5 text-[11px] text-[#B45309]">
                                    Awaiting meter reading
                                  </p>
                                ) : null}

                                {item.coverage_period ? (
                                  <p className="mt-0.5 text-[11px] text-[#6B7D8C]">
                                    {item.coverage_period}
                                  </p>
                                ) : null}
                              </div>

                              <span
                                className={`shrink-0 font-mono font-semibold tabular-nums ${
                                  isCredit
                                    ? "text-[#0F6D67]"
                                    : "text-[#1B2633]"
                                }`}
                              >
                                {isCredit
                                  ? `−${formatPHP(Math.abs(item.amount))}`
                                  : formatPHP(item.amount)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Prepaid Credit Summary (if any) */}
                {group.totalPrepaidApplied > 0 ? (
                  <div className="flex items-center justify-between rounded-xl border border-[#DDE5E8] bg-[#EDF7F6] px-4 py-3 text-xs">
                    <span className="font-medium text-[#0F6D67]">
                      Prepaid Credit Applied
                    </span>
                    <span className="font-mono font-semibold text-[#0F6D67] tabular-nums">
                      −{formatPHP(group.totalPrepaidApplied)}
                    </span>
                  </div>
                ) : null}

                {/* Payments Recorded */}
                <div className="space-y-2.5">
                  <p className="text-[11px] font-semibold tracking-wider text-[#6B7D8C] uppercase">
                    Payments Recorded
                  </p>

                  {allPayments.length === 0 ? (
                    <div className="rounded-xl border border-[#DDE5E8] bg-white px-4 py-4 text-xs text-[#6B7D8C]">
                      No payments recorded for this month yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#DDE5E8] rounded-xl border border-[#DDE5E8] bg-white text-xs">
                      {allPayments.map((pay) => (
                        <div key={pay.id} className="px-4 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-medium text-[#1B2633]">
                                {pay.payment_method}
                                {pay.reference_no ? (
                                  <span className="ml-1.5 font-mono text-[11px] font-normal text-[#6B7D8C]">
                                    Ref: {pay.reference_no}
                                  </span>
                                ) : null}
                              </p>
                              <p className="mt-0.5 font-mono text-[11px] text-[#6B7D8C] tabular-nums">
                                {formatReadableDate(pay.paid_at.slice(0, 10))} ·{" "}
                                {pay.invoiceNumber}
                              </p>
                            </div>

                            <span className="font-mono text-sm font-semibold text-[#0F6D67] tabular-nums">
                              {formatPHP(pay.amount)}
                            </span>
                          </div>

                          {pay.allocations.length > 0 ? (
                            <div className="mt-2 space-y-1 border-t border-[#DDE5E8]/80 pt-2 text-[11px] text-[#4B5D6B]">
                              {pay.allocations.map((alloc) => (
                                <div
                                  key={alloc.id}
                                  className="flex justify-between gap-2"
                                >
                                  <span className="truncate">
                                    Applied to{" "}
                                    {alloc.invoice_item?.description ??
                                      "Statement item"}
                                  </span>
                                  <span className="shrink-0 font-mono tabular-nums">
                                    {formatPHP(alloc.amount)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
