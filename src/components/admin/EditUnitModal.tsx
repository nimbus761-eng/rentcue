"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Check, Loader2, Plus, Trash2, X } from "lucide-react";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import {
  addRecurringChargeAction,
  deleteRecurringChargeAction,
  updateRecurringChargeAction,
  updateUnitFullAction,
} from "@/app/actions/units";
import { formatKwhRate } from "@/lib/format";
import type { UnitBillingMode } from "@/types/database";
import type { RenteeSummary, UnitWithDetails } from "./types";

interface EditUnitModalProps {
  unit: UnitWithDetails | null;
  rentees: RenteeSummary[];
  latestGlobalRate: number | null;
  onClose: () => void;
}

interface EditableChargeRow {
  id: string;
  label: string;
  amount: string;
  dueDay: string;
  billingMode: UnitBillingMode;
  isActive: boolean;
}

export function EditUnitModal({
  unit,
  rentees,
  latestGlobalRate,
  onClose,
}: EditUnitModalProps) {
  const [unitCode, setUnitCode] = useState(unit?.unit_code ?? "");
  const [baseRent, setBaseRent] = useState(
    unit ? String(unit.base_monthly_rent) : "0"
  );
  const [rentDueDay, setRentDueDay] = useState(
    unit?.rent_due_day ? String(unit.rent_due_day) : ""
  );
  const [rentBillingMode, setRentBillingMode] = useState<UnitBillingMode>(
    unit?.rent_billing_mode ?? "prepaid"
  );
  const [prepaidHeld, setPrepaidHeld] = useState(
    unit ? String(unit.prepaid_rent_held ?? 0) : "0"
  );
  const [depositHeld, setDepositHeld] = useState(
    unit ? String(unit.security_deposit_held ?? 0) : "0"
  );
  const [kwhRate, setKwhRate] = useState(
    unit && unit.default_kwh_rate !== null ? String(unit.default_kwh_rate) : ""
  );
  const [meterReading, setMeterReading] = useState(
    unit ? String(unit.last_electric_reading) : "0"
  );
  const [renteeId, setRenteeId] = useState(unit?.rentee_id ?? "");

  const [charges, setCharges] = useState<EditableChargeRow[]>(
    (unit?.unit_recurring_charges ?? []).map((c) => ({
      id: c.id,
      label: c.label,
      amount: String(c.amount),
      dueDay: c.due_day ? String(c.due_day) : "",
      billingMode: c.billing_mode ?? "postpaid",
      isActive: c.is_active,
    }))
  );

  const [newLabel, setNewLabel] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [newChargeMode, setNewChargeMode] =
    useState<UnitBillingMode>("postpaid");
  const [error, setError] = useState<string | null>(null);
  const [chargeMessage, setChargeMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  if (!unit) return null;

  function handleSaveAll(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!unit) return;
    setError(null);
    setChargeMessage(null);

    startTransition(async () => {
      showLoading("Saving unit…", "Updating unit settings and recurring fees");
      try {
        const unitRes = await updateUnitFullAction({
          unit_id: unit.id,
          unit_code: unitCode,
          base_monthly_rent: Number(baseRent),
          rent_due_day: rentDueDay.trim() === "" ? null : Number(rentDueDay),
          rent_billing_mode: rentBillingMode,
          prepaid_rent_held: prepaidHeld === "" ? 0 : Number(prepaidHeld),
          security_deposit_held: depositHeld === "" ? 0 : Number(depositHeld),
          default_kwh_rate: kwhRate.trim() === "" ? null : Number(kwhRate),
          last_electric_reading: Number(meterReading),
          rentee_id: renteeId || null,
        });

        if (!unitRes.ok) {
          setError(unitRes.error);
          return;
        }

        // Persist any edited recurring charge rows
        for (const charge of charges) {
          const res = await updateRecurringChargeAction({
            charge_id: charge.id,
            label: charge.label,
            amount: Number(charge.amount),
            due_day: charge.dueDay.trim() === "" ? null : Number(charge.dueDay),
            billing_mode: charge.billingMode,
            is_active: charge.isActive,
          });
          if (!res.ok) {
            setError(res.error);
            return;
          }
        }

        onClose();
      } finally {
        hideLoading();
      }
    });
  }

  function handleAddCharge() {
    if (!unit || !newLabel.trim() || newAmount === "") return;
    setError(null);
    setChargeMessage(null);

    const label = newLabel.trim();
    const amountNum = Number(newAmount);

    startTransition(async () => {
      const res = await addRecurringChargeAction({
        unit_id: unit.id,
        label,
        amount: amountNum,
        billing_mode: newChargeMode,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (res.data?.id) {
        setCharges((prev) => [
          ...prev,
          {
            id: res.data!.id,
            label,
            amount: String(amountNum),
            dueDay: "",
            billingMode: newChargeMode,
            isActive: true,
          },
        ]);
      }
      setNewLabel("");
      setNewAmount("");
      setChargeMessage(`Added "${label}".`);
    });
  }

  function handleDeleteCharge(chargeId: string) {
    setError(null);
    setChargeMessage(null);
    startTransition(async () => {
      const res = await deleteRecurringChargeAction({ charge_id: chargeId });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCharges((prev) => prev.filter((c) => c.id !== chargeId));
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-unit-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
    >
      <div className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-y-auto scroll-smooth rounded-xl border border-border bg-surface shadow-lg">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-border bg-surface px-4 py-4 sm:px-6">
          <div>
            <p className="eyebrow">
              Unit Configuration
            </p>
            <h3
              id="edit-unit-title"
              className="mt-0.5 text-base font-semibold text-ink"
            >
              Edit Unit — {unit.unit_code}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close edit unit modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-canvas text-muted hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSaveAll} className="space-y-5 px-4 py-4 sm:px-6 sm:py-5">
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

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <label
                htmlFor="modal-unit-code"
                className="block text-xs font-medium text-ink"
              >
                Unit Code / Name
              </label>
              <input
                id="modal-unit-code"
                type="text"
                required
                disabled={isPending}
                value={unitCode}
                onChange={(e) => setUnitCode(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-canvas/40 px-3 text-xs text-ink focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="modal-unit-rent"
                className="block text-xs font-semibold text-[#1B2633]"
              >
                Base Monthly Rent
              </label>
              <div className="flex h-9 items-center overflow-hidden rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] focus-within:border-[#158A82]">
                <span className="flex h-full items-center border-r border-[#CBD5DC] bg-[#FFFFFF] px-2.5 font-mono text-xs font-semibold text-[#4B5D6B]">
                  ₱
                </span>
                <input
                  id="modal-unit-rent"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  disabled={isPending}
                  value={baseRent}
                  onChange={(e) => setBaseRent(e.target.value)}
                  className="h-full w-full bg-transparent px-2.5 font-mono text-xs text-[#1B2633] tabular-nums focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="modal-unit-rent-day"
                className="block text-xs font-medium text-[#4B5D6B]"
              >
                Default Rent Due Day
              </label>
              <div className="flex h-9 items-center overflow-hidden rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] focus-within:border-[#158A82]">
                <input
                  id="modal-unit-rent-day"
                  type="number"
                  min="1"
                  max="31"
                  step="1"
                  disabled={isPending}
                  value={rentDueDay}
                  onChange={(e) => setRentDueDay(e.target.value)}
                  placeholder="e.g. 5"
                  className="h-full w-full bg-transparent px-2.5 font-mono text-xs text-[#1B2633] tabular-nums placeholder:font-sans placeholder:text-[#4B5D6B]/70 focus:outline-none"
                />
                <span className="flex h-full items-center border-l border-[#CBD5DC] bg-[#FFFFFF] px-2 font-mono text-[10px] text-[#4B5D6B]">
                  day
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="modal-unit-kwh"
                className="block text-xs font-medium text-[#4B5D6B]"
              >
                Rate Override (Blank = Global)
              </label>
              <div className="flex h-9 items-center overflow-hidden rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] focus-within:border-[#158A82]">
                <span className="flex h-full items-center border-r border-[#CBD5DC] bg-[#FFFFFF] px-2 font-mono text-xs font-semibold text-[#4B5D6B]">
                  ₱
                </span>
                <input
                  id="modal-unit-kwh"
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
                  className="h-full w-full bg-transparent px-2 font-mono text-xs text-[#1B2633] tabular-nums placeholder:font-sans placeholder:text-[#4B5D6B]/70 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="modal-unit-meter"
                className="block text-xs font-semibold text-[#1B2633]"
              >
                Electric Meter Baseline
              </label>
              <div className="flex h-9 items-center overflow-hidden rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] focus-within:border-[#158A82]">
                <input
                  id="modal-unit-meter"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  disabled={isPending}
                  value={meterReading}
                  onChange={(e) => setMeterReading(e.target.value)}
                  className="h-full w-full bg-transparent px-2.5 font-mono text-xs text-[#1B2633] tabular-nums focus:outline-none"
                />
                <span className="flex h-full items-center border-l border-[#CBD5DC] bg-[#FFFFFF] px-2 font-mono text-[10px] text-[#4B5D6B]">
                  kWh
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="modal-unit-rentee"
                className="block text-xs font-medium text-ink"
              >
                Assigned Rentee
              </label>
              <select
                id="modal-unit-rentee"
                disabled={isPending}
                value={renteeId}
                onChange={(e) => setRenteeId(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-canvas/40 px-2.5 text-xs text-ink focus:border-accent focus:bg-surface focus:outline-none"
              >
                <option value="">Vacant (Unassigned)</option>
                {rentees.map((rentee) => (
                  <option key={rentee.id} value={rentee.id}>
                    {rentee.full_name}
                    {!rentee.is_active ? " (Disabled)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Billing Mode & Held Move-In Balances */}
          <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-3">
            <div className="space-y-1">
              <span className="block text-xs font-medium text-ink">
                Base Rent Billing Mode
              </span>
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-canvas p-1">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setRentBillingMode("prepaid")}
                  className={`h-7 rounded-md text-[11px] font-medium transition-colors ${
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
                  className={`h-7 rounded-md text-[11px] font-medium transition-colors ${
                    rentBillingMode === "postpaid"
                      ? "bg-status-pending-bg text-status-pending-text ring-1 ring-status-pending-text/25"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  Postpaid
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="modal-unit-prepaid"
                className="block text-xs font-medium text-ink"
              >
                Prepaid Rent Held (₱)
              </label>
              <input
                id="modal-unit-prepaid"
                type="number"
                min="0"
                step="0.01"
                disabled={isPending}
                value={prepaidHeld}
                onChange={(e) => setPrepaidHeld(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-canvas/40 px-3 font-mono text-xs text-ink tabular-nums focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="modal-unit-deposit"
                className="block text-xs font-medium text-ink"
              >
                Security Deposit Held (₱)
              </label>
              <input
                id="modal-unit-deposit"
                type="number"
                min="0"
                step="0.01"
                disabled={isPending}
                value={depositHeld}
                onChange={(e) => setDepositHeld(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-canvas/40 px-3 font-mono text-xs text-ink tabular-nums focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>
          </div>

          {/* Recurring Charges Editor */}
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold tracking-wide text-ink uppercase">
                Monthly Recurring Charges
              </p>
              {chargeMessage ? (
                <span className="text-xs text-status-paid-text">
                  {chargeMessage}
                </span>
              ) : null}
            </div>

            {charges.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border bg-canvas/40 px-3.5 py-3 text-xs text-muted">
                No recurring charges on this unit yet.
              </p>
            ) : (
              <div className="space-y-2">
                {charges.map((charge) => (
                  <div
                    key={charge.id}
                    className="grid grid-cols-12 items-center gap-2 rounded-lg border border-border bg-canvas/35 p-2.5"
                  >
                    <div className="col-span-1 flex justify-center">
                      <input
                        type="checkbox"
                        checked={charge.isActive}
                        disabled={isPending}
                        aria-label={`Active status for ${charge.label}`}
                        onChange={(e) =>
                          setCharges((prev) =>
                            prev.map((c) =>
                              c.id === charge.id
                                ? { ...c, isActive: e.target.checked }
                                : c
                            )
                          )
                        }
                        className="h-4 w-4 rounded border-border accent-accent"
                      />
                    </div>

                    <div className="col-span-4">
                      <input
                        type="text"
                        required
                        disabled={isPending}
                        value={charge.label}
                        onChange={(e) =>
                          setCharges((prev) =>
                            prev.map((c) =>
                              c.id === charge.id
                                ? { ...c, label: e.target.value }
                                : c
                            )
                          )
                        }
                        placeholder="Charge label"
                        className="h-8 w-full rounded-md border border-border bg-surface px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
                      />
                    </div>

                    <div className="col-span-2">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          setCharges((prev) =>
                            prev.map((c) =>
                              c.id === charge.id
                                ? {
                                    ...c,
                                    billingMode:
                                      c.billingMode === "prepaid"
                                        ? "postpaid"
                                        : "prepaid",
                                  }
                                : c
                            )
                          )
                        }
                        title="Click to toggle Prepaid / Postpaid"
                        className={`h-8 w-full rounded-md px-1.5 text-[10px] font-semibold uppercase transition-colors ${
                          charge.billingMode === "prepaid"
                            ? "border border-ink/20 bg-ink/10 text-ink"
                            : "border border-status-pending-text/25 bg-status-pending-bg text-status-pending-text"
                        }`}
                      >
                        {charge.billingMode === "prepaid"
                          ? "Prepaid"
                          : "Postpaid"}
                      </button>
                    </div>

                    <div className="col-span-2">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        disabled={isPending}
                        value={charge.amount}
                        onChange={(e) =>
                          setCharges((prev) =>
                            prev.map((c) =>
                              c.id === charge.id
                                ? { ...c, amount: e.target.value }
                                : c
                            )
                          )
                        }
                        placeholder="₱ Amount"
                        className="h-8 w-full rounded-md border border-border bg-surface px-2 text-right font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
                      />
                    </div>

                    <div className="col-span-2">
                      <input
                        type="number"
                        min="1"
                        max="31"
                        step="1"
                        disabled={isPending}
                        value={charge.dueDay}
                        onChange={(e) =>
                          setCharges((prev) =>
                            prev.map((c) =>
                              c.id === charge.id
                                ? { ...c, dueDay: e.target.value }
                                : c
                            )
                          )
                        }
                        placeholder="Day"
                        title="Optional default due day (1-31)"
                        className="h-8 w-full rounded-md border border-border bg-surface px-2 text-center font-mono text-xs text-ink tabular-nums placeholder:font-sans placeholder:text-muted/70 focus:border-accent focus:outline-none"
                      />
                    </div>

                    <div className="col-span-1 flex justify-end">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDeleteCharge(charge.id)}
                        aria-label={`Delete ${charge.label}`}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-status-overdue-bg hover:text-status-overdue-text"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Quick Add Row inside Modal */}
            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              <input
                type="text"
                disabled={isPending}
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="New charge label (e.g. Fixed Water)"
                className="h-8 flex-1 rounded-md border border-border bg-canvas/40 px-2.5 text-xs text-ink placeholder:text-muted/70 focus:border-accent focus:bg-surface focus:outline-none"
              />
              <div className="flex gap-2">
                <select
                  aria-label="New recurring charge billing mode"
                  disabled={isPending}
                  value={newChargeMode}
                  onChange={(e) =>
                    setNewChargeMode(e.target.value as UnitBillingMode)
                  }
                  className="h-8 rounded-md border border-border bg-canvas/40 px-2 text-xs text-ink focus:border-accent focus:bg-surface focus:outline-none"
                >
                  <option value="postpaid">Postpaid</option>
                  <option value="prepaid">Prepaid</option>
                </select>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={isPending}
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  placeholder="₱ Amount"
                  className="h-8 w-24 rounded-md border border-border bg-canvas/40 px-2 font-mono text-xs text-ink tabular-nums placeholder:font-sans placeholder:text-muted/70 focus:border-accent focus:bg-surface focus:outline-none"
                />
                <button
                  type="button"
                  disabled={isPending || !newLabel.trim() || newAmount === ""}
                  onClick={handleAddCharge}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-canvas px-3 text-xs font-medium text-ink hover:border-accent/40 hover:text-accent disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-border pt-4">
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
              disabled={isPending}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-4 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {isPending ? (
                <>
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  Saving Unit...
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Save Unit &amp; Charges
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
