"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/require-owner";

export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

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

const optionalUuidSchema = z
  .union([z.string().uuid("Invalid rentee selection."), z.literal(""), z.null()])
  .optional()
  .transform((val) => (!val ? null : val));

const optionalKwhRateSchema = z
  .union([
    z.coerce
      .number()
      .finite("Default kWh rate must be a valid number.")
      .positive("Custom kWh rate must be greater than ₱0.")
      .max(999_999.9999, "Default kWh rate exceeds maximum allowed value."),
    z.literal(""),
    z.null(),
  ])
  .optional()
  .transform((val) => (val === "" || val === undefined || val === null ? null : val));

const unitBillingModeSchema = z
  .enum(["prepaid", "postpaid"])
  .optional()
  .default("prepaid");

const recurringBillingModeSchema = z
  .enum(["prepaid", "postpaid"])
  .optional()
  .default("postpaid");

const nonNegativeDepositSchema = z.coerce
  .number()
  .finite("Amount must be a valid number.")
  .min(0, "Amount cannot be negative.")
  .max(99_999_999.99, "Amount exceeds maximum allowed value.")
  .optional()
  .default(0);

const createUnitSchema = z.object({
  unit_code: z
    .string()
    .trim()
    .min(1, "Unit code is required.")
    .max(50, "Unit code must be 50 characters or fewer."),
  base_monthly_rent: z.coerce
    .number()
    .finite("Base monthly rent must be a valid number.")
    .min(0, "Base monthly rent cannot be negative.")
    .max(99_999_999.99, "Base monthly rent exceeds maximum allowed value."),
  default_kwh_rate: optionalKwhRateSchema,
  last_electric_reading: z.coerce
    .number()
    .finite("Electric meter reading must be a valid number.")
    .min(0, "Electric meter reading cannot be negative.")
    .max(9_999_999_999.99, "Electric meter reading exceeds maximum allowed value."),
  rent_billing_mode: unitBillingModeSchema,
  prepaid_rent_held: nonNegativeDepositSchema,
  security_deposit_held: nonNegativeDepositSchema,
  rentee_id: optionalUuidSchema,
});

const updateUnitSchema = z.object({
  unit_id: z.string().uuid("Invalid unit identifier."),
  unit_code: z
    .string()
    .trim()
    .min(1, "Unit code is required.")
    .max(50, "Unit code must be 50 characters or fewer.")
    .optional(),
  base_monthly_rent: z.coerce
    .number()
    .finite("Base monthly rent must be a valid number.")
    .min(0, "Base monthly rent cannot be negative.")
    .max(99_999_999.99, "Base monthly rent exceeds maximum allowed value."),
  default_kwh_rate: optionalKwhRateSchema,
  last_electric_reading: z.coerce
    .number()
    .finite("Electric meter reading must be a valid number.")
    .min(0, "Electric meter reading cannot be negative.")
    .max(9_999_999_999.99, "Electric meter reading exceeds maximum allowed value."),
  rentee_id: optionalUuidSchema,
});

const addRecurringChargeSchema = z.object({
  unit_id: z.string().uuid("Invalid unit identifier."),
  label: z
    .string()
    .trim()
    .min(1, "Charge label is required.")
    .max(100, "Charge label must be 100 characters or fewer."),
  amount: z.coerce
    .number()
    .finite("Amount must be a valid number.")
    .min(0, "Amount cannot be negative.")
    .max(99_999_999.99, "Amount exceeds maximum allowed value."),
  billing_mode: recurringBillingModeSchema,
});

const toggleRecurringChargeSchema = z.object({
  charge_id: z.string().uuid("Invalid recurring charge identifier."),
  is_active: z.boolean(),
});

const deleteRecurringChargeSchema = z.object({
  charge_id: z.string().uuid("Invalid recurring charge identifier."),
});

export type CreateUnitInput = z.input<typeof createUnitSchema>;
export type UpdateUnitInput = z.input<typeof updateUnitSchema>;
export type AddRecurringChargeInput = z.input<typeof addRecurringChargeSchema>;
export type ToggleRecurringChargeInput = z.input<
  typeof toggleRecurringChargeSchema
>;
export type DeleteRecurringChargeInput = z.input<
  typeof deleteRecurringChargeSchema
>;

function revalidateUnitViews() {
  revalidatePath("/owner");
  revalidatePath("/owner/rentees");
  revalidatePath("/owner/billing");
  revalidatePath("/portal");
}

export async function createUnitAction(
  input: CreateUnitInput
): Promise<ActionResult<{ id: string }>> {
  const { supabase, user } = await requireOwner();

  const parsed = createUnitSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid unit details.",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }

  const payload = parsed.data;

  if (payload.rentee_id) {
    const { data: rentee } = await supabase
      .from("profiles")
      .select("id, role, owner_id")
      .eq("id", payload.rentee_id)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (!rentee || rentee.role !== "tenant") {
      return { ok: false, error: "Selected tenant account is invalid." };
    }
  }

  const { data, error } = await supabase
    .from("units")
    .insert({
      owner_id: user.id,
      unit_code: payload.unit_code,
      base_monthly_rent: payload.base_monthly_rent,
      default_kwh_rate: payload.default_kwh_rate,
      last_electric_reading: payload.last_electric_reading,
      rent_billing_mode: payload.rent_billing_mode,
      prepaid_rent_held: payload.prepaid_rent_held,
      security_deposit_held: payload.security_deposit_held,
      rentee_id: payload.rentee_id,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: `A unit with code "${payload.unit_code}" already exists.`,
      };
    }
    console.error("[units] createUnitAction failed:", error.code, error.message);
    return { ok: false, error: "Failed to create rental unit." };
  }

  revalidateUnitViews();
  return {
    ok: true,
    message: `Unit "${payload.unit_code}" created.`,
    data: { id: data.id },
  };
}

export async function updateUnitAction(
  input: UpdateUnitInput
): Promise<ActionResult> {
  const { supabase, user } = await requireOwner();

  const parsed = updateUnitSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid unit update details.",
    };
  }

  const payload = parsed.data;

  if (payload.rentee_id) {
    const { data: rentee } = await supabase
      .from("profiles")
      .select("id, role, owner_id")
      .eq("id", payload.rentee_id)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (!rentee || rentee.role !== "tenant") {
      return { ok: false, error: "Selected tenant account is invalid." };
    }
  }

  const updateFields: {
    unit_code?: string;
    base_monthly_rent: number;
    default_kwh_rate: number | null;
    last_electric_reading: number;
    rentee_id: string | null;
  } = {
    base_monthly_rent: payload.base_monthly_rent,
    default_kwh_rate: payload.default_kwh_rate,
    last_electric_reading: payload.last_electric_reading,
    rentee_id: payload.rentee_id,
  };

  if (payload.unit_code !== undefined) {
    updateFields.unit_code = payload.unit_code;
  }

  const { error } = await supabase
    .from("units")
    .update(updateFields)
    .eq("id", payload.unit_id)
    .eq("owner_id", user.id);

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: `Unit code "${payload.unit_code}" is already in use.`,
      };
    }
    console.error("[units] updateUnitAction failed:", error.code, error.message);
    return { ok: false, error: "Failed to update rental unit." };
  }

  revalidateUnitViews();
  return { ok: true, message: "Unit updated." };
}

export async function addRecurringChargeAction(
  input: AddRecurringChargeInput
): Promise<ActionResult<{ id: string }>> {
  const { supabase } = await requireOwner();

  const parsed = addRecurringChargeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid recurring charge.",
    };
  }

  const { data, error } = await supabase
    .from("unit_recurring_charges")
    .insert({
      unit_id: parsed.data.unit_id,
      label: parsed.data.label,
      amount: parsed.data.amount,
      billing_mode: parsed.data.billing_mode,
      is_active: true,
    })
    .select("id")
    .single();

  if (error) {
    console.error(
      "[units] addRecurringChargeAction failed:",
      error.code,
      error.message
    );
    return { ok: false, error: "Failed to add recurring charge." };
  }

  revalidateUnitViews();
  return {
    ok: true,
    message: `Added "${parsed.data.label}".`,
    data: { id: data.id },
  };
}

export async function toggleRecurringChargeAction(
  input: ToggleRecurringChargeInput
): Promise<ActionResult> {
  const { supabase } = await requireOwner();

  const parsed = toggleRecurringChargeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid toggle request.",
    };
  }

  const { error } = await supabase
    .from("unit_recurring_charges")
    .update({ is_active: parsed.data.is_active })
    .eq("id", parsed.data.charge_id);

  if (error) {
    console.error(
      "[units] toggleRecurringChargeAction failed:",
      error.code,
      error.message
    );
    return { ok: false, error: "Failed to update recurring charge status." };
  }

  revalidateUnitViews();
  return { ok: true };
}

export async function deleteRecurringChargeAction(
  input: DeleteRecurringChargeInput
): Promise<ActionResult> {
  const { supabase } = await requireOwner();

  const parsed = deleteRecurringChargeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid delete request.",
    };
  }

  const { error } = await supabase
    .from("unit_recurring_charges")
    .delete()
    .eq("id", parsed.data.charge_id);

  if (error) {
    console.error(
      "[units] deleteRecurringChargeAction failed:",
      error.code,
      error.message
    );
    return { ok: false, error: "Failed to remove recurring charge." };
  }

  revalidateUnitViews();
  return { ok: true };
}

const optionalDueDaySchema = z
  .union([
    z.coerce
      .number()
      .int("Due day must be a whole number.")
      .min(1, "Due day must be between 1 and 31.")
      .max(31, "Due day must be between 1 and 31."),
    z.literal(""),
    z.null(),
  ])
  .optional()
  .transform((val) =>
    val === "" || val === undefined || val === null ? null : val
  );

const updateUnitFullSchema = z.object({
  unit_id: z.string().uuid("Invalid unit identifier."),
  unit_code: z
    .string()
    .trim()
    .min(1, "Unit code is required.")
    .max(50, "Unit code must be 50 characters or fewer."),
  base_monthly_rent: z.coerce
    .number()
    .finite("Base monthly rent must be a valid number.")
    .min(0, "Base monthly rent cannot be negative.")
    .max(99_999_999.99, "Base monthly rent exceeds maximum allowed value."),
  rent_due_day: optionalDueDaySchema,
  rent_billing_mode: unitBillingModeSchema,
  prepaid_rent_held: nonNegativeDepositSchema,
  security_deposit_held: nonNegativeDepositSchema,
  default_kwh_rate: optionalKwhRateSchema,
  last_electric_reading: z.coerce
    .number()
    .finite("Electric meter reading must be a valid number.")
    .min(0, "Electric meter reading cannot be negative.")
    .max(
      9_999_999_999.99,
      "Electric meter reading exceeds maximum allowed value."
    ),
  rentee_id: optionalUuidSchema,
});

const updateRecurringChargeSchema = z.object({
  charge_id: z.string().uuid("Invalid recurring charge identifier."),
  label: z
    .string()
    .trim()
    .min(1, "Charge label is required.")
    .max(100, "Charge label must be 100 characters or fewer."),
  amount: z.coerce
    .number()
    .finite("Amount must be a valid number.")
    .min(0, "Amount cannot be negative.")
    .max(99_999_999.99, "Amount exceeds maximum allowed value."),
  due_day: optionalDueDaySchema,
  billing_mode: recurringBillingModeSchema,
  is_active: z.boolean(),
});

export type UpdateUnitFullInput = z.input<typeof updateUnitFullSchema>;
export type UpdateRecurringChargeInput = z.input<
  typeof updateRecurringChargeSchema
>;

export async function updateUnitFullAction(
  input: UpdateUnitFullInput
): Promise<ActionResult> {
  const { supabase, user } = await requireOwner();

  const parsed = updateUnitFullSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid unit details.",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }

  const payload = parsed.data;

  if (payload.rentee_id) {
    const { data: rentee } = await supabase
      .from("profiles")
      .select("id, role, owner_id")
      .eq("id", payload.rentee_id)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (!rentee || rentee.role !== "tenant") {
      return { ok: false, error: "Selected tenant account is invalid." };
    }
  }

  const { error } = await supabase
    .from("units")
    .update({
      unit_code: payload.unit_code,
      base_monthly_rent: payload.base_monthly_rent,
      rent_due_day: payload.rent_due_day,
      rent_billing_mode: payload.rent_billing_mode,
      prepaid_rent_held: payload.prepaid_rent_held,
      security_deposit_held: payload.security_deposit_held,
      default_kwh_rate: payload.default_kwh_rate,
      last_electric_reading: payload.last_electric_reading,
      rentee_id: payload.rentee_id,
    })
    .eq("id", payload.unit_id)
    .eq("owner_id", user.id);

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: `Unit code "${payload.unit_code}" is already in use.`,
      };
    }
    console.error(
      "[units] updateUnitFullAction failed:",
      error.code,
      error.message
    );
    return { ok: false, error: "Failed to update unit settings." };
  }

  revalidateUnitViews();
  return { ok: true, message: `Updated ${payload.unit_code}.` };
}

export async function updateRecurringChargeAction(
  input: UpdateRecurringChargeInput
): Promise<ActionResult> {
  const { supabase } = await requireOwner();

  const parsed = updateRecurringChargeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Invalid recurring charge details.",
    };
  }

  const { error } = await supabase
    .from("unit_recurring_charges")
    .update({
      label: parsed.data.label,
      amount: parsed.data.amount,
      due_day: parsed.data.due_day,
      billing_mode: parsed.data.billing_mode,
      is_active: parsed.data.is_active,
    })
    .eq("id", parsed.data.charge_id);

  if (error) {
    console.error(
      "[units] updateRecurringChargeAction failed:",
      error.code,
      error.message
    );
    return { ok: false, error: "Failed to update recurring charge." };
  }

  revalidateUnitViews();
  return { ok: true, message: "Recurring charge updated." };
}
