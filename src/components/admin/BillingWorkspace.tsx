"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import type { MonthlyRateSchedule } from "@/app/actions/rates";
import { formatBillingMonthLabel } from "@/lib/billing-utils";
import { formatKwhRate } from "@/lib/format";
import { DynamicBillBuilder } from "./DynamicBillBuilder";
import { InvoiceLedger } from "./InvoiceLedger";
import { PowerRateBar } from "./PowerRateBar";
import type { InvoiceWithDetails, UnitWithDetails } from "./types";

type BillingTab = "statements" | "new" | "rates";

interface BillingWorkspaceProps {
  occupiedUnits: UnitWithDetails[];
  invoices: InvoiceWithDetails[];
  rateSchedule: MonthlyRateSchedule;
  todayStr: string;
}

export function BillingWorkspace({
  occupiedUnits,
  invoices,
  rateSchedule,
  todayStr,
}: BillingWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<BillingTab>(
    invoices.length === 0 ? "new" : "statements"
  );

  const monthLabel = formatBillingMonthLabel(rateSchedule.currentMonth);

  return (
    <div className="space-y-6">
      {/* Clean Page Header + Inline Rate & Primary Action */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Billing
        </h1>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveTab("rates")}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-surface px-3 text-xs text-muted transition-colors hover:border-ink/30 hover:text-ink"
          >
            {!rateSchedule.hasCurrentMonthRate ? (
              <span
                className="h-1.5 w-1.5 rounded-full bg-status-pending-text"
                aria-hidden="true"
              />
            ) : null}
            <span>
              {rateSchedule.hasCurrentMonthRate
                ? `${monthLabel} rate:`
                : `${monthLabel} rate pending ·`}
            </span>
            <span className="font-mono font-semibold text-ink tabular-nums">
              {formatKwhRate(rateSchedule.activeRate)}
            </span>
          </button>

          {activeTab !== "new" ? (
            <button
              type="button"
              onClick={() => setActiveTab("new")}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Statement
            </button>
          ) : null}
        </div>
      </div>

      {/* Minimal Underline Workspace Tabs */}
      <div
        role="tablist"
        aria-label="Billing sections"
        className="flex items-center gap-6 border-b border-border"
      >
        {(
          [
            {
              key: "statements",
              label: "Statements",
              count: invoices.length,
            },
            {
              key: "new",
              label: "New Statement",
            },
            {
              key: "rates",
              label: "Power Rates",
              alert: !rateSchedule.hasCurrentMonthRate,
            },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.key)}
              className={`relative inline-flex items-center gap-2 pb-3 text-sm font-medium transition-colors ${selected ? "text-ink" : "text-muted hover:text-ink"
                }`}
            >
              <span>{tab.label}</span>
              {"count" in tab ? (
                <span className="font-mono text-xs text-muted tabular-nums">
                  {tab.count}
                </span>
              ) : null}
              {"alert" in tab && tab.alert ? (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-status-pending-text"
                  aria-hidden="true"
                />
              ) : null}
              {selected ? (
                <span
                  aria-hidden="true"
                  className="absolute right-0 -bottom-px left-0 h-0.5 bg-ink"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Single Focused Panel at a Time */}
      {activeTab === "statements" ? (
        <InvoiceLedger
          invoices={invoices}
          monthlyRates={rateSchedule.rates}
          latestGlobalRate={rateSchedule.activeRate}
          todayStr={todayStr}
          onCreateNew={() => setActiveTab("new")}
        />
      ) : null}

      {activeTab === "new" ? (
        <DynamicBillBuilder
          occupiedUnits={occupiedUnits}
          monthlyRates={rateSchedule.rates}
          latestGlobalRate={rateSchedule.activeRate}
          todayStr={todayStr}
          onViewStatements={() => setActiveTab("statements")}
        />
      ) : null}

      {activeTab === "rates" ? <PowerRateBar schedule={rateSchedule} /> : null}
    </div>
  );
}
