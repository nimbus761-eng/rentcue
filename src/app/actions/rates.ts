"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/require-owner";
import {
  getManilaTodayDateString,
  resolveRateForBillingMonth,
  type ResolvedMonthlyRate,
} from "@/lib/billing-utils";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import type { UtilityRate } from "@/types/database";
import type { ActionResult } from "./units";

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
  ratePerKwh: number | null;
  billingMonth: string | null;
  effectiveLabel: string | null;
  createdAt: string | null;
  isFallback: boolean;
}

export interface MonthlyRateSchedule {
  currentMonth: string;
  hasCurrentMonthRate: boolean;
  /** Exact saved rate for currentMonth, or null if not yet set. */
  activeRate: number | null;
  matchedMonth: string | null;
  /** Prior/latest saved rate strictly for read-only reference hint. */
  referenceRate: number | null;
  referenceMonth: string | null;
  isFallback: boolean;
  rates: UtilityRate[];
}

function toFieldErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

export async function getMonthlyRateSchedule(
  ownerId?: string
): Promise<MonthlyRateSchedule> {
  const supabase = await createServerSupabase();
  const currentMonth = getManilaTodayDateString().slice(0, 7);

  let query = supabase
    .from("utility_rates")
    .select(
      "id, owner_id, billing_month, rate_per_kwh, effective_label, updated_by, created_at, updated_at"
    )
    .order("billing_month", { ascending: false });

  if (ownerId) {
    query = query.eq("owner_id", ownerId);
  }

  const { data, error } = await query;

  if (error || !data) {
    return {
      currentMonth,
      hasCurrentMonthRate: false,
      activeRate: null,
      matchedMonth: null,
      referenceRate: null,
      referenceMonth: null,
      isFallback: true,
      rates: [],
    };
  }

  const rates: UtilityRate[] = data.map((row) => ({
    ...row,
    rate_per_kwh: Number(row.rate_per_kwh),
  }));

  const resolved = resolveRateForBillingMonth(currentMonth, rates);

  return {
    currentMonth,
    hasCurrentMonthRate: !resolved.isFallback && resolved.rate !== null,
    activeRate: resolved.rate,
    matchedMonth: resolved.matchedMonth,
    referenceRate: resolved.referenceRate,
    referenceMonth: resolved.referenceMonth,
    isFallback: resolved.isFallback,
    rates,
  };
}

export async function getPowerRateForMonth(
  billingMonth: string,
  ownerId?: string
): Promise<ResolvedMonthlyRate> {
  const schedule = await getMonthlyRateSchedule(ownerId);
  return resolveRateForBillingMonth(billingMonth, schedule.rates);
}

export async function getLatestPowerRate(
  ownerId?: string
): Promise<LatestPowerRateInfo> {
  const schedule = await getMonthlyRateSchedule(ownerId);
  const latest = schedule.rates[0] ?? null;

  if (!latest) {
    return {
      ratePerKwh: null,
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
): Promise<
  ActionResult<{ id: string; billingMonth: string; ratePerKwh: number }>
> {
  let supabase;
  let user;
  try {
    const ctx = await requireOwner();
    supabase = ctx.supabase;
    user = ctx.user;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unauthorized.",
    };
  }

  const parsed = upsertMonthlyRateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid monthly power rate.",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }

  const { billingMonth, ratePerKwh, effectiveLabel, applyToAllUnits } =
    parsed.data;

  const { data, error } = await supabase
    .from("utility_rates")
    .upsert(
      {
        owner_id: user.id,
        billing_month: billingMonth,
        rate_per_kwh: ratePerKwh,
        effective_label: effectiveLabel,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "owner_id,billing_month" }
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
      error: "Failed to save monthly power rate.",
    };
  }

  if (applyToAllUnits) {
    const { error: clearOverridesError } = await supabase
      .from("units")
      .update({ default_kwh_rate: null })
      .eq("owner_id", user.id)
      .not("default_kwh_rate", "is", null);

    if (clearOverridesError) {
      console.error(
        "[rates] Monthly rate saved, but failed to clear per-unit overrides:",
        clearOverridesError.code,
        clearOverridesError.message
      );
    }
  }

  revalidatePath("/owner");
  revalidatePath("/owner/billing");
  revalidatePath("/owner/rentees");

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
