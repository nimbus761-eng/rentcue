"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Loader2, X } from "lucide-react";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import { createUnitAction } from "@/app/actions/units";
import { formatKwhRate } from "@/lib/format";
import type { UnitBillingMode } from "@/types/database";
import type { RenteeSummary } from "./types";

interface UnitFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  rentees: RenteeSummary[];
  assignedRenteeMap: Record<string, string[]>;
  latestGlobalRate: number | null;
}

export function UnitFormDrawer({
  isOpen,
  onClose,
  rentees,
  assignedRenteeMap,
  latestGlobalRate,
}: UnitFormDrawerProps) {
  const [unitCode, setUnitCode] = useState("");
  const [baseRent, setBaseRent] = useState("");
  const [rentBillingMode, setRentBillingMode] =
    useState<UnitBillingMode>("prepaid");
  const [prepaidHeld, setPrepaidHeld] = useState("");
  const [depositHeld, setDepositHeld] = useState("");
  const [kwhRate, setKwhRate] = useState("");
  const [meterReading, setMeterReading] = useState("0");
  const [renteeId, setRenteeId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  if (!isOpen) return null;

  function resetForm() {
    setUnitCode("");
    setBaseRent("");
    setRentBillingMode("prepaid");
    setPrepaidHeld("");
    setDepositHeld("");
    setKwhRate("");
    setMeterReading("0");
    setRenteeId("");
    setError(null);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      showLoading("Saving unit…", "Adding unit to your portfolio");
      try {
        const result = await createUnitAction({
          unit_code: unitCode,
          base_monthly_rent: baseRent === "" ? 0 : Number(baseRent),
          rent_billing_mode: rentBillingMode,
          prepaid_rent_held: prepaidHeld === "" ? 0 : Number(prepaidHeld),
          security_deposit_held: depositHeld === "" ? 0 : Number(depositHeld),
          default_kwh_rate: kwhRate.trim() === "" ? null : Number(kwhRate),
          last_electric_reading: meterReading === "" ? 0 : Number(meterReading),
          rentee_id: renteeId || null,
        });

        if (!result.ok) {
          setError(result.error);
          return;
        }

        resetForm();
        onClose();
      } finally {
        hideLoading();
      }
    });
  }

  return (
    <div className="rounded-xl border border-border bg-surface p-6">
      <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="eyebrow">
            New Unit Ledger
          </p>
          <h3 className="mt-1 text-base font-semibold text-ink">
            Add Rental Unit
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            Configure base rent, default electricity rate, and starting meter
            count. Recurring monthly fees can be added directly on the unit card
            afterward.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          disabled={isPending}
          aria-label="Close add unit drawer"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-canvas text-muted transition-colors hover:text-ink"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-status-overdue-text/20 bg-status-overdue-bg px-3.5 py-2.5 text-sm text-status-overdue-text"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1.5">
            <label
              htmlFor="new-unit-code"
              className="block text-xs font-semibold text-[#1B2633]"
            >
              Unit Code / Name
            </label>
            <input
              id="new-unit-code"
              type="text"
              required
              disabled={isPending}
              value={unitCode}
              onChange={(e) => setUnitCode(e.target.value)}
              placeholder="e.g. Unit 101"
              className="h-10 w-full rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] px-3 text-sm text-[#1B2633] placeholder:text-[#4B5D6B]/70 focus:border-[#158A82] focus:ring-1 focus:ring-accent focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="new-unit-rent"
              className="block text-xs font-semibold text-[#1B2633]"
            >
              Base Monthly Rent
            </label>
            <div className="flex h-10 items-center overflow-hidden rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] focus-within:border-[#158A82] focus-within:ring-1 focus-within:ring-accent">
              <span className="flex h-full items-center border-r border-[#CBD5DC] bg-[#FFFFFF] px-2.5 font-mono text-xs font-semibold text-[#4B5D6B]">
                ₱
              </span>
              <input
                id="new-unit-rent"
                type="number"
                min="0"
                step="0.01"
                required
                disabled={isPending}
                value={baseRent}
                onChange={(e) => setBaseRent(e.target.value)}
                placeholder="12500.00"
                className="h-full w-full bg-transparent px-3 font-mono text-sm text-[#1B2633] tabular-nums placeholder:text-[#4B5D6B]/70 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="new-unit-kwh"
              className="block text-xs font-medium text-[#4B5D6B]"
            >
              Rate Override (Optional)
            </label>
            <div className="flex h-10 items-center overflow-hidden rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] focus-within:border-[#158A82] focus-within:ring-1 focus-within:ring-accent">
              <span className="flex h-full items-center border-r border-[#CBD5DC] bg-[#FFFFFF] px-2 font-mono text-xs font-semibold text-[#4B5D6B]">
                ₱
              </span>
              <input
                id="new-unit-kwh"
                type="number"
                min="0.0001"
                step="0.0001"
                disabled={isPending}
                value={kwhRate}
                onChange={(e) => setKwhRate(e.target.value)}
                placeholder={
              latestGlobalRate !== null
                ? `Global (${formatKwhRate(latestGlobalRate)})`
                : "Inherit monthly rate"
            }
                className="h-full w-full bg-transparent px-2.5 font-mono text-xs text-[#1B2633] tabular-nums placeholder:font-sans placeholder:text-[#4B5D6B]/70 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="new-unit-meter"
              className="block text-xs font-semibold text-[#1B2633]"
            >
              Starting Meter
            </label>
            <div className="flex h-10 items-center overflow-hidden rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] focus-within:border-[#158A82] focus-within:ring-1 focus-within:ring-accent">
              <input
                id="new-unit-meter"
                type="number"
                min="0"
                step="0.01"
                required
                disabled={isPending}
                value={meterReading}
                onChange={(e) => setMeterReading(e.target.value)}
                placeholder="0.00"
                className="h-full w-full bg-transparent px-3 font-mono text-sm text-[#1B2633] tabular-nums placeholder:text-[#4B5D6B]/70 focus:outline-none"
              />
              <span className="flex h-full items-center border-l border-[#CBD5DC] bg-[#FFFFFF] px-2.5 font-mono text-[11px] text-[#4B5D6B]">
                kWh
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="new-unit-rentee"
              className="block text-xs font-medium text-ink"
            >
              Assigned Rentee
            </label>
            <select
              id="new-unit-rentee"
              disabled={isPending}
              value={renteeId}
              onChange={(e) => setRenteeId(e.target.value)}
              className="h-10 w-full rounded-lg border border-border bg-canvas/40 px-3 text-sm text-ink focus:border-accent focus:bg-surface focus:ring-1 focus:ring-accent focus:outline-none"
            >
              <option value="">Vacant (Unassigned)</option>
              {rentees.map((rentee) => {
                const existingUnits = assignedRenteeMap[rentee.id] ?? [];
                const suffix =
                  existingUnits.length > 0
                    ? ` — ${existingUnits.join(", ")}`
                    : !rentee.is_active
                      ? " (Disabled)"
                      : "";
                return (
                  <option key={rentee.id} value={rentee.id}>
                    {rentee.full_name}
                    {suffix}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-ink">
              Base Rent Billing Mode
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-canvas p-1">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setRentBillingMode("prepaid")}
                className={`h-8 rounded-md text-xs font-medium transition-colors ${
                  rentBillingMode === "prepaid"
                    ? "bg-ink text-canvas"
                    : "text-muted hover:text-ink"
                }`}
              >
                Prepaid
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setRentBillingMode("postpaid")}
                className={`h-8 rounded-md text-xs font-medium transition-colors ${
                  rentBillingMode === "postpaid"
                    ? "bg-status-pending-bg text-status-pending-text ring-1 ring-status-pending-text/25"
                    : "text-muted hover:text-ink"
                }`}
              >
                Postpaid
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="new-unit-prepaid"
              className="block text-xs font-medium text-[#4B5D6B]"
            >
              Prepaid Rent Held (₱)
            </label>
            <div className="flex h-10 items-center overflow-hidden rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] focus-within:border-[#158A82] focus-within:ring-1 focus-within:ring-accent">
              <span className="flex h-full items-center border-r border-[#CBD5DC] bg-[#FFFFFF] px-2.5 font-mono text-xs font-semibold text-[#4B5D6B]">
                ₱
              </span>
              <input
                id="new-unit-prepaid"
                type="number"
                min="0"
                step="0.01"
                disabled={isPending}
                value={prepaidHeld}
                onChange={(e) => setPrepaidHeld(e.target.value)}
                placeholder="0.00"
                className="h-full w-full bg-transparent px-3 font-mono text-sm text-[#1B2633] tabular-nums placeholder:text-[#4B5D6B]/70 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="new-unit-deposit"
              className="block text-xs font-medium text-[#4B5D6B]"
            >
              Security Deposit Held (Optional)
            </label>
            <div className="flex h-10 items-center overflow-hidden rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] focus-within:border-[#158A82] focus-within:ring-1 focus-within:ring-accent">
              <span className="flex h-full items-center border-r border-[#CBD5DC] bg-[#FFFFFF] px-2.5 font-mono text-xs font-semibold text-[#4B5D6B]">
                ₱
              </span>
              <input
                id="new-unit-deposit"
                type="number"
                min="0"
                step="0.01"
                disabled={isPending}
                value={depositHeld}
                onChange={(e) => setDepositHeld(e.target.value)}
                placeholder="0.00"
                className="h-full w-full bg-transparent px-3 font-mono text-sm text-[#1B2633] tabular-nums placeholder:text-[#4B5D6B]/70 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              resetForm();
              onClose();
            }}
            disabled={isPending}
            className="h-9 rounded-lg border border-border bg-canvas px-4 text-xs font-medium text-ink transition-colors hover:border-ink/30"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-4 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Saving Unit...
              </>
            ) : (
              "Create Unit"
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
