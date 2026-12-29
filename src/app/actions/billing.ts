"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/require-owner";
import {
  computeKwhAmount,
  DEFAULT_PAYMENT_METHOD,
  getRemainingBalance,
  PAYMENT_METHODS,
  roundCurrency,
} from "@/lib/billing-utils";
import type { ActionResult } from "./units";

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

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalIsoDateSchema = z
  .union([
    z.string().regex(isoDateRegex, "Due date must be a valid YYYY-MM-DD date."),
    z.literal(""),
    z.null(),
  ])
  .optional()
  .transform((val) => (!val ? null : val));

const invoiceItemInputSchema = z
  .object({
    item_type: z.enum(["base_rent", "electricity", "recurring", "custom"]),
    description: z
      .string()
      .trim()
      .min(1, "Each line item must have a description.")
      .max(200, "Description must be 200 characters or fewer."),
    prev_reading: z.coerce.number().finite().min(0).nullable().optional(),
    curr_reading: z.coerce.number().finite().min(0).nullable().optional(),
    prev_reading_date: optionalIsoDateSchema,
    curr_reading_date: optionalIsoDateSchema,
    consumption: z.coerce.number().finite().min(0).nullable().optional(),
    consumption_mode: z
      .enum(["meter_readings", "direct_kwh"])
      .optional()
      .default("meter_readings"),
    unit_rate: z.coerce.number().finite().min(0).nullable().optional(),
    amount: z.coerce
      .number()
      .finite("Line item amount must be a valid number.")
      .min(-99_999_999.99)
      .max(99_999_999.99),
    due_date: optionalIsoDateSchema,
    is_pending_meter: z.boolean().optional().default(false),
    billing_mode: z
      .enum(["prepaid", "postpaid", "one_time"])
      .optional()
      .default("postpaid"),
    coverage_period: z
      .string()
      .trim()
      .max(120, "Coverage period must be 120 characters or fewer.")
      .nullable()
      .optional()
      .transform((val) => (!val ? null : val)),
  })
  .superRefine((item, ctx) => {
    if (item.item_type === "electricity") {
      if (item.is_pending_meter) {
        // Pending electricity meter items can omit readings/consumption and unit_rate
        return;
      }

      if (item.unit_rate === null || item.unit_rate === undefined || item.unit_rate <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Electricity items require a valid kWh rate greater than ₱0.00 (or mark as pending meter).",
        });
        return;
      }

      if (item.consumption_mode === "direct_kwh") {
        if (item.consumption === null || item.consumption === undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Direct kWh electricity items require kWh consumed.",
          });
          return;
        }
        if (item.consumption < 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "kWh consumed cannot be negative.",
          });
        }
        return;
      }

      if (
        item.prev_reading === null ||
        item.prev_reading === undefined ||
        item.curr_reading === null ||
        item.curr_reading === undefined
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Electricity items require previous reading, current reading, and kWh rate (or mark as pending meter).",
        });
        return;
      }

      if (item.curr_reading < item.prev_reading) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Current reading cannot be lower than previous reading (${item.prev_reading} kWh).`,
        });
      }
    } else if (item.item_type !== "custom" && item.amount < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Base rent and recurring charges cannot be negative.",
      });
    }
  });

const paymentMethodSchema = z.preprocess((val) => {
  if (val === undefined || val === null) return DEFAULT_PAYMENT_METHOD;
  if (typeof val !== "string") return val;
  const trimmed = val.trim();
  if (!trimmed) return DEFAULT_PAYMENT_METHOD;
  const matched = PAYMENT_METHODS.find(
    (m) => m.toLowerCase() === trimmed.toLowerCase()
  );
  return matched ?? trimmed;
}, z.enum(PAYMENT_METHODS).default(DEFAULT_PAYMENT_METHOD));

const historicalPaymentSchema = z
  .object({
    isAlreadyPaid: z.boolean().default(false),
    paidAt: optionalIsoDateSchema,
    paymentMethod: paymentMethodSchema.optional(),
    referenceNo: z
      .string()
      .trim()
      .max(120, "Reference number must be 120 characters or fewer.")
      .nullable()
      .optional()
      .transform((val) => (!val ? null : val)),
  })
  .optional();

const generateDynamicInvoiceSchema = z
  .object({
    unitId: z.string().uuid("Please select a valid rental unit."),
    renteeId: z.string().uuid("Please select a valid rentee."),
    billingPeriodStart: z
      .string()
      .regex(isoDateRegex, "Billing period start must be a valid date."),
    billingPeriodEnd: z
      .string()
      .regex(isoDateRegex, "Billing period end must be a valid date."),
    dueDate: z.string().regex(isoDateRegex, "Due date must be a valid date."),
    notes: z
      .string()
      .trim()
      .max(1000, "Notes must be 1,000 characters or fewer.")
      .nullable()
      .optional()
      .transform((val) => (!val ? null : val)),
    items: z
      .array(invoiceItemInputSchema)
      .min(1, "Include at least one billing line item."),
    isHistorical: z.boolean().optional().default(false),
    historicalPayment: historicalPaymentSchema,
  })
  .superRefine((data, ctx) => {
    if (data.billingPeriodEnd < data.billingPeriodStart) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["billingPeriodEnd"],
        message: "Billing period end cannot be earlier than the start date.",
      });
    }
  });

const completePendingMeterSchema = z
  .object({
    invoiceId: z.string().uuid("Invalid statement identifier."),
    itemId: z.string().uuid("Invalid line item identifier."),
    consumptionMode: z
      .enum(["meter_readings", "direct_kwh"])
      .optional()
      .default("meter_readings"),
    prevReading: z.coerce
      .number()
      .finite("Previous reading must be a valid number.")
      .min(0, "Previous reading cannot be negative.")
      .nullable()
      .optional(),
    currReading: z.coerce
      .number()
      .finite("Current reading must be a valid number.")
      .min(0, "Current reading cannot be negative.")
      .nullable()
      .optional(),
    prevReadingDate: optionalIsoDateSchema,
    currReadingDate: optionalIsoDateSchema,
    consumption: z.coerce
      .number()
      .finite("kWh consumed must be a valid number.")
      .min(0, "kWh consumed cannot be negative.")
      .nullable()
      .optional(),
    unitRate: z.coerce
      .number()
      .finite("Rate per kWh must be a valid number.")
      .positive("Rate per kWh must be greater than ₱0.00/kWh."),
    dueDate: optionalIsoDateSchema,
  })
  .superRefine((data, ctx) => {
    if (data.consumptionMode === "direct_kwh") {
      if (data.consumption === null || data.consumption === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["consumption"],
          message: "Please enter kWh consumed.",
        });
      }
      return;
    }

    if (
      data.prevReading === null ||
      data.prevReading === undefined ||
      data.currReading === null ||
      data.currReading === undefined
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["currReading"],
        message: "Previous and current meter readings are required.",
      });
      return;
    }

    if (data.currReading < data.prevReading) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["currReading"],
        message: `Current reading cannot be lower than previous reading (${data.prevReading} kWh).`,
      });
    }
  });

const paymentAllocationInputSchema = z.object({
  invoiceItemId: z.string().uuid("Invalid line item identifier."),
  amount: z.coerce
    .number()
    .finite("Allocation amount must be a valid number.")
    .positive("Allocation amount must be greater than ₱0.00."),
});

const recordPaymentSchema = z.object({
  invoiceId: z.string().uuid("Invalid invoice identifier."),
  amount: z.coerce
    .number()
    .finite("Payment amount must be a valid number.")
    .positive("Payment amount must be greater than ₱0.00.")
    .max(99_999_999.99, "Payment amount exceeds maximum allowed value."),
  paymentMethod: paymentMethodSchema,
  referenceNo: z
    .string()
    .trim()
    .max(120, "Reference number must be 120 characters or fewer.")
    .nullable()
    .optional()
    .transform((val) => (!val ? null : val)),
  paidAt: z
    .string()
    .trim()
    .min(1, "Payment date is required.")
    .refine(
      (val) => !Number.isNaN(Date.parse(val)),
      "Payment date must be a valid date."
    ),
  allocations: z.array(paymentAllocationInputSchema).optional(),
});

const voidInvoiceSchema = z.object({
  invoiceId: z.string().uuid("Invalid invoice identifier."),
});

export type DynamicLineItemInput = z.input<typeof invoiceItemInputSchema>;
export type GenerateDynamicInvoiceInput = z.input<
  typeof generateDynamicInvoiceSchema
>;
export type CompletePendingMeterInput = z.input<
  typeof completePendingMeterSchema
>;
export type RecordPaymentInput = z.input<typeof recordPaymentSchema>;

function revalidateBillingViews() {
  revalidatePath("/owner");
  revalidatePath("/owner/billing");
  revalidatePath("/owner/rentees");
  revalidatePath("/portal");
}

function buildInvoiceNumber(
  billingPeriodStart: string,
  suffixTag?: string
): string {
  const yyyymm = billingPeriodStart.slice(0, 7).replace("-", "");
  const suffix = randomBytes(2).toString("hex").toUpperCase();
  return suffixTag ? `INV-${yyyymm}-${suffix}${suffixTag}` : `INV-${yyyymm}-${suffix}`;
}

async function syncInvoiceItemSettlements(
  supabase: Awaited<ReturnType<typeof requireOwner>>["supabase"],
  invoiceId: string
): Promise<void> {
  const [itemsRes, paymentsRes] = await Promise.all([
    supabase
      .from("invoice_items")
      .select("id, amount, is_pending_meter, due_date")
      .eq("invoice_id", invoiceId),
    supabase
      .from("payments")
      .select("id, paid_at")
      .eq("invoice_id", invoiceId),
  ]);

  if (itemsRes.error || !itemsRes.data || itemsRes.data.length === 0) {
    return;
  }

  const paymentIds = (paymentsRes.data ?? []).map((p) => p.id);
  const paymentDateById = new Map<string, string>(
    (paymentsRes.data ?? []).map((p) => [p.id, p.paid_at])
  );

  const allocTotals = new Map<string, number>();
  const latestPaidAtByItem = new Map<string, string>();

  if (paymentIds.length > 0) {
    const { data: allocRows } = await supabase
      .from("payment_allocations")
      .select("payment_id, invoice_item_id, amount")
      .in("payment_id", paymentIds);

    for (const row of allocRows ?? []) {
      const prev = allocTotals.get(row.invoice_item_id) ?? 0;
      allocTotals.set(
        row.invoice_item_id,
        roundCurrency(prev + Number(row.amount))
      );
      const pDate = paymentDateById.get(row.payment_id);
      if (pDate) {
        const existingDate = latestPaidAtByItem.get(row.invoice_item_id);
        if (!existingDate || pDate > existingDate) {
          latestPaidAtByItem.set(row.invoice_item_id, pDate);
        }
      }
    }
  }

  const unpaidDueDates: string[] = [];

  for (const item of itemsRes.data) {
    const itemAmount = roundCurrency(Number(item.amount));
    const paidForItem = roundCurrency(allocTotals.get(item.id) ?? 0);
    const isPaid =
      !item.is_pending_meter && itemAmount > 0 && paidForItem >= itemAmount;
    const paidAt = isPaid
      ? (latestPaidAtByItem.get(item.id) ?? new Date().toISOString())
      : null;

    if (
      !isPaid &&
      !item.is_pending_meter &&
      roundCurrency(itemAmount - paidForItem) > 0 &&
      item.due_date
    ) {
      unpaidDueDates.push(item.due_date);
    }

    await supabase
      .from("invoice_items")
      .update({
        amount_paid: paidForItem,
        is_paid: isPaid,
        paid_at: paidAt,
      })
      .eq("id", item.id);
  }

  // Keep invoices.due_date aligned with the earliest due_date among remaining unpaid items
  if (unpaidDueDates.length > 0) {
    unpaidDueDates.sort();
    await supabase
      .from("invoices")
      .update({ due_date: unpaidDueDates[0] })
      .eq("id", invoiceId);
  }
}

function normalizePaidAtTimestamp(paidAt: string): string {
  if (isoDateRegex.test(paidAt)) {
    return `${paidAt}T12:00:00+08:00`;
  }
  return new Date(paidAt).toISOString();
}

async function advanceUnitMeterIfHigher(
  supabase: Awaited<ReturnType<typeof requireOwner>>["supabase"],
  unitId: string,
  candidateReading: number,
  candidateReadingDate?: string | null
): Promise<void> {
  const { data: unitRow, error: fetchError } = await supabase
    .from("units")
    .select("last_electric_reading")
    .eq("id", unitId)
    .maybeSingle();

  if (fetchError || !unitRow) {
    console.error(
      "[billing] Could not read unit meter baseline for forward-only check:",
      fetchError?.message
    );
    return;
  }

  const currentBaseline = roundCurrency(Number(unitRow.last_electric_reading));
  const nextReading = roundCurrency(candidateReading);

  // Forward-only guard: never overwrite a newer/higher meter baseline with an older historical reading
  if (nextReading > currentBaseline) {
    const { error: meterUpdateError } = await supabase
      .from("units")
      .update({
        last_electric_reading: nextReading,
        last_electric_reading_date: candidateReadingDate ?? null,
      })
      .eq("id", unitId);

    if (meterUpdateError) {
      console.error(
        "[billing] Failed to advance unit meter baseline:",
        meterUpdateError.code,
        meterUpdateError.message
      );
    }
  }
}

export async function generateDynamicInvoiceAction(
  input: GenerateDynamicInvoiceInput
): Promise<ActionResult<{ id: string; invoiceNumber: string }>> {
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

  const parsed = generateDynamicInvoiceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid statement details.",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;

  // Normalize and recompute line-item amounts server-side
  const normalizedItems = data.items.map((item) => {
    if (item.item_type === "electricity") {
      if (item.is_pending_meter) {
        const prev =
          item.prev_reading !== null && item.prev_reading !== undefined
            ? roundCurrency(item.prev_reading)
            : null;
        return {
          item_type: item.item_type,
          description: item.description || "Electricity (Pending Meter Reading)",
          prev_reading: prev,
          curr_reading: null,
          prev_reading_date: null,
          curr_reading_date: null,
          consumption: null,
          consumption_mode: item.consumption_mode,
          unit_rate: null,
          amount: 0,
          due_date: item.due_date,
          is_pending_meter: true,
          billing_mode: item.billing_mode,
          coverage_period: item.coverage_period,
        };
      }

      const rate = item.unit_rate ?? 0;

      if (item.consumption_mode === "direct_kwh") {
        const consumed = roundCurrency(item.consumption ?? 0);
        const computedAmount = computeKwhAmount(consumed, rate);
        return {
          item_type: item.item_type,
          description: item.description,
          prev_reading: null,
          curr_reading: null,
          prev_reading_date: null,
          curr_reading_date: null,
          consumption: consumed,
          consumption_mode: "direct_kwh" as const,
          unit_rate: rate,
          amount: computedAmount,
          due_date: item.due_date,
          is_pending_meter: false,
          billing_mode: item.billing_mode,
          coverage_period: item.coverage_period,
        };
      }

      const prev = roundCurrency(item.prev_reading ?? 0);
      const curr = roundCurrency(item.curr_reading ?? 0);
      const consumed = roundCurrency(curr - prev);
      const computedAmount = computeKwhAmount(consumed, rate);

      return {
        item_type: item.item_type,
        description: item.description,
        prev_reading: prev,
        curr_reading: curr,
        prev_reading_date: item.prev_reading_date,
        curr_reading_date: item.curr_reading_date,
        consumption: consumed,
        consumption_mode: "meter_readings" as const,
        unit_rate: rate,
        amount: computedAmount,
        due_date: item.due_date,
        is_pending_meter: false,
        billing_mode: item.billing_mode,
        coverage_period: item.coverage_period,
      };
    }

    return {
      item_type: item.item_type,
      description: item.description,
      prev_reading: null,
      curr_reading: null,
      prev_reading_date: null,
      curr_reading_date: null,
      consumption: null,
      consumption_mode: "meter_readings" as const,
      unit_rate: null,
      amount: roundCurrency(item.amount),
      due_date: item.due_date,
      is_pending_meter: false,
      billing_mode: item.billing_mode,
      coverage_period: item.coverage_period,
    };
  });

  const hasPendingItems = normalizedItems.some((item) => item.is_pending_meter);
  const totalAmount = roundCurrency(
    normalizedItems.reduce((sum, item) => sum + item.amount, 0)
  );

  if (totalAmount < 0) {
    return {
      ok: false,
      error: "Statement grand total cannot be negative.",
    };
  }

  const [unitCheck, renteeCheck] = await Promise.all([
    supabase
      .from("units")
      .select("id, unit_code")
      .eq("id", data.unitId)
      .eq("owner_id", user.id)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("id, role, owner_id")
      .eq("id", data.renteeId)
      .eq("owner_id", user.id)
      .maybeSingle(),
  ]);

  if (unitCheck.error || !unitCheck.data) {
    return { ok: false, error: "Selected rental unit could not be found." };
  }

  if (
    renteeCheck.error ||
    !renteeCheck.data ||
    renteeCheck.data.role !== "tenant"
  ) {
    return { ok: false, error: "Selected tenant account is invalid." };
  }

  // Duplicate invoice guard: prevent overlapping core charge types for the same unit + YYYY-MM
  const billingMonth = data.billingPeriodStart.slice(0, 7);
  const newCoreTypes = new Set(
    normalizedItems
      .map((i) => i.item_type)
      .filter((t) => t === "base_rent" || t === "electricity")
  );

  if (newCoreTypes.size > 0) {
    const { data: existingMonthInvoices } = await supabase
      .from("invoices")
      .select("id, invoice_number, status, invoice_items ( item_type )")
      .eq("owner_id", user.id)
      .eq("unit_id", data.unitId)
      .neq("status", "draft")
      .gte("billing_period_start", `${billingMonth}-01`)
      .lte("billing_period_start", `${billingMonth}-31`);

    for (const existingInv of existingMonthInvoices ?? []) {
      const existingTypes = new Set(
        (existingInv.invoice_items ?? []).map((it) => it.item_type)
      );
      for (const coreType of newCoreTypes) {
        if (existingTypes.has(coreType)) {
          const typeLabel =
            coreType === "base_rent" ? "base rent" : "electricity";
          return {
            ok: false,
            error: `A statement for ${unitCheck.data.unit_code} already includes ${typeLabel} for ${billingMonth} (${existingInv.invoice_number}). Edit or void the existing statement instead.`,
          };
        }
      }
    }
  }

  // Insert invoice with retry on rare invoice_number collision
  let createdInvoice: { id: string; invoice_number: string } | null = null;
  let lastInsertError: { code?: string; message: string } | null = null;

  for (let attempt = 0; attempt < 4; attempt++) {
    const candidateNumber = buildInvoiceNumber(data.billingPeriodStart);
    const { data: inserted, error: insertError } = await supabase
      .from("invoices")
      .insert({
        owner_id: user.id,
        invoice_number: candidateNumber,
        unit_id: data.unitId,
        rentee_id: data.renteeId,
        billing_period_start: data.billingPeriodStart,
        billing_period_end: data.billingPeriodEnd,
        due_date: data.dueDate,
        total_amount: totalAmount,
        amount_paid: 0,
        status: "unpaid",
        has_pending_items: hasPendingItems,
        notes: data.notes,
      })
      .select("id, invoice_number")
      .single();

    if (!insertError && inserted) {
      createdInvoice = inserted;
      break;
    }

    lastInsertError = insertError;
    if (insertError?.code !== "23505") {
      break;
    }
  }

  if (!createdInvoice) {
    console.error(
      "[billing] Failed to insert invoice:",
      lastInsertError?.code,
      lastInsertError?.message
    );
    return {
      ok: false,
      error:
        "Failed to publish statement. Ensure migration 003_split_due_dates_and_pending_meters.sql has been applied.",
    };
  }

  const itemsPayload = normalizedItems.map((item) => ({
    invoice_id: createdInvoice.id,
    item_type: item.item_type,
    description: item.description,
    prev_reading: item.prev_reading,
    curr_reading: item.curr_reading,
    prev_reading_date: item.prev_reading_date,
    curr_reading_date: item.curr_reading_date,
    consumption: item.consumption,
    consumption_mode: item.consumption_mode,
    unit_rate: item.unit_rate,
    amount: item.amount,
    due_date: item.due_date,
    is_pending_meter: item.is_pending_meter,
    billing_mode: item.billing_mode,
    coverage_period: item.coverage_period,
  }));

  const { data: insertedItems, error: itemsError } = await supabase
    .from("invoice_items")
    .insert(itemsPayload)
    .select("id, amount, is_pending_meter");

  if (itemsError || !insertedItems) {
    console.error(
      "[billing] Failed to insert invoice_items, rolling back invoice:",
      itemsError?.code,
      itemsError?.message
    );
    await supabase.from("invoices").delete().eq("id", createdInvoice.id);
    return {
      ok: false,
      error: "Failed to save statement line items. No statement was created.",
    };
  }

  // Forward-only meter update: never overwrite unit meter baseline on historical backfill records
  const completedMeterItems = normalizedItems.filter(
    (item) =>
      item.item_type === "electricity" &&
      item.consumption_mode === "meter_readings" &&
      !item.is_pending_meter &&
      item.curr_reading !== null
  );

  if (!data.isHistorical && completedMeterItems.length > 0) {
    const highestMeterItem = completedMeterItems.reduce((best, cur) =>
      (cur.curr_reading ?? 0) >= (best.curr_reading ?? 0) ? cur : best
    );
    await advanceUnitMeterIfHigher(
      supabase,
      data.unitId,
      highestMeterItem.curr_reading as number,
      highestMeterItem.curr_reading_date
    );
  }

  // One-step historical settlement when logging an already-paid past statement
  let settledAsPaid = false;
  if (data.historicalPayment?.isAlreadyPaid && totalAmount > 0) {
    const paidAtDate = data.historicalPayment.paidAt ?? data.dueDate;
    const paymentMethod = data.historicalPayment.paymentMethod?.trim() || "Cash";
    const referenceNo = data.historicalPayment.referenceNo ?? null;

    const paidAtIso = normalizePaidAtTimestamp(paidAtDate);
    const { data: histPayRow, error: histPayError } = await supabase
      .from("payments")
      .insert({
        owner_id: user.id,
        invoice_id: createdInvoice.id,
        rentee_id: data.renteeId,
        amount: totalAmount,
        payment_method: paymentMethod,
        reference_no: referenceNo,
        paid_at: paidAtIso,
      })
      .select("id")
      .single();

    if (histPayError || !histPayRow) {
      console.error(
        "[billing] Historical payment insert failed:",
        histPayError?.code,
        histPayError?.message
      );
    } else {
      // Allocate historical full payment to all positive non-pending items
      const histAllocs = insertedItems
        .filter((it) => !it.is_pending_meter && Number(it.amount) > 0)
        .map((it) => ({
          payment_id: histPayRow.id,
          invoice_item_id: it.id,
          amount: roundCurrency(Number(it.amount)),
        }));

      if (histAllocs.length > 0) {
        await supabase.from("payment_allocations").insert(histAllocs);
      }

      const { error: statusSyncError } = await supabase
        .from("invoices")
        .update({
          amount_paid: totalAmount,
          status: "paid",
        })
        .eq("id", createdInvoice.id);

      await syncInvoiceItemSettlements(supabase, createdInvoice.id);

      if (!statusSyncError) {
        settledAsPaid = true;
      }
    }
  }

  revalidateBillingViews();
  return {
    ok: true,
    message: settledAsPaid
      ? `Past record ${createdInvoice.invoice_number} saved and marked Paid.`
      : data.isHistorical
        ? `Past record ${createdInvoice.invoice_number} saved to history.`
        : hasPendingItems
          ? `Statement ${createdInvoice.invoice_number} published (awaiting meter reading).`
          : `Statement ${createdInvoice.invoice_number} published to portal.`,
    data: {
      id: createdInvoice.id,
      invoiceNumber: createdInvoice.invoice_number,
    },
  };
}

export async function generateSplitInvoicesByDueDateAction(
  input: GenerateDynamicInvoiceInput
): Promise<ActionResult<{ invoiceNumbers: string[] }>> {
  await requireOwner();

  const parsed = generateDynamicInvoiceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid statement details.",
    };
  }

  const data = parsed.data;
  const groupsByDate = new Map<string, GenerateDynamicInvoiceInput["items"]>();

  for (const item of data.items) {
    const effectiveDue = item.due_date ?? data.dueDate;
    const bucket = groupsByDate.get(effectiveDue) ?? [];
    bucket.push({ ...item, due_date: effectiveDue });
    groupsByDate.set(effectiveDue, bucket);
  }

  const sortedDates = [...groupsByDate.keys()].sort();
  if (sortedDates.length <= 1) {
    const single = await generateDynamicInvoiceAction(input);
    if (!single.ok) return single;
    return {
      ok: true,
      message: single.message,
      data: {
        invoiceNumbers: single.data?.invoiceNumber
          ? [single.data.invoiceNumber]
          : [],
      },
    };
  }

  const createdNumbers: string[] = [];

  for (const dueGroupDate of sortedDates) {
    const groupItems = groupsByDate.get(dueGroupDate)!;
    const res = await generateDynamicInvoiceAction({
      ...input,
      dueDate: dueGroupDate,
      items: groupItems,
      historicalPayment: data.historicalPayment?.isAlreadyPaid
        ? {
            ...data.historicalPayment,
            paidAt: data.historicalPayment.paidAt ?? dueGroupDate,
          }
        : undefined,
    });

    if (!res.ok) {
      return {
        ok: false,
        error: `Failed while creating split statement for due date ${dueGroupDate}: ${res.error}`,
      };
    }

    if (res.data?.invoiceNumber) {
      createdNumbers.push(res.data.invoiceNumber);
    }
  }

  revalidateBillingViews();
  return {
    ok: true,
    message: `Issued ${createdNumbers.length} separate statements by due date (${createdNumbers.join(", ")}).`,
    data: { invoiceNumbers: createdNumbers },
  };
}

export async function completePendingMeterAction(
  input: CompletePendingMeterInput
): Promise<ActionResult<{ totalAmount: number }>> {
  const { supabase } = await requireOwner();

  const parsed = completePendingMeterSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid meter reading input.",
    };
  }

  const {
    invoiceId,
    itemId,
    consumptionMode,
    prevReading,
    currReading,
    prevReadingDate,
    currReadingDate,
    consumption,
    unitRate,
    dueDate,
  } = parsed.data;

  const [invoiceRes, itemRes] = await Promise.all([
    supabase
      .from("invoices")
      .select("id, unit_id, invoice_number, amount_paid, status")
      .eq("id", invoiceId)
      .maybeSingle(),
    supabase
      .from("invoice_items")
      .select("id, invoice_id, item_type, is_pending_meter, due_date")
      .eq("id", itemId)
      .eq("invoice_id", invoiceId)
      .maybeSingle(),
  ]);

  if (invoiceRes.error || !invoiceRes.data) {
    return { ok: false, error: "Statement could not be found." };
  }

  if (itemRes.error || !itemRes.data) {
    return { ok: false, error: "Electricity line item could not be found." };
  }

  if (itemRes.data.item_type !== "electricity") {
    return {
      ok: false,
      error: "Selected line item is not an electricity meter charge.",
    };
  }

  const isDirectKwh = consumptionMode === "direct_kwh";
  const prev = isDirectKwh ? null : roundCurrency(prevReading ?? 0);
  const curr = isDirectKwh ? null : roundCurrency(currReading ?? 0);
  const consumed = isDirectKwh
    ? Number((consumption ?? 0).toFixed(2))
    : Number(((curr ?? 0) - (prev ?? 0)).toFixed(2));
  const amount = Number((consumed * unitRate).toFixed(2));
  const formattedConsumed = consumed.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const itemUpdatePayload: {
    prev_reading: number | null;
    curr_reading: number | null;
    prev_reading_date: string | null;
    curr_reading_date: string | null;
    consumption: number;
    consumption_mode: "meter_readings" | "direct_kwh";
    unit_rate: number;
    amount: number;
    is_pending_meter: boolean;
    description: string;
    due_date?: string | null;
  } = {
    prev_reading: prev,
    curr_reading: curr,
    prev_reading_date: isDirectKwh ? null : prevReadingDate,
    curr_reading_date: isDirectKwh ? null : currReadingDate,
    consumption: consumed,
    consumption_mode: isDirectKwh ? "direct_kwh" : "meter_readings",
    unit_rate: unitRate,
    amount,
    is_pending_meter: false,
    description: isDirectKwh
      ? `Electricity Usage (${formattedConsumed} kWh @ ₱${unitRate}/kWh)`
      : `Electricity (${formattedConsumed} kWh @ ₱${unitRate}/kWh)`,
  };

  if (dueDate !== null && dueDate !== undefined) {
    itemUpdatePayload.due_date = dueDate;
  }

  const { error: itemUpdateError } = await supabase
    .from("invoice_items")
    .update(itemUpdatePayload)
    .eq("id", itemId)
    .eq("invoice_id", invoiceId);

  if (itemUpdateError) {
    console.error(
      "[billing] completePendingMeterAction item update failed:",
      itemUpdateError.code,
      itemUpdateError.message
    );
    return { ok: false, error: "Failed to save electricity meter reading." };
  }

  // Recalculate invoice total, remaining pending flag, and status
  const { data: allItems, error: allItemsError } = await supabase
    .from("invoice_items")
    .select("amount, is_pending_meter")
    .eq("invoice_id", invoiceId);

  if (allItemsError || !allItems) {
    console.error(
      "[billing] Failed to fetch invoice items for recalculation:",
      allItemsError?.message
    );
    return {
      ok: false,
      error: "Meter saved, but failed to recalculate statement total.",
    };
  }

  const newTotal = roundCurrency(
    allItems.reduce((sum, item) => sum + Number(item.amount), 0)
  );
  const hasRemainingPending = allItems.some((item) => item.is_pending_meter);
  const amountPaid = roundCurrency(Number(invoiceRes.data.amount_paid));
  const newStatus =
    amountPaid >= newTotal
      ? "paid"
      : amountPaid > 0
        ? "partial"
        : "unpaid";

  const { error: invoiceUpdateError } = await supabase
    .from("invoices")
    .update({
      total_amount: newTotal,
      has_pending_items: hasRemainingPending,
      status: newStatus,
    })
    .eq("id", invoiceId);

  if (invoiceUpdateError) {
    console.error(
      "[billing] completePendingMeterAction invoice update failed:",
      invoiceUpdateError.code,
      invoiceUpdateError.message
    );
    return { ok: false, error: "Failed to update statement totals." };
  }

  // Sync per-item settlements and next unpaid due_date on the parent invoice
  await syncInvoiceItemSettlements(supabase, invoiceId);

  // Forward-only meter baseline update (only when raw meter dial readings were entered)
  if (!isDirectKwh && curr !== null) {
    await advanceUnitMeterIfHigher(
      supabase,
      invoiceRes.data.unit_id,
      curr,
      currReadingDate
    );
  }

  revalidateBillingViews();
  return {
    ok: true,
    message: `Meter reading saved for ${invoiceRes.data.invoice_number}. Statement total updated.`,
    data: { totalAmount: newTotal },
  };
}

export async function recordPaymentAction(
  input: RecordPaymentInput
): Promise<ActionResult> {
  const { supabase, user } = await requireOwner();

  const parsed = recordPaymentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid payment details.",
    };
  }

  const paymentAmount = roundCurrency(parsed.data.amount);
  if (paymentAmount <= 0) {
    return { ok: false, error: "Payment amount must be greater than ₱0.00." };
  }

  const { data: invoice, error: invoiceError } = await supabase
    .from("invoices")
    .select(
      `
      id,
      invoice_number,
      rentee_id,
      due_date,
      total_amount,
      amount_paid,
      status,
      invoice_items (
        id,
        description,
        amount,
        amount_paid,
        is_paid,
        is_pending_meter,
        due_date
      )
    `
    )
    .eq("id", parsed.data.invoiceId)
    .maybeSingle();

  if (invoiceError || !invoice) {
    return { ok: false, error: "Statement could not be found." };
  }

  if (invoice.status === "draft") {
    return {
      ok: false,
      error: "Cannot record payment against a draft statement.",
    };
  }

  const totalAmount = roundCurrency(Number(invoice.total_amount));
  const currentPaid = roundCurrency(Number(invoice.amount_paid));
  const remaining = getRemainingBalance(totalAmount, currentPaid);

  if (remaining <= 0 || invoice.status === "paid") {
    return { ok: false, error: "This statement is already fully paid." };
  }

  if (paymentAmount > remaining) {
    return {
      ok: false,
      error: `Payment amount exceeds remaining balance (₱${remaining.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}).`,
    };
  }

  const invoiceItems = invoice.invoice_items ?? [];
  const itemById = new Map(invoiceItems.map((it) => [it.id, it]));

  // Build validated item allocations (explicit or FIFO by earliest due date)
  const resolvedAllocations: { invoiceItemId: string; amount: number }[] = [];

  if (parsed.data.allocations && parsed.data.allocations.length > 0) {
    const allocSum = roundCurrency(
      parsed.data.allocations.reduce((sum, a) => sum + roundCurrency(a.amount), 0)
    );
    if (Math.abs(allocSum - paymentAmount) > 0.001) {
      return {
        ok: false,
        error: `Allocated item total (₱${allocSum.toFixed(2)}) must equal payment amount (₱${paymentAmount.toFixed(2)}).`,
      };
    }

    for (const alloc of parsed.data.allocations) {
      const targetItem = itemById.get(alloc.invoiceItemId);
      if (!targetItem) {
        return {
          ok: false,
          error: "One of the selected line items does not belong to this statement.",
        };
      }
      const itemRemaining = roundCurrency(
        Math.max(0, Number(targetItem.amount) - Number(targetItem.amount_paid ?? 0))
      );
      const allocAmt = roundCurrency(alloc.amount);
      if (allocAmt > itemRemaining) {
        return {
          ok: false,
          error: `Allocation for "${targetItem.description}" exceeds its remaining balance (₱${itemRemaining.toFixed(2)}).`,
        };
      }
      resolvedAllocations.push({
        invoiceItemId: targetItem.id,
        amount: allocAmt,
      });
    }
  } else {
    // Auto-distribute across unpaid items ordered by earliest due_date first
    let pool = paymentAmount;
    const sortedOpenItems = [...invoiceItems]
      .filter((it) => !it.is_pending_meter && Number(it.amount) > 0)
      .sort((a, b) =>
        (a.due_date ?? invoice.due_date).localeCompare(
          b.due_date ?? invoice.due_date
        )
      );

    for (const item of sortedOpenItems) {
      if (pool <= 0) break;
      const itemRemaining = roundCurrency(
        Math.max(0, Number(item.amount) - Number(item.amount_paid ?? 0))
      );
      if (itemRemaining <= 0) continue;
      const applied = roundCurrency(Math.min(pool, itemRemaining));
      if (applied > 0) {
        resolvedAllocations.push({ invoiceItemId: item.id, amount: applied });
        pool = roundCurrency(pool - applied);
      }
    }
  }

  const paidAtIso = normalizePaidAtTimestamp(parsed.data.paidAt);

  const { data: paymentRow, error: paymentInsertError } = await supabase
    .from("payments")
    .insert({
      owner_id: user.id,
      invoice_id: invoice.id,
      rentee_id: invoice.rentee_id,
      amount: paymentAmount,
      payment_method: parsed.data.paymentMethod,
      reference_no: parsed.data.referenceNo,
      paid_at: paidAtIso,
    })
    .select("id")
    .single();

  if (paymentInsertError || !paymentRow) {
    console.error(
      "[billing] recordPaymentAction insert failed:",
      paymentInsertError?.code,
      paymentInsertError?.message
    );
    return { ok: false, error: "Failed to record payment receipt." };
  }

  if (resolvedAllocations.length > 0) {
    const { error: allocInsertError } = await supabase
      .from("payment_allocations")
      .insert(
        resolvedAllocations.map((a) => ({
          payment_id: paymentRow.id,
          invoice_item_id: a.invoiceItemId,
          amount: a.amount,
        }))
      );

    if (allocInsertError) {
      console.error(
        "[billing] recordPaymentAction allocations insert failed:",
        allocInsertError.code,
        allocInsertError.message
      );
    }
  }

  const newAmountPaid = roundCurrency(currentPaid + paymentAmount);
  const newStatus = newAmountPaid >= totalAmount ? "paid" : "partial";

  const { error: invoiceUpdateError } = await supabase
    .from("invoices")
    .update({
      amount_paid: newAmountPaid,
      status: newStatus,
    })
    .eq("id", invoice.id);

  if (invoiceUpdateError) {
    console.error(
      "[billing] Failed to update invoice balance after payment, rolling back payment:",
      invoiceUpdateError.code,
      invoiceUpdateError.message
    );
    await supabase.from("payments").delete().eq("id", paymentRow.id);
    return { ok: false, error: "Failed to update statement payment balance." };
  }

  await syncInvoiceItemSettlements(supabase, invoice.id);

  revalidateBillingViews();
  return {
    ok: true,
    message:
      newStatus === "paid"
        ? `Payment recorded. ${invoice.invoice_number} is now Paid in full.`
        : `Partial payment recorded on ${invoice.invoice_number}.`,
  };
}

export async function voidUnpaidInvoiceAction(
  invoiceId: string
): Promise<ActionResult> {
  const { supabase } = await requireOwner();

  const parsed = voidInvoiceSchema.safeParse({ invoiceId });
  if (!parsed.success) {
    return { ok: false, error: "Invalid statement identifier." };
  }

  const { data: invoice, error: lookupError } = await supabase
    .from("invoices")
    .select(
      `
      id,
      unit_id,
      invoice_number,
      amount_paid,
      invoice_items (
        item_type,
        prev_reading,
        prev_reading_date,
        curr_reading,
        curr_reading_date,
        consumption_mode,
        is_pending_meter
      ),
      payments (
        id
      )
    `
    )
    .eq("id", parsed.data.invoiceId)
    .maybeSingle();

  if (lookupError || !invoice) {
    return { ok: false, error: "Statement could not be found." };
  }

  const hasPayments =
    Number(invoice.amount_paid) > 0 || (invoice.payments?.length ?? 0) > 0;
  if (hasPayments) {
    return {
      ok: false,
      error: "Cannot void a statement that already has recorded payments.",
    };
  }

  // If this unpaid invoice advanced the unit's meter baseline, restore prev_reading cleanly
  const electricItem = (invoice.invoice_items ?? []).find(
    (item) =>
      item.item_type === "electricity" &&
      !item.is_pending_meter &&
      item.prev_reading !== null &&
      item.curr_reading !== null
  );

  const { error: deleteError } = await supabase
    .from("invoices")
    .delete()
    .eq("id", invoice.id);

  if (deleteError) {
    console.error(
      "[billing] voidUnpaidInvoiceAction delete failed:",
      deleteError.code,
      deleteError.message
    );
    return { ok: false, error: "Failed to void statement." };
  }

  if (
    electricItem &&
    electricItem.prev_reading !== null &&
    electricItem.curr_reading !== null
  ) {
    const { data: unitRow } = await supabase
      .from("units")
      .select("last_electric_reading")
      .eq("id", invoice.unit_id)
      .maybeSingle();

    if (
      unitRow &&
      roundCurrency(Number(unitRow.last_electric_reading)) ===
        roundCurrency(Number(electricItem.curr_reading))
    ) {
      // Recalculate from remaining invoices for this unit, or restore voided prev_reading
      const { data: remainingInvoices } = await supabase
        .from("invoices")
        .select(
          "invoice_items ( item_type, curr_reading, curr_reading_date, consumption_mode, is_pending_meter )"
        )
        .eq("unit_id", invoice.unit_id);

      let highestRemainingReading: number | null = null;
      let highestRemainingDate: string | null = null;

      for (const remInv of remainingInvoices ?? []) {
        for (const remItem of remInv.invoice_items ?? []) {
          if (
            remItem.item_type === "electricity" &&
            remItem.consumption_mode === "meter_readings" &&
            !remItem.is_pending_meter &&
            remItem.curr_reading !== null
          ) {
            const val = roundCurrency(Number(remItem.curr_reading));
            if (highestRemainingReading === null || val > highestRemainingReading) {
              highestRemainingReading = val;
              highestRemainingDate = remItem.curr_reading_date ?? null;
            }
          }
        }
      }

      const restoredReading =
        highestRemainingReading ?? roundCurrency(Number(electricItem.prev_reading));
      const restoredDate =
        highestRemainingReading !== null
          ? highestRemainingDate
          : (electricItem.prev_reading_date ?? null);

      await supabase
        .from("units")
        .update({
          last_electric_reading: restoredReading,
          last_electric_reading_date: restoredDate,
        })
        .eq("id", invoice.unit_id);
    }
  }

  revalidateBillingViews();
  return {
    ok: true,
    message: `Statement ${invoice.invoice_number} voided.`,
  };
}

const updateInvoiceSchema = z
  .object({
    invoiceId: z.string().uuid("Invalid statement identifier."),
    billingPeriodStart: z
      .string()
      .regex(isoDateRegex, "Billing period start must be a valid date."),
    billingPeriodEnd: z
      .string()
      .regex(isoDateRegex, "Billing period end must be a valid date."),
    dueDate: z.string().regex(isoDateRegex, "Due date must be a valid date."),
    notes: z
      .string()
      .trim()
      .max(1000, "Notes must be 1,000 characters or fewer.")
      .nullable()
      .optional()
      .transform((val) => (!val ? null : val)),
    items: z
      .array(invoiceItemInputSchema)
      .min(1, "Statement must contain at least one line item."),
  })
  .superRefine((data, ctx) => {
    if (data.billingPeriodEnd < data.billingPeriodStart) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["billingPeriodEnd"],
        message: "Billing period end cannot be earlier than the start date.",
      });
    }
  });

const updatePaymentSchema = z.object({
  paymentId: z.string().uuid("Invalid payment identifier."),
  amount: z.coerce
    .number()
    .finite("Payment amount must be a valid number.")
    .positive("Payment amount must be greater than ₱0.00.")
    .max(99_999_999.99, "Payment amount exceeds maximum allowed value."),
  paymentMethod: paymentMethodSchema,
  referenceNo: z
    .string()
    .trim()
    .max(120, "Reference number must be 120 characters or fewer.")
    .nullable()
    .optional()
    .transform((val) => (!val ? null : val)),
  paidAt: z
    .string()
    .trim()
    .min(1, "Payment date is required.")
    .refine(
      (val) => !Number.isNaN(Date.parse(val)),
      "Payment date must be a valid date."
    ),
});

const deletePaymentSchema = z.object({
  paymentId: z.string().uuid("Invalid payment identifier."),
});

export type UpdateInvoiceInput = z.input<typeof updateInvoiceSchema>;
export type UpdatePaymentInput = z.input<typeof updatePaymentSchema>;

export async function updateInvoiceAction(
  input: UpdateInvoiceInput
): Promise<ActionResult<{ totalAmount: number }>> {
  const { supabase } = await requireOwner();

  const parsed = updateInvoiceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid statement update.",
    };
  }

  const data = parsed.data;

  const { data: existingInvoice, error: invError } = await supabase
    .from("invoices")
    .select(
      `
      id,
      unit_id,
      invoice_number,
      amount_paid,
      created_at,
      invoice_items (
        item_type,
        description,
        prev_reading,
        curr_reading,
        prev_reading_date,
        curr_reading_date,
        consumption,
        consumption_mode,
        unit_rate,
        amount,
        due_date,
        is_pending_meter,
        billing_mode,
        coverage_period
      )
    `
    )
    .eq("id", data.invoiceId)
    .maybeSingle();

  if (invError || !existingInvoice) {
    return { ok: false, error: "Statement could not be found." };
  }

  const normalizedItems = data.items.map((item) => {
    if (item.item_type === "electricity") {
      if (item.is_pending_meter) {
        const prev =
          item.prev_reading !== null && item.prev_reading !== undefined
            ? roundCurrency(item.prev_reading)
            : null;
        return {
          invoice_id: existingInvoice.id,
          item_type: item.item_type,
          description: item.description || "Electricity (Pending Meter Reading)",
          prev_reading: prev,
          curr_reading: null,
          prev_reading_date: null,
          curr_reading_date: null,
          consumption: null,
          consumption_mode: item.consumption_mode,
          unit_rate: null,
          amount: 0,
          due_date: item.due_date,
          is_pending_meter: true,
          billing_mode: item.billing_mode,
          coverage_period: item.coverage_period,
        };
      }

      const rate = item.unit_rate ?? 0;

      if (item.consumption_mode === "direct_kwh") {
        const consumed = Number((item.consumption ?? 0).toFixed(2));
        const computedAmount = Number((consumed * rate).toFixed(2));
        return {
          invoice_id: existingInvoice.id,
          item_type: item.item_type,
          description: item.description,
          prev_reading: null,
          curr_reading: null,
          prev_reading_date: null,
          curr_reading_date: null,
          consumption: consumed,
          consumption_mode: "direct_kwh" as const,
          unit_rate: rate,
          amount: computedAmount,
          due_date: item.due_date,
          is_pending_meter: false,
          billing_mode: item.billing_mode,
          coverage_period: item.coverage_period,
        };
      }

      const prev = roundCurrency(item.prev_reading ?? 0);
      const curr = roundCurrency(item.curr_reading ?? 0);
      const consumed = Number((curr - prev).toFixed(2));
      const computedAmount = Number((consumed * rate).toFixed(2));

      return {
        invoice_id: existingInvoice.id,
        item_type: item.item_type,
        description: item.description,
        prev_reading: prev,
        curr_reading: curr,
        prev_reading_date: item.prev_reading_date,
        curr_reading_date: item.curr_reading_date,
        consumption: consumed,
        consumption_mode: "meter_readings" as const,
        unit_rate: rate,
        amount: computedAmount,
        due_date: item.due_date,
        is_pending_meter: false,
        billing_mode: item.billing_mode,
        coverage_period: item.coverage_period,
      };
    }

    return {
      invoice_id: existingInvoice.id,
      item_type: item.item_type,
      description: item.description,
      prev_reading: null,
      curr_reading: null,
      prev_reading_date: null,
      curr_reading_date: null,
      consumption: null,
      consumption_mode: "meter_readings" as const,
      unit_rate: null,
      amount: roundCurrency(item.amount),
      due_date: item.due_date,
      is_pending_meter: false,
      billing_mode: item.billing_mode,
      coverage_period: item.coverage_period,
    };
  });

  const newTotal = roundCurrency(
    normalizedItems.reduce((sum, item) => sum + item.amount, 0)
  );
  if (newTotal < 0) {
    return { ok: false, error: "Statement total cannot be negative." };
  }

  const hasPendingItems = normalizedItems.some((item) => item.is_pending_meter);
  const amountPaid = roundCurrency(Number(existingInvoice.amount_paid));
  const newStatus =
    amountPaid >= newTotal
      ? "paid"
      : amountPaid > 0
        ? "partial"
        : "unpaid";

  // Replace invoice_items (with fallback restore if insert fails)
  const previousItemsBackup = (existingInvoice.invoice_items ?? []).map(
    (item) => ({
      invoice_id: existingInvoice.id,
      item_type: item.item_type,
      description: item.description,
      prev_reading: item.prev_reading,
      curr_reading: item.curr_reading,
      prev_reading_date: item.prev_reading_date,
      curr_reading_date: item.curr_reading_date,
      consumption: item.consumption,
      consumption_mode: item.consumption_mode,
      unit_rate: item.unit_rate,
      amount: item.amount,
      due_date: item.due_date,
      is_pending_meter: item.is_pending_meter,
      billing_mode: item.billing_mode,
      coverage_period: item.coverage_period,
    })
  );

  const { error: deleteItemsError } = await supabase
    .from("invoice_items")
    .delete()
    .eq("invoice_id", existingInvoice.id);

  if (deleteItemsError) {
    console.error(
      "[billing] updateInvoiceAction delete items failed:",
      deleteItemsError.code,
      deleteItemsError.message
    );
    return { ok: false, error: "Failed to update statement line items." };
  }

  const { error: insertItemsError } = await supabase
    .from("invoice_items")
    .insert(normalizedItems);

  if (insertItemsError) {
    console.error(
      "[billing] updateInvoiceAction insert items failed, restoring backup:",
      insertItemsError.code,
      insertItemsError.message
    );
    if (previousItemsBackup.length > 0) {
      await supabase.from("invoice_items").insert(previousItemsBackup);
    }
    return { ok: false, error: "Failed to save updated line items." };
  }

  // Use earliest item due date if items override the default due date
  const itemDueDates = normalizedItems
    .map((i) => i.due_date)
    .filter((d): d is string => Boolean(d))
    .sort();
  const effectiveDueDate = itemDueDates[0] ?? data.dueDate;

  const { error: updateInvError } = await supabase
    .from("invoices")
    .update({
      billing_period_start: data.billingPeriodStart,
      billing_period_end: data.billingPeriodEnd,
      due_date: effectiveDueDate,
      notes: data.notes,
      total_amount: newTotal,
      has_pending_items: hasPendingItems,
      status: newStatus,
    })
    .eq("id", existingInvoice.id);

  if (updateInvError) {
    console.error(
      "[billing] updateInvoiceAction invoice update failed:",
      updateInvError.code,
      updateInvError.message
    );
    return { ok: false, error: "Line items saved, but invoice update failed." };
  }

  // Sync per-item settlements and next unpaid due_date on the parent invoice
  await syncInvoiceItemSettlements(supabase, existingInvoice.id);

  // Forward-only meter baseline check on edit (meter_readings mode only)
  const completedMeterItems = normalizedItems.filter(
    (i) =>
      i.item_type === "electricity" &&
      i.consumption_mode === "meter_readings" &&
      !i.is_pending_meter &&
      i.curr_reading !== null
  );

  if (completedMeterItems.length > 0) {
    const highestMeterItem = completedMeterItems.reduce((best, cur) =>
      (cur.curr_reading ?? 0) >= (best.curr_reading ?? 0) ? cur : best
    );
    await advanceUnitMeterIfHigher(
      supabase,
      existingInvoice.unit_id,
      highestMeterItem.curr_reading as number,
      highestMeterItem.curr_reading_date
    );
  }

  revalidateBillingViews();
  return {
    ok: true,
    message: `Statement ${existingInvoice.invoice_number} updated.`,
    data: { totalAmount: newTotal },
  };
}

export async function updatePaymentAction(
  input: UpdatePaymentInput
): Promise<ActionResult> {
  const { supabase } = await requireOwner();

  const parsed = updatePaymentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid payment details.",
    };
  }

  const nextAmount = roundCurrency(parsed.data.amount);

  const { data: paymentRow, error: paymentLookupError } = await supabase
    .from("payments")
    .select("id, invoice_id")
    .eq("id", parsed.data.paymentId)
    .maybeSingle();

  if (paymentLookupError || !paymentRow) {
    return { ok: false, error: "Payment record could not be found." };
  }

  const [invoiceRes, allPaymentsRes] = await Promise.all([
    supabase
      .from("invoices")
      .select("id, invoice_number, total_amount")
      .eq("id", paymentRow.invoice_id)
      .maybeSingle(),
    supabase
      .from("payments")
      .select("id, amount")
      .eq("invoice_id", paymentRow.invoice_id),
  ]);

  if (invoiceRes.error || !invoiceRes.data) {
    return { ok: false, error: "Associated statement could not be found." };
  }

  const totalAmount = roundCurrency(Number(invoiceRes.data.total_amount));
  const otherPaymentsTotal = roundCurrency(
    (allPaymentsRes.data ?? [])
      .filter((p) => p.id !== paymentRow.id)
      .reduce((sum, p) => sum + Number(p.amount), 0)
  );
  const projectedTotalPaid = roundCurrency(otherPaymentsTotal + nextAmount);

  if (projectedTotalPaid > totalAmount) {
    const maxAllowed = Math.max(0, roundCurrency(totalAmount - otherPaymentsTotal));
    return {
      ok: false,
      error: `Updated payment exceeds statement total (max ₱${maxAllowed.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}).`,
    };
  }

  const { error: updatePayError } = await supabase
    .from("payments")
    .update({
      amount: nextAmount,
      payment_method: parsed.data.paymentMethod,
      reference_no: parsed.data.referenceNo,
      paid_at: normalizePaidAtTimestamp(parsed.data.paidAt),
    })
    .eq("id", paymentRow.id);

  if (updatePayError) {
    console.error(
      "[billing] updatePaymentAction failed:",
      updatePayError.code,
      updatePayError.message
    );
    return { ok: false, error: "Failed to update payment record." };
  }

  const newStatus =
    projectedTotalPaid >= totalAmount
      ? "paid"
      : projectedTotalPaid > 0
        ? "partial"
        : "unpaid";

  const { error: invUpdateError } = await supabase
    .from("invoices")
    .update({
      amount_paid: projectedTotalPaid,
      status: newStatus,
    })
    .eq("id", invoiceRes.data.id);

  if (invUpdateError) {
    console.error(
      "[billing] updatePaymentAction invoice sync failed:",
      invUpdateError.code,
      invUpdateError.message
    );
    return {
      ok: false,
      error: "Payment updated, but failed to recalculate invoice balance.",
    };
  }

  // Re-sync payment_allocations for this edited payment so item balances stay accurate
  const [existingAllocsRes, invItemsRes] = await Promise.all([
    supabase
      .from("payment_allocations")
      .select("id, invoice_item_id, amount")
      .eq("payment_id", paymentRow.id),
    supabase
      .from("invoice_items")
      .select("id, amount, is_pending_meter, due_date")
      .eq("invoice_id", invoiceRes.data.id),
  ]);

  const existingAllocs = existingAllocsRes.data ?? [];
  const existingAllocSum = roundCurrency(
    existingAllocs.reduce((sum, a) => sum + Number(a.amount), 0)
  );

  if (Math.abs(existingAllocSum - nextAmount) > 0.01 && invItemsRes.data) {
    await supabase
      .from("payment_allocations")
      .delete()
      .eq("payment_id", paymentRow.id);

    // Recompute other payments' allocations first so we know true remaining per item
    await syncInvoiceItemSettlements(supabase, invoiceRes.data.id);

    const { data: refreshedItems } = await supabase
      .from("invoice_items")
      .select("id, amount, amount_paid, is_pending_meter, due_date")
      .eq("invoice_id", invoiceRes.data.id);

    const preferredIds = new Set(existingAllocs.map((a) => a.invoice_item_id));
    const orderedItems = [...(refreshedItems ?? [])]
      .filter((it) => !it.is_pending_meter && Number(it.amount) > 0)
      .sort((a, b) => {
        const aPref = preferredIds.has(a.id) ? 0 : 1;
        const bPref = preferredIds.has(b.id) ? 0 : 1;
        if (aPref !== bPref) return aPref - bPref;
        return (a.due_date ?? "").localeCompare(b.due_date ?? "");
      });

    let pool = nextAmount;
    const nextAllocs: {
      payment_id: string;
      invoice_item_id: string;
      amount: number;
    }[] = [];

    for (const item of orderedItems) {
      if (pool <= 0) break;
      const itemRem = roundCurrency(
        Math.max(0, Number(item.amount) - Number(item.amount_paid ?? 0))
      );
      if (itemRem <= 0) continue;
      const applied = roundCurrency(Math.min(pool, itemRem));
      if (applied > 0) {
        nextAllocs.push({
          payment_id: paymentRow.id,
          invoice_item_id: item.id,
          amount: applied,
        });
        pool = roundCurrency(pool - applied);
      }
    }

    if (nextAllocs.length > 0) {
      await supabase.from("payment_allocations").insert(nextAllocs);
    }
  }

  await syncInvoiceItemSettlements(supabase, invoiceRes.data.id);

  revalidateBillingViews();
  return { ok: true, message: "Payment updated." };
}

export async function deletePaymentAction(
  paymentId: string
): Promise<ActionResult> {
  const { supabase } = await requireOwner();

  const parsed = deletePaymentSchema.safeParse({ paymentId });
  if (!parsed.success) {
    return { ok: false, error: "Invalid payment identifier." };
  }

  const { data: paymentRow, error: lookupError } = await supabase
    .from("payments")
    .select("id, invoice_id")
    .eq("id", parsed.data.paymentId)
    .maybeSingle();

  if (lookupError || !paymentRow) {
    return { ok: false, error: "Payment record could not be found." };
  }

  const { error: deleteError } = await supabase
    .from("payments")
    .delete()
    .eq("id", paymentRow.id);

  if (deleteError) {
    console.error(
      "[billing] deletePaymentAction failed:",
      deleteError.code,
      deleteError.message
    );
    return { ok: false, error: "Failed to delete payment record." };
  }

  const [invoiceRes, remainingPaymentsRes] = await Promise.all([
    supabase
      .from("invoices")
      .select("id, total_amount")
      .eq("id", paymentRow.invoice_id)
      .maybeSingle(),
    supabase
      .from("payments")
      .select("amount")
      .eq("invoice_id", paymentRow.invoice_id),
  ]);

  if (invoiceRes.data) {
    const totalAmount = roundCurrency(Number(invoiceRes.data.total_amount));
    const newAmountPaid = roundCurrency(
      (remainingPaymentsRes.data ?? []).reduce(
        (sum, p) => sum + Number(p.amount),
        0
      )
    );
    const newStatus =
      newAmountPaid >= totalAmount
        ? "paid"
        : newAmountPaid > 0
          ? "partial"
          : "unpaid";

    await supabase
      .from("invoices")
      .update({
        amount_paid: newAmountPaid,
        status: newStatus,
      })
      .eq("id", invoiceRes.data.id);

    await syncInvoiceItemSettlements(supabase, invoiceRes.data.id);
  }

  revalidateBillingViews();
  return { ok: true, message: "Payment deleted and balance recalculated." };
}
