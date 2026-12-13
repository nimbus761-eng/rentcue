"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/require-admin";
import {
  getManilaTodayDateString,
  resolveRateForBillingMonth,
  type ResolvedMonthlyRate,
} from "@/lib/billing-utils";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import type { UtilityRate } from "@/types/database";
import type { ActionResult } from "./units";

const FALLBACK_POWER_RATE = 12.5;
const billingMonthRegex = /^\d{4}-\d{2}$/;

const upsertMonthlyRateSchema = z.object({
  billingMonth: z
    .string()
    .trim()
    .regex(billingMonthRegex, "Billing month must be formatted as YYYY-MM."),
  ratePerKwh: z.coerce
    .number()
    .finite("Power rate must be a valid number.")
    .positive("Power rate must be greater than ₱0.00/kWh.")
    .max(999_999.9999, "Power rate exceeds maximum allowed value."),
  effectiveLabel: z
    .string()
    .trim()
    .max(120, "Reference note must be 120 characters or fewer.")
    .nullable()
    .optional()
    .transform((val) => (!val ? null : val)),
  applyToAllUnits: z.boolean().optional().default(true),
});

export type UpsertMonthlyPowerRateInput = z.input<
  typeof upsertMonthlyRateSchema
>;

export interface LatestPowerRateInfo {
  ratePerKwh: number;
  billingMonth: string | null;
  effectiveLabel: string | null;
  createdAt: string | null;
  isFallback: boolean;
}

export interface MonthlyRateSchedule {
  currentMonth: string;
  hasCurrentMonthRate: boolean;
  activeRate: number;
  matchedMonth: string | null;
  isFallback: boolean;
  rates: UtilityRate[];
}

export async function getMonthlyRateSchedule(): Promise<MonthlyRateSchedule> {
  const supabase = await createServerSupabase();
  const currentMonth = getManilaTodayDateString().slice(0, 7);

  const { data, error } = await supabase
    .from("utility_rates")
    .select(
      "id, billing_month, rate_per_kwh, effective_label, updated_by, created_at, updated_at"
    )
    .order("billing_month", { ascending: false });

  if (error || !data) {
    return {
      currentMonth,
      hasCurrentMonthRate: false,
      activeRate: FALLBACK_POWER_RATE,
      matchedMonth: null,
      isFallback: true,
      rates: [],
    };
  }

  const rates: UtilityRate[] = data.map((row) => ({
    ...row,
    rate_per_kwh: Number(row.rate_per_kwh),
  }));

  const resolved = resolveRateForBillingMonth(
    currentMonth,
    rates,
    FALLBACK_POWER_RATE
  );

  return {
    currentMonth,
    hasCurrentMonthRate: !resolved.isFallback,
    activeRate: resolved.rate,
    matchedMonth: resolved.matchedMonth,
    isFallback: resolved.isFallback,
    rates,
  };
}

export async function getPowerRateForMonth(
  billingMonth: string
): Promise<ResolvedMonthlyRate> {
  const supabase = await createServerSupabase();

  const { data: exactRow } = await supabase
    .from("utility_rates")
    .select("billing_month, rate_per_kwh")
    .eq("billing_month", billingMonth)
    .maybeSingle();

  if (exactRow) {
    return {
      rate: Number(exactRow.rate_per_kwh),
      isFallback: false,
      matchedMonth: exactRow.billing_month,
    };
  }

  const { data: latestRow } = await supabase
    .from("utility_rates")
    .select("billing_month, rate_per_kwh")
    .order("billing_month", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestRow) {
    return {
      rate: Number(latestRow.rate_per_kwh),
      isFallback: true,
      matchedMonth: latestRow.billing_month,
    };
  }

  return {
    rate: FALLBACK_POWER_RATE,
    isFallback: true,
    matchedMonth: null,
  };
}

export async function getLatestPowerRate(): Promise<LatestPowerRateInfo> {
  const schedule = await getMonthlyRateSchedule();
  const latest = schedule.rates[0] ?? null;

  if (!latest) {
    return {
      ratePerKwh: FALLBACK_POWER_RATE,
      billingMonth: null,
      effectiveLabel: null,
      createdAt: null,
      isFallback: true,
    };
  }

  return {
    ratePerKwh: latest.rate_per_kwh,
    billingMonth: latest.billing_month,
    effectiveLabel: latest.effective_label,
    createdAt: latest.updated_at ?? latest.created_at,
    isFallback: false,
  };
}

export async function upsertMonthlyPowerRateAction(
  input: UpsertMonthlyPowerRateInput
): Promise<ActionResult<{ id: string; billingMonth: string; ratePerKwh: number }>> {
  const { supabase, user } = await requireAdmin();

  const parsed = upsertMonthlyRateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid monthly power rate.",
    };
  }

  const { billingMonth, ratePerKwh, effectiveLabel, applyToAllUnits } =
    parsed.data;

  const { data, error } = await supabase
    .from("utility_rates")
    .upsert(
      {
        billing_month: billingMonth,
        rate_per_kwh: ratePerKwh,
        effective_label: effectiveLabel,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "billing_month" }
    )
    .select("id, billing_month, rate_per_kwh")
    .single();

  if (error || !data) {
    console.error(
      "[rates] upsertMonthlyPowerRateAction failed:",
      error?.code,
      error?.message
    );
    return {
      ok: false,
      error:
        "Failed to save monthly power rate. Ensure migration 006_monthly_power_rates.sql has been applied.",
    };
  }

  if (applyToAllUnits) {
    const { error: clearOverridesError } = await supabase
      .from("units")
      .update({ default_kwh_rate: null })
      .not("default_kwh_rate", "is", null);

    if (clearOverridesError) {
      console.error(
        "[rates] Monthly rate saved, but failed to clear per-unit overrides:",
        clearOverridesError.code,
        clearOverridesError.message
      );
    }
  }

  revalidatePath("/admin");
  revalidatePath("/admin/billing");
  revalidatePath("/admin/rentees");

  return {
    ok: true,
    message: applyToAllUnits
      ? `Saved ${billingMonth} rate and applied across all units.`
      : `Saved ${billingMonth} rate (per-unit overrides preserved).`,
    data: {
      id: data.id,
      billingMonth: data.billing_month,
      ratePerKwh: Number(data.rate_per_kwh),
    },
  };
}
