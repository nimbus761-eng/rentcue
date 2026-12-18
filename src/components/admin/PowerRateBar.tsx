"use client";

import { useState, useTransition } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import {
  upsertMonthlyPowerRateAction,
  type MonthlyRateSchedule,
} from "@/app/actions/rates";
import { formatBillingMonthLabel } from "@/lib/billing-utils";
import { formatKwhRate } from "@/lib/format";
import type { UtilityRate } from "@/types/database";

interface PowerRateBarProps {
  schedule: MonthlyRateSchedule;
}

export function PowerRateBar({ schedule }: PowerRateBarProps) {
  const currentRow = schedule.rates.find(
    (r) => r.billing_month === schedule.currentMonth
  );
  const [billingMonth, setBillingMonth] = useState(schedule.currentMonth);
  const [rateInput, setRateInput] = useState(
    currentRow ? String(currentRow.rate_per_kwh) : ""
  );
  const [labelInput, setLabelInput] = useState(
    currentRow?.effective_label ?? ""
  );
  const [applyToAllUnits, setApplyToAllUnits] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  function selectMonthToEdit(rate: UtilityRate) {
    setBillingMonth(rate.billing_month);
    setRateInput(String(rate.rate_per_kwh));
    setLabelInput(rate.effective_label ?? "");
    setError(null);
    setSuccessMessage(null);
  }

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    startTransition(async () => {
      showLoading("Updating power rate…", "Saving monthly electricity schedule");
      try {
        const res = await upsertMonthlyPowerRateAction({
          billingMonth,
          ratePerKwh: Number(rateInput),
          effectiveLabel: labelInput.trim() || null,
          applyToAllUnits,
        });

        if (!res.ok) {
          setError(res.error);
          return;
        }

        setSuccessMessage(
          res.message ?? `Saved ${formatBillingMonthLabel(billingMonth)} rate.`
        );
      } finally {
        hideLoading();
      }
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-12">
      {/* Left: Set / Update Monthly Rate Form */}
      <form
        onSubmit={handleSave}
        className="glass-card space-y-4 rounded-2xl p-5 lg:col-span-5"
      >
        <div>
          <h2 className="text-sm font-semibold text-ink">
            Set monthly electricity rate
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Statements and pending meters automatically match their billing
            month&apos;s rate.
          </p>
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-status-overdue-text/20 bg-status-overdue-bg px-3 py-2 text-xs text-status-overdue-text"
          >
            <AlertCircle
              className="mt-0.5 h-3.5 w-3.5 shrink-0"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        ) : null}

        {successMessage ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-md border border-status-paid-text/20 bg-status-paid-bg px-3 py-2 text-xs text-status-paid-text"
          >
            <CheckCircle2
              className="mt-0.5 h-3.5 w-3.5 shrink-0"
              aria-hidden="true"
            />
            <span>{successMessage}</span>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label
              htmlFor="rate-billing-month"
              className="block text-xs font-medium text-muted"
            >
              Billing month
            </label>
            <input
              id="rate-billing-month"
              type="month"
              required
              disabled={isPending}
              value={billingMonth}
              onChange={(e) => {
                const next = e.target.value;
                setBillingMonth(next);
                const existing = schedule.rates.find(
                  (r) => r.billing_month === next
                );
                if (existing) {
                  setRateInput(String(existing.rate_per_kwh));
                  setLabelInput(existing.effective_label ?? "");
                }
              }}
              className="h-9 w-full rounded-md border border-border bg-surface px-3 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="rate-per-kwh"
              className="block text-xs font-medium text-muted"
            >
              Rate per kWh
            </label>
            <div className="flex h-9 items-center overflow-hidden rounded-md border border-border bg-surface focus-within:border-accent">
              <span className="border-r border-border bg-canvas px-2.5 font-mono text-xs text-muted">
                ₱
              </span>
              <input
                id="rate-per-kwh"
                type="number"
                min="0.0001"
                step="0.0001"
                required
                disabled={isPending}
                value={rateInput}
                onChange={(e) => setRateInput(e.target.value)}
                className="h-full w-full bg-transparent px-2.5 font-mono text-xs text-ink tabular-nums focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="rate-note"
            className="block text-xs font-medium text-muted"
          >
            Reference note (optional)
          </label>
          <input
            id="rate-note"
            type="text"
            disabled={isPending}
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            placeholder="e.g. Meralco Dec 2026 bill"
            className="h-9 w-full rounded-md border border-border bg-surface px-3 text-xs text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            checked={applyToAllUnits}
            disabled={isPending}
            onChange={(e) => setApplyToAllUnits(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-border accent-accent"
          />
          Clear custom unit overrides so all units follow this schedule
        </label>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-accent px-4 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          {isPending ? (
            <>
              <Loader2
                className="h-3.5 w-3.5 animate-spin"
                aria-hidden="true"
              />
              Saving...
            </>
          ) : (
            `Save ${formatBillingMonthLabel(billingMonth)} Rate`
          )}
        </button>
      </form>

      {/* Right: Monthly Rate Schedule Table */}
      <div className="glass-card overflow-hidden rounded-2xl lg:col-span-7">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h3 className="text-xs font-semibold text-ink">Logged monthly rates</h3>
          <span className="font-mono text-xs text-muted tabular-nums">
            {schedule.rates.length} month{schedule.rates.length === 1 ? "" : "s"}
          </span>
        </div>

        {schedule.rates.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-muted">
            No monthly rates logged yet. Default baseline is{" "}
            <span className="font-mono text-ink">
              {formatKwhRate(schedule.activeRate)}
            </span>
            .
          </p>
        ) : (
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-canvas/50 text-[11px] font-medium text-muted">
                <th className="px-4 py-2.5">Month</th>
                <th className="px-4 py-2.5">Rate</th>
                <th className="px-4 py-2.5">Note</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {schedule.rates.map((rate) => (
                <tr key={rate.id}>
                  <td className="px-4 py-3 font-medium text-ink">
                    {formatBillingMonthLabel(rate.billing_month)}
                    {rate.billing_month === schedule.currentMonth ? (
                      <span className="ml-2 text-[11px] font-normal text-status-paid-text">
                        Current
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-ink tabular-nums">
                    {formatKwhRate(rate.rate_per_kwh)}
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {rate.effective_label || "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => selectMonthToEdit(rate)}
                      className="text-xs font-medium text-accent hover:underline"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
