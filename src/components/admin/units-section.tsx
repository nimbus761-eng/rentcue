"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { formatPHP } from "@/lib/format";
import type { RenteeSummary, UnitWithDetails } from "./types";
import { UnitCard } from "./unit-card";
import { UnitFormDrawer } from "./unit-form-drawer";

interface UnitsSectionProps {
  units: UnitWithDetails[];
  rentees: RenteeSummary[];
  latestGlobalRate: number | null;
}

export function UnitsSection({
  units,
  rentees,
  latestGlobalRate,
}: UnitsSectionProps) {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const occupiedCount = units.filter((u) => u.rentee_id !== null).length;
  const vacantCount = units.length - occupiedCount;
  const totalFixedMonthly = units.reduce((sum, unit) => {
    const recurring = (unit.unit_recurring_charges ?? [])
      .filter((c) => c.is_active)
      .reduce((acc, c) => acc + Number(c.amount), 0);
    return sum + Number(unit.base_monthly_rent) + recurring;
  }, 0);

  const assignedRenteeMap: Record<string, string[]> = {};
  for (const unit of units) {
    if (unit.rentee_id) {
      assignedRenteeMap[unit.rentee_id] = [
        ...(assignedRenteeMap[unit.rentee_id] ?? []),
        unit.unit_code,
      ];
    }
  }

  return (
    <section aria-labelledby="units-section-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">
            Section A
          </p>
          <h2
            id="units-section-heading"
            className="mt-1 text-xl font-semibold tracking-tight text-ink"
          >
            Rental Units &amp; Monthly Recurring Setup
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            Configure base rent, default electricity rates, starting meter
            baselines, and unit-specific recurring charges.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsDrawerOpen((prev) => !prev)}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {isDrawerOpen ? "Close Form" : "Add New Unit"}
        </button>
      </div>

      {/* Compact Occupancy & Baseline Strip */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface px-4 py-3.5">
          <p className="text-xs text-muted">Total Units</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink tabular-nums">
            {units.length}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface px-4 py-3.5">
          <p className="text-xs text-muted">Occupied</p>
          <p className="mt-1 font-mono text-xl font-semibold text-status-paid-text tabular-nums">
            {occupiedCount}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface px-4 py-3.5">
          <p className="text-xs text-muted">Vacant</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink tabular-nums">
            {vacantCount}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface px-4 py-3.5">
          <p className="text-xs text-muted">Scheduled Fixed Monthly</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink tabular-nums">
            {formatPHP(totalFixedMonthly)}
          </p>
        </div>
      </div>

      <UnitFormDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        rentees={rentees}
        assignedRenteeMap={assignedRenteeMap}
        latestGlobalRate={latestGlobalRate}
      />

      {units.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface px-6 py-12 text-center">
          <h3 className="mt-4 text-sm font-semibold text-ink">
            No rental units configured yet
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted">
            Add your first unit to set its base monthly rent, electricity rate
            per kWh, meter baseline, and monthly recurring fees.
          </p>
          {!isDrawerOpen ? (
            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-medium text-white hover:bg-accent-hover"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add First Unit
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {units.map((unit) => (
            <UnitCard
              key={unit.id}
              unit={unit}
              rentees={rentees}
              latestGlobalRate={latestGlobalRate}
            />
          ))}
        </div>
      )}
    </section>
  );
}
