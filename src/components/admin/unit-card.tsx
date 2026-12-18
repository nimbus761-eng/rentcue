"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  Gauge,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  UserRound,
  Zap,
} from "lucide-react";
import {
  addRecurringChargeAction,
  deleteRecurringChargeAction,
  toggleRecurringChargeAction,
} from "@/app/actions/units";
import { BILLING_MODE_STYLES } from "@/lib/billing-utils";
import { formatKwhRate, formatMeterReading, formatPHP } from "@/lib/format";
import type { UnitBillingMode } from "@/types/database";
import { EditUnitModal } from "./EditUnitModal";
import {
  isSyntheticTenantEmail,
  type RenteeSummary,
  type UnitWithDetails,
} from "./types";

interface UnitCardProps {
  unit: UnitWithDetails;
  rentees: RenteeSummary[];
  latestGlobalRate: number | null;
}

export function UnitCard({ unit, rentees, latestGlobalRate }: UnitCardProps) {
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [newChargeLabel, setNewChargeLabel] = useState("");
  const [newChargeAmount, setNewChargeAmount] = useState("");
  const [newChargeMode, setNewChargeMode] =
    useState<UnitBillingMode>("postpaid");
  const [chargeError, setChargeError] = useState<string | null>(null);
  const [isMutatingCharge, startChargeTransition] = useTransition();

  const charges = unit.unit_recurring_charges ?? [];
  const activeRecurringTotal = charges
    .filter((c) => c.is_active)
    .reduce((sum, c) => sum + Number(c.amount), 0);
  const fixedMonthlyTotal =
    Number(unit.base_monthly_rent) + activeRecurringTotal;

  function handleAddCharge(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setChargeError(null);

    startChargeTransition(async () => {
      const res = await addRecurringChargeAction({
        unit_id: unit.id,
        label: newChargeLabel,
        amount: Number(newChargeAmount),
        billing_mode: newChargeMode,
      });

      if (!res.ok) {
        setChargeError(res.error);
        return;
      }

      setNewChargeLabel("");
      setNewChargeAmount("");
    });
  }

  function handleToggleCharge(chargeId: string, nextActive: boolean) {
    setChargeError(null);
    startChargeTransition(async () => {
      const res = await toggleRecurringChargeAction({
        charge_id: chargeId,
        is_active: nextActive,
      });
      if (!res.ok) {
        setChargeError(res.error);
      }
    });
  }

  function handleDeleteCharge(chargeId: string) {
    setChargeError(null);
    startChargeTransition(async () => {
      const res = await deleteRecurringChargeAction({ charge_id: chargeId });
      if (!res.ok) {
        setChargeError(res.error);
      }
    });
  }

  return (
    <article className="glass-card flex flex-col overflow-hidden rounded-2xl">
      {/* Card Header */}
      <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold tracking-tight text-ink">
              {unit.unit_code}
            </h3>

            {unit.rentee ? (
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${
                  unit.rentee.is_active
                    ? "bg-status-paid-bg text-status-paid-text"
                    : "bg-status-pending-bg text-status-pending-text"
                }`}
              >
                <UserRound className="h-3 w-3" aria-hidden="true" />
                {unit.rentee.full_name}
                {!unit.rentee.is_active ? " (Disabled)" : ""}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-md border border-border bg-canvas px-2 py-0.5 text-xs font-medium text-muted">
                Vacant
              </span>
            )}
          </div>

          {unit.rentee ? (
            <p className="mt-1 truncate text-xs text-muted">
              {unit.rentee.phone ? (
                <span className="font-mono tabular-nums">
                  {unit.rentee.phone}
                </span>
              ) : !isSyntheticTenantEmail(unit.rentee.email) ? (
                <span className="font-mono">{unit.rentee.email}</span>
              ) : (
                "Password-only access"
              )}
            </p>
          ) : (
            <p className="mt-1 text-xs text-muted">
              No rentee currently assigned
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsEditModalOpen(true)}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-canvas px-2.5 text-xs font-medium text-ink transition-colors hover:border-accent/40 hover:text-accent"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          Edit Unit
        </button>
      </div>

      {/* Financial / Meter Summary */}
      <div className="grid grid-cols-3 divide-x divide-border border-b border-border bg-canvas/35">
        <div className="px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-[11px] font-medium text-muted">Base Rent</p>
            <span
              className={`rounded px-1.5 py-0.25 text-[9px] font-semibold uppercase ${
                BILLING_MODE_STYLES[unit.rent_billing_mode ?? "prepaid"]
                  .className
              }`}
            >
              {
                BILLING_MODE_STYLES[unit.rent_billing_mode ?? "prepaid"]
                  .shortLabel
              }
            </span>
          </div>
          <p className="mt-1 font-mono text-sm font-semibold text-ink tabular-nums">
            {formatPHP(unit.base_monthly_rent)}
          </p>
          {unit.rent_due_day ? (
            <p className="mt-0.5 font-mono text-[10px] text-muted tabular-nums">
              Due day {unit.rent_due_day}
            </p>
          ) : null}
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1 text-[11px] font-medium text-muted">
            <Zap className="h-3 w-3 text-accent" aria-hidden="true" />
            {unit.default_kwh_rate !== null ? "Unit Rate Override" : "Power Rate"}
          </p>
          <p className="mt-1 font-mono text-sm font-semibold text-ink tabular-nums">
            {unit.default_kwh_rate !== null
              ? formatKwhRate(unit.default_kwh_rate)
              : latestGlobalRate !== null
                ? formatKwhRate(latestGlobalRate)
                : "Not set"}
          </p>
          {unit.default_kwh_rate === null ? (
            <p className="mt-0.5 text-[10px] text-muted">
              Inherits Global Rate
            </p>
          ) : null}
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1 text-[11px] font-medium text-muted">
            <Gauge className="h-3 w-3 text-muted" aria-hidden="true" />
            Meter Base
          </p>
          <p className="mt-1 font-mono text-sm font-semibold text-ink tabular-nums">
            {formatMeterReading(unit.last_electric_reading)}
          </p>
        </div>
      </div>

      {/* Held Move-In Prepaid / Security Deposit Strip */}
      {unit.prepaid_rent_held > 0 || unit.security_deposit_held > 0 ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-border bg-canvas/55 px-5 py-2 text-[11px] text-muted">
          {unit.prepaid_rent_held > 0 ? (
            <span>
              Prepaid Held:{" "}
              <strong className="font-mono font-semibold text-ink tabular-nums">
                {formatPHP(unit.prepaid_rent_held)}
              </strong>
            </span>
          ) : null}
          {unit.security_deposit_held > 0 ? (
            <span>
              Security Deposit:{" "}
              <strong className="font-mono font-semibold text-ink tabular-nums">
                {formatPHP(unit.security_deposit_held)}
              </strong>
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Monthly Recurring Charges */}
      <div className="flex flex-1 flex-col px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold tracking-wide text-ink uppercase">
            Monthly Recurring Charges
          </p>
          <span className="font-mono text-xs text-muted tabular-nums">
            {charges.filter((c) => c.is_active).length} active
          </span>
        </div>

        {chargeError ? (
          <div
            role="alert"
            className="mt-2.5 flex items-start gap-2 rounded-lg border border-status-overdue-text/20 bg-status-overdue-bg px-3 py-2 text-xs text-status-overdue-text"
          >
            <AlertCircle
              className="mt-0.5 h-3.5 w-3.5 shrink-0"
              aria-hidden="true"
            />
            <span>{chargeError}</span>
          </div>
        ) : null}

        {charges.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-border bg-canvas/40 px-3 py-3 text-xs text-muted">
            No custom monthly fees yet (e.g., Fiber Wi-Fi, Fixed Water, Garbage
            Fee, Parking).
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
            {charges.map((charge) => (
              <li
                key={charge.id}
                className={`flex items-center justify-between gap-3 px-3 py-2.5 text-sm transition-opacity ${
                  charge.is_active ? "bg-surface" : "bg-canvas/50 opacity-65"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={charge.is_active}
                    aria-label={`Toggle ${charge.label}`}
                    disabled={isMutatingCharge}
                    onClick={() =>
                      handleToggleCharge(charge.id, !charge.is_active)
                    }
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                      charge.is_active
                        ? "border-status-paid-text/30 bg-status-paid-text"
                        : "border-border bg-canvas"
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 rounded-full bg-surface transition-transform ${
                        charge.is_active ? "translate-x-4" : "translate-x-0.5"
                      }`}
                    />
                  </button>

                  <span
                    className={`truncate text-xs font-medium ${
                      charge.is_active
                        ? "text-ink"
                        : "text-muted line-through"
                    }`}
                  >
                    {charge.label}
                  </span>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.25 text-[9px] font-semibold uppercase ${
                      BILLING_MODE_STYLES[charge.billing_mode ?? "postpaid"]
                        .className
                    }`}
                  >
                    {
                      BILLING_MODE_STYLES[charge.billing_mode ?? "postpaid"]
                        .shortLabel
                    }
                  </span>
                  {charge.due_day ? (
                    <span className="shrink-0 rounded border border-border bg-canvas px-1.5 py-0.25 font-mono text-[10px] text-muted tabular-nums">
                      Day {charge.due_day}
                    </span>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  <span className="font-mono text-xs font-medium text-ink tabular-nums">
                    {formatPHP(charge.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteCharge(charge.id)}
                    disabled={isMutatingCharge}
                    aria-label={`Remove ${charge.label}`}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-status-overdue-bg hover:text-status-overdue-text disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {/* Inline Add Recurring Charge Form */}
        <form
          onSubmit={handleAddCharge}
          className="mt-3 flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            required
            disabled={isMutatingCharge}
            value={newChargeLabel}
            onChange={(e) => setNewChargeLabel(e.target.value)}
            placeholder="Fee label (e.g. Fiber Wi-Fi)"
            aria-label={`New recurring charge label for ${unit.unit_code}`}
            className="h-9 flex-1 rounded-lg border border-border bg-canvas/40 px-3 text-xs text-ink placeholder:text-muted/70 focus:border-accent focus:bg-surface focus:outline-none"
          />
          <div className="flex gap-2">
            <select
              aria-label={`Billing mode for new charge on ${unit.unit_code}`}
              disabled={isMutatingCharge}
              value={newChargeMode}
              onChange={(e) =>
                setNewChargeMode(e.target.value as UnitBillingMode)
              }
              className="h-9 rounded-lg border border-border bg-canvas/40 px-2 text-xs text-ink focus:border-accent focus:bg-surface focus:outline-none"
            >
              <option value="postpaid">Postpaid</option>
              <option value="prepaid">Prepaid</option>
            </select>
            <input
              type="number"
              min="0"
              step="0.01"
              required
              disabled={isMutatingCharge}
              value={newChargeAmount}
              onChange={(e) => setNewChargeAmount(e.target.value)}
              placeholder="₱ Amount"
              aria-label={`New recurring charge amount for ${unit.unit_code}`}
              className="h-9 w-24 rounded-lg border border-border bg-canvas/40 px-2.5 font-mono text-xs text-ink tabular-nums placeholder:text-muted/70 focus:border-accent focus:bg-surface focus:outline-none"
            />
            <button
              type="submit"
              disabled={isMutatingCharge}
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-border bg-canvas px-3 text-xs font-medium text-ink transition-colors hover:border-accent/40 hover:text-accent disabled:opacity-60"
            >
              {isMutatingCharge ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Add
            </button>
          </div>
        </form>
      </div>

      {/* Card Footer Subtotal */}
      <div className="flex items-center justify-between border-t border-border bg-canvas/60 px-5 py-3">
        <span className="text-xs text-muted">
          Fixed Monthly Total (excl. electricity)
        </span>
        <span className="font-mono text-sm font-semibold text-ink tabular-nums">
          {formatPHP(fixedMonthlyTotal)}
        </span>
      </div>

      <EditUnitModal
        key={isEditModalOpen ? unit.id : "closed"}
        unit={isEditModalOpen ? unit : null}
        rentees={rentees}
        latestGlobalRate={latestGlobalRate}
        onClose={() => setIsEditModalOpen(false)}
      />
    </article>
  );
}
