"use client";

import { Fragment, useMemo, useState } from "react";
import { CalendarRange, ChevronDown, Search } from "lucide-react";
import { formatKwhRate, formatPHP } from "@/lib/format";
import { formatReadableDate, roundCurrency } from "@/lib/billing-utils";
import type {
  MonthlyHistoryGroup,
  MonthlyStatementRow,
} from "@/lib/billing/monthly-history";

interface OwnerMonthlyHistoryProps {
  groups: MonthlyHistoryGroup[];
  units: { id: string; unitCode: string; renteeName: string | null }[];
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

function buildStatusSummary(counts: MonthlyHistoryGroup["statusCounts"]): string {
  const parts: string[] = [];
  if (counts.paid > 0) parts.push(`${counts.paid} paid`);
  if (counts.partial > 0) parts.push(`${counts.partial} partial`);
  if (counts.unpaid > 0) parts.push(`${counts.unpaid} unpaid`);
  if (counts.overdue > 0) parts.push(`${counts.overdue} overdue`);
  if (counts.voided > 0) parts.push(`${counts.voided} voided`);
  return parts.length > 0 ? parts.join(" · ") : "No active statements";
}

export function OwnerMonthlyHistory({
  groups,
  units,
}: OwnerMonthlyHistoryProps) {
  const years = useMemo(() => {
    const set = new Set(groups.map((g) => g.year));
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [groups]);

  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [selectedUnitId, setSelectedUnitId] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [openMonths, setOpenMonths] = useState<Record<string, boolean>>(() =>
    groups[0] ? { [groups[0].monthKey]: true } : {}
  );
  const [expandedStatementId, setExpandedStatementId] = useState<string | null>(
    null
  );

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();

    return groups
      .filter((g) => selectedYear === "all" || g.year === selectedYear)
      .map((group) => {
        const filteredStatements = group.statements.filter((stmt) => {
          if (selectedUnitId !== "all" && stmt.unitId !== selectedUnitId) {
            return false;
          }
          if (!q) return true;
          return (
            stmt.unitCode.toLowerCase().includes(q) ||
            stmt.renteeName.toLowerCase().includes(q) ||
            stmt.invoiceNumber.toLowerCase().includes(q) ||
            group.fullMonthLabel.toLowerCase().includes(q)
          );
        });

        let totalBilled = 0;
        let totalCollected = 0;
        let totalOutstanding = 0;
        const statusCounts = {
          paid: 0,
          partial: 0,
          unpaid: 0,
          overdue: 0,
          voided: 0,
        };

        for (const stmt of filteredStatements) {
          if (stmt.isVoided) {
            statusCounts.voided += 1;
            continue;
          }
          totalBilled = roundCurrency(totalBilled + stmt.totalBilled);
          totalCollected = roundCurrency(totalCollected + stmt.amountPaid);
          totalOutstanding = roundCurrency(totalOutstanding + stmt.balance);
          if (stmt.displayStatus === "paid") statusCounts.paid += 1;
          else if (stmt.displayStatus === "partial") statusCounts.partial += 1;
          else if (stmt.displayStatus === "overdue") statusCounts.overdue += 1;
          else statusCounts.unpaid += 1;
        }

        return {
          ...group,
          statements: filteredStatements,
          totalBilled,
          totalCollected,
          totalOutstanding,
          statusCounts,
        };
      })
      .filter((g) => g.statements.length > 0);
  }, [groups, selectedYear, selectedUnitId, search]);

  function toggleMonth(monthKey: string) {
    setOpenMonths((prev) => ({ ...prev, [monthKey]: !prev[monthKey] }));
  }

  return (
    <div className="space-y-6">
      {/* Top Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Filter by year"
          value={selectedYear}
          onChange={(e) => setSelectedYear(e.target.value)}
          className="h-10 rounded-xl border border-[#DDE5E8] bg-white px-3 text-xs font-medium text-[#1B2633] focus:border-[#158A82] focus:outline-none"
        >
          <option value="all">All Years</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by unit or tenant"
          value={selectedUnitId}
          onChange={(e) => setSelectedUnitId(e.target.value)}
          className="h-10 rounded-xl border border-[#DDE5E8] bg-white px-3 text-xs font-medium text-[#1B2633] focus:border-[#158A82] focus:outline-none"
        >
          <option value="all">All Units &amp; Tenants</option>
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.unitCode}
              {u.renteeName ? ` · ${u.renteeName}` : ""}
            </option>
          ))}
        </select>

        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7D8C]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search unit, tenant, or invoice…"
            className="h-10 w-full rounded-xl border border-[#DDE5E8] bg-white pr-3 pl-9 text-xs text-[#1B2633] placeholder:text-[#6B7D8C] focus:border-[#158A82] focus:outline-none"
          />
        </div>
      </div>

      {/* Per-Month Collapsible Summary List */}
      {filteredGroups.length === 0 ? (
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
            Published statements and recorded payments will appear grouped by
            month here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredGroups.map((group) => {
            const isOpen = Boolean(openMonths[group.monthKey]);

            return (
              <section
                key={group.monthKey}
                className="overflow-hidden rounded-2xl border border-[#DDE5E8] bg-white shadow-xs"
              >
                {/* Month Header Row */}
                <button
                  type="button"
                  onClick={() => toggleMonth(group.monthKey)}
                  aria-expanded={isOpen}
                  className="flex w-full flex-wrap items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#F4F7F8]/70"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h2 className="text-base font-semibold text-[#1B2633]">
                        {group.fullMonthLabel}
                      </h2>
                      <span className="text-xs text-[#6B7D8C]">
                        {buildStatusSummary(group.statusCounts)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#6B7D8C]">
                      Power rate:{" "}
                      {group.powerRate !== null ? (
                        <span className="font-mono font-medium text-[#1B2633] tabular-nums">
                          {formatKwhRate(group.powerRate)}
                        </span>
                      ) : (
                        <span className="text-[#4B5D6B]">Not set</span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-6">
                    <div className="grid grid-cols-3 gap-5 text-right">
                      <div>
                        <p className="text-[11px] text-[#6B7D8C]">Billed</p>
                        <p className="mt-0.5 font-mono text-sm font-semibold text-[#1B2633] tabular-nums">
                          {formatPHP(group.totalBilled)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#6B7D8C]">Collected</p>
                        <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F6D67] tabular-nums">
                          {formatPHP(group.totalCollected)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#6B7D8C]">
                          Outstanding
                        </p>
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

                {/* Expanded Month Breakdown Table */}
                {isOpen ? (
                  <div className="border-t border-[#DDE5E8]">
                    <div className="overflow-x-auto scroll-smooth">
                      <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#DDE5E8] bg-[#F4F7F8]/80 text-[11px] font-medium text-[#6B7D8C]">
                            <th className="px-4 py-2.5">Unit / Tenant</th>
                            <th className="px-3 py-2.5 text-right">Rent</th>
                            <th className="px-3 py-2.5">Electricity</th>
                            <th className="px-3 py-2.5 text-right">Other</th>
                            <th className="px-3 py-2.5 text-right">
                              Prepaid Applied
                            </th>
                            <th className="px-3 py-2.5 text-right">Billed</th>
                            <th className="px-3 py-2.5 text-right">Paid</th>
                            <th className="px-3 py-2.5 text-right">Balance</th>
                            <th className="px-4 py-2.5 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DDE5E8]">
                          {group.statements.map((stmt) => {
                            const chip = STATUS_CHIP[stmt.displayStatus];
                            const rowOpen = expandedStatementId === stmt.id;

                            return (
                              <Fragment key={stmt.id}>
                                <tr
                                  onClick={() =>
                                    setExpandedStatementId(
                                      rowOpen ? null : stmt.id
                                    )
                                  }
                                  className={`cursor-pointer transition-colors hover:bg-[#F4F7F8]/60 ${
                                    stmt.isVoided ? "opacity-60" : ""
                                  }`}
                                >
                                  <td className="px-4 py-3">
                                    <p className="font-semibold text-[#1B2633]">
                                      {stmt.unitCode}
                                      <span className="font-normal text-[#6B7D8C]">
                                        {" "}
                                        ·{" "}
                                      </span>
                                      {stmt.renteeName}
                                    </p>
                                    <p className="mt-0.5 font-mono text-[11px] text-[#6B7D8C] tabular-nums">
                                      {stmt.invoiceNumber}
                                    </p>
                                  </td>

                                  <td className="px-3 py-3 text-right font-mono text-[#1B2633] tabular-nums">
                                    {stmt.rentAmount > 0
                                      ? formatPHP(stmt.rentAmount)
                                      : "—"}
                                  </td>

                                  <td className="px-3 py-3">
                                    {stmt.electricity ? (
                                      stmt.electricity.isPendingMeter ? (
                                        <span className="text-[11px] text-[#B45309]">
                                          Pending reading
                                        </span>
                                      ) : (
                                        <div>
                                          <p className="font-mono font-medium text-[#1B2633] tabular-nums">
                                            {formatPHP(stmt.electricity.amount)}
                                          </p>
                                          <p className="mt-0.5 font-mono text-[10px] text-[#6B7D8C] tabular-nums">
                                            {stmt.electricity.consumptionMode ===
                                              "meter_readings" &&
                                            stmt.electricity.prevReading !==
                                              null &&
                                            stmt.electricity.currReading !==
                                              null
                                              ? `${stmt.electricity.prevReading} → ${stmt.electricity.currReading} (${stmt.electricity.consumption ?? 0} kWh)`
                                              : `${stmt.electricity.consumption ?? 0} kWh`}
                                            {stmt.electricity.unitRate !== null
                                              ? ` @ ${formatKwhRate(stmt.electricity.unitRate)}`
                                              : ""}
                                          </p>
                                        </div>
                                      )
                                    ) : (
                                      <span className="text-[#6B7D8C]">—</span>
                                    )}
                                  </td>

                                  <td className="px-3 py-3 text-right font-mono text-[#1B2633] tabular-nums">
                                    {stmt.otherAmount > 0
                                      ? formatPHP(stmt.otherAmount)
                                      : "—"}
                                  </td>

                                  <td className="px-3 py-3 text-right font-mono text-[#0F6D67] tabular-nums">
                                    {stmt.prepaidApplied > 0
                                      ? `−${formatPHP(stmt.prepaidApplied)}`
                                      : "—"}
                                  </td>

                                  <td className="px-3 py-3 text-right font-mono font-semibold text-[#1B2633] tabular-nums">
                                    {formatPHP(stmt.totalBilled)}
                                  </td>

                                  <td className="px-3 py-3 text-right font-mono font-medium text-[#0F6D67] tabular-nums">
                                    {formatPHP(stmt.amountPaid)}
                                  </td>

                                  <td className="px-3 py-3 text-right font-mono font-semibold text-[#1B2633] tabular-nums">
                                    {formatPHP(stmt.balance)}
                                  </td>

                                  <td className="px-4 py-3 text-right">
                                    <span
                                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${chip.className}`}
                                    >
                                      {chip.label}
                                    </span>
                                  </td>
                                </tr>

                                {rowOpen ? (
                                  <tr className="bg-[#F4F7F8]/55">
                                    <td colSpan={9} className="px-5 py-4">
                                      <div className="grid gap-6 md:grid-cols-2">
                                        {/* Itemized Charges */}
                                        <div>
                                          <p className="text-[11px] font-semibold tracking-wider text-[#6B7D8C] uppercase">
                                            Itemized Statement
                                          </p>
                                          <div className="mt-2 divide-y divide-[#DDE5E8] rounded-xl border border-[#DDE5E8] bg-white">
                                            {stmt.items.map((item) => (
                                              <div
                                                key={item.id}
                                                className="flex items-start justify-between gap-3 px-3.5 py-2.5"
                                              >
                                                <div className="min-w-0">
                                                  <p className="font-medium text-[#1B2633]">
                                                    {item.description}
                                                  </p>
                                                  {item.due_date ? (
                                                    <p className="mt-0.5 text-[11px] text-[#6B7D8C]">
                                                      Due{" "}
                                                      {formatReadableDate(
                                                        item.due_date
                                                      )}
                                                    </p>
                                                  ) : null}
                                                </div>
                                                <span className="shrink-0 font-mono font-medium text-[#1B2633] tabular-nums">
                                                  {formatPHP(item.amount)}
                                                </span>
                                              </div>
                                            ))}
                                          </div>
                                        </div>

                                        {/* Recorded Payments */}
                                        <div>
                                          <p className="text-[11px] font-semibold tracking-wider text-[#6B7D8C] uppercase">
                                            Recorded Payments
                                          </p>
                                          {stmt.payments.length === 0 ? (
                                            <div className="mt-2 rounded-xl border border-[#DDE5E8] bg-white px-3.5 py-4 text-xs text-[#6B7D8C]">
                                              No payments recorded for this
                                              statement yet.
                                            </div>
                                          ) : (
                                            <div className="mt-2 divide-y divide-[#DDE5E8] rounded-xl border border-[#DDE5E8] bg-white">
                                              {stmt.payments.map((pay) => (
                                                <div
                                                  key={pay.id}
                                                  className="px-3.5 py-2.5"
                                                >
                                                  <div className="flex items-center justify-between gap-2">
                                                    <p className="font-medium text-[#1B2633]">
                                                      {pay.payment_method}
                                                      {pay.reference_no ? (
                                                        <span className="ml-1.5 font-mono text-[11px] font-normal text-[#6B7D8C]">
                                                          Ref: {pay.reference_no}
                                                        </span>
                                                      ) : null}
                                                    </p>
                                                    <span className="font-mono font-semibold text-[#0F6D67] tabular-nums">
                                                      {formatPHP(pay.amount)}
                                                    </span>
                                                  </div>
                                                  <p className="mt-0.5 font-mono text-[11px] text-[#6B7D8C] tabular-nums">
                                                    {formatReadableDate(
                                                      pay.paid_at.slice(0, 10)
                                                    )}
                                                  </p>
                                                  {pay.allocations.length >
                                                  0 ? (
                                                    <div className="mt-1.5 space-y-0.5 border-t border-[#DDE5E8]/70 pt-1.5 text-[11px] text-[#4B5D6B]">
                                                      {pay.allocations.map(
                                                        (alloc) => (
                                                          <div
                                                            key={alloc.id}
                                                            className="flex justify-between gap-2"
                                                          >
                                                            <span className="truncate">
                                                              {alloc
                                                                .invoice_item
                                                                ?.description ??
                                                                "Statement item"}
                                                            </span>
                                                            <span className="shrink-0 font-mono tabular-nums">
                                                              {formatPHP(
                                                                alloc.amount
                                                              )}
                                                            </span>
                                                          </div>
                                                        )
                                                      )}
                                                    </div>
                                                  ) : null}
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    </td>
                                  </tr>
                                ) : null}
                              </Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
