import { Calendar } from "lucide-react";
import { formatReadableDate } from "@/lib/billing-utils";
import { formatPHP } from "@/lib/format";
import type { PortalProfile, PortalUnit } from "./types";

export interface UpcomingDueGroup {
  dueDate: string;
  amount: number;
  summaryLabel: string;
  hasPendingMeter: boolean;
  isPastDue: boolean;
}

interface BalanceBannerProps {
  profile: PortalProfile;
  units: PortalUnit[];
  totalBalanceDue: number;
  openInvoiceCount: number;
  overdueCount: number;
  overdueAmount: number;
  hasPendingMeter: boolean;
  nextDueDate: string | null;
  upcomingSchedule: UpcomingDueGroup[];
}

export function BalanceBanner({
  profile,
  units,
  totalBalanceDue,
  overdueCount,
  overdueAmount,
  hasPendingMeter,
  nextDueDate,
  upcomingSchedule,
}: BalanceBannerProps) {
  const hasOverdue = overdueAmount > 0 && overdueCount > 0;
  const hasMultipleDueDates = upcomingSchedule.length > 1;
  const totalPrepaidHeld = units.reduce(
    (sum, u) => sum + Number(u.prepaid_rent_held ?? 0),
    0
  );
  const totalDepositHeld = units.reduce(
    (sum, u) => sum + Number(u.security_deposit_held ?? 0),
    0
  );

  const depositFootnotes: string[] = [];
  if (totalPrepaidHeld > 0) {
    depositFootnotes.push(
      `Prepaid rent on file (${formatPHP(totalPrepaidHeld)})`
    );
  }
  if (totalDepositHeld > 0) {
    depositFootnotes.push(
      `Security deposit on file (${formatPHP(totalDepositHeld)})`
    );
  }

  return (
    <div data-hide-on-single-print="true" className="space-y-2.5 print:hidden">
      {/* Bold Dark Architectural Account & Balance Card */}
      <section
        aria-label="Account balance summary"
        className="rounded-2xl bg-[#1E2B3A] p-6 text-[#FFFFFF] shadow-[0_14px_34px_-10px_rgba(27,38,51,0.28)] ring-1 ring-white/15"
      >
        {/* Identity Header */}
        <div className="space-y-2">
          {units.length > 0 ? (
            <span className="inline-flex items-center rounded-md bg-white/10 px-2.5 py-0.5 font-mono text-xs font-medium text-[#FFFFFF]">
              {units.map((u) => u.unit_code).join(" · ")}
            </span>
          ) : null}

          <h1 className="text-xl font-bold tracking-tight text-[#FFFFFF]">
            {profile.full_name}
          </h1>
        </div>

        {/* Prominent Balance Block */}
        <div className="mt-5 border-t border-white/15 pt-5">
          <p className="text-xs font-medium text-[#9EB0C0]">
            {hasMultipleDueDates ? "Total Balance" : "Amount Due"}
          </p>
          <p
            className={`mt-1.5 font-mono text-3xl font-bold tracking-tight tabular-nums sm:text-4xl ${
              hasOverdue ? "text-[#FCA5A5]" : "text-[#FFFFFF]"
            }`}
          >
            {formatPHP(totalBalanceDue)}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {totalBalanceDue === 0 && !hasPendingMeter ? (
              <span className="inline-flex items-center rounded-md bg-[#0F6D67]/30 px-2.5 py-1 text-xs font-medium text-[#9EE2B8]">
                All Paid
              </span>
            ) : nextDueDate ? (
              <span
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-xs font-medium tabular-nums ${
                  hasOverdue
                    ? "bg-[#B91C1C]/35 text-[#FCA5A5]"
                    : "bg-white/10 text-[#FFFFFF]"
                }`}
              >
                <Calendar className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                {hasOverdue
                  ? "Past Due "
                  : hasMultipleDueDates
                    ? "Next due "
                    : "Due "}
                {formatReadableDate(nextDueDate)}
              </span>
            ) : null}

            {hasPendingMeter ? (
              <span className="rounded-md bg-[#B45309]/30 px-2 py-1 text-[11px] font-medium text-[#F7C97E]">
                Meter pending
              </span>
            ) : null}
          </div>
        </div>

        {/* Compact Upcoming Due-Date Breakdown (when multiple open dates exist) */}
        {hasMultipleDueDates ? (
          <div className="mt-5 space-y-2 border-t border-white/15 pt-4">
            {upcomingSchedule.map((group) => (
              <div
                key={group.dueDate}
                className="flex items-center justify-between gap-2 font-mono text-xs tabular-nums"
              >
                <span
                  className={
                    group.isPastDue ? "text-[#FCA5A5]" : "text-[#9EB0C0]"
                  }
                >
                  {formatReadableDate(group.dueDate)}
                </span>
                <span
                  className={`font-semibold ${
                    group.isPastDue ? "text-[#FCA5A5]" : "text-[#FFFFFF]"
                  }`}
                >
                  {group.amount > 0
                    ? formatPHP(group.amount)
                    : "Pending meter"}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* Quiet De-emphasized Footnote for Held Prepaid Rent / Security Deposit */}
      {depositFootnotes.length > 0 ? (
        <p className="px-1 text-xs text-[#4B5D6B]">
          {depositFootnotes.join(" · ")}
        </p>
      ) : null}
    </div>
  );
}
