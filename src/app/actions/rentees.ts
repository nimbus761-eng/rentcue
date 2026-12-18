"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hashTenantPasscode } from "@/lib/auth/passcode";
import { requireOwner } from "@/lib/auth/require-owner";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionResult } from "./units";

const DUPLICATE_PASSCODE_ERROR =
  "This password is already assigned to another tenant. Generate or enter a unique password.";

const createRenteeAccountSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Tenant name must be at least 2 characters.")
    .max(120, "Tenant name must be 120 characters or fewer."),
  password: z
    .string()
    .trim()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer."),
  phone: z
    .string()
    .trim()
    .max(30, "Phone number must be 30 characters or fewer.")
    .optional()
    .nullable()
    .transform((val) => (!val ? null : val)),
  unitId: z
    .union([z.string().uuid("Invalid unit selection."), z.literal(""), z.null()])
    .optional()
    .transform((val) => (!val ? null : val)),
});

const resetRenteePasswordSchema = z.object({
  renteeId: z.string().uuid("Invalid rentee identifier."),
  newPassword: z
    .string()
    .trim()
    .min(8, "New password must be at least 8 characters.")
    .max(128, "New password must be 128 characters or fewer."),
});

const toggleRenteeStatusSchema = z.object({
  renteeId: z.string().uuid("Invalid rentee identifier."),
  isActive: z.boolean(),
  unassignUnit: z.boolean().optional().default(false),
});

export type CreateRenteeAccountInput = z.input<
  typeof createRenteeAccountSchema
>;

function revalidateRenteeViews() {
  revalidatePath("/owner");
  revalidatePath("/owner/rentees");
  revalidatePath("/owner/billing");
  revalidatePath("/portal");
}

export async function createRenteeAccountAction(
  input: CreateRenteeAccountInput
): Promise<ActionResult<{ id: string; fullName: string }>> {
  const { user } = await requireOwner();

  const parsed = createRenteeAccountSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid rentee account details.",
    };
  }

  const { fullName, password, phone, unitId } = parsed.data;
  const adminSupabase = createAdminClient();
  const passcodeHash = hashTenantPasscode(password);

  // Check passcode uniqueness before provisioning Auth user
  const { data: existingPasscode, error: passcodeCheckError } =
    await adminSupabase
      .from("profiles")
      .select("id")
      .eq("passcode_hash", passcodeHash)
      .maybeSingle();

  if (passcodeCheckError) {
    console.error(
      "[rentees] passcode uniqueness check failed:",
      passcodeCheckError.code,
      passcodeCheckError.message
    );
    return {
      ok: false,
      error:
        "Unable to verify password uniqueness. Ensure migration 002_password_only_tenants.sql has been applied.",
    };
  }

  if (existingPasscode) {
    return { ok: false, error: DUPLICATE_PASSCODE_ERROR };
  }

  if (unitId) {
    const { data: unit, error: unitCheckError } = await adminSupabase
      .from("units")
      .select("id")
      .eq("id", unitId)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (unitCheckError || !unit) {
      return { ok: false, error: "Selected unit could not be found." };
    }
  }

  const internalEmail = `tenant_${randomUUID()}@rentee.local`;

  const { data: createdAuth, error: createUserError } =
    await adminSupabase.auth.admin.createUser({
      email: internalEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

  if (createUserError || !createdAuth.user) {
    console.error(
      "[rentees] createUser failed:",
      createUserError?.status,
      createUserError?.message
    );
    return {
      ok: false,
      error:
        createUserError?.message ?? "Failed to create tenant access account.",
    };
  }

  const newUserId = createdAuth.user.id;

  const { error: profileInsertError } = await adminSupabase
    .from("profiles")
    .insert({
      id: newUserId,
      full_name: fullName,
      email: internalEmail,
      phone,
      role: "tenant",
      status: "active",
      owner_id: user.id,
      is_active: true,
      passcode_hash: passcodeHash,
    });

  if (profileInsertError) {
    console.error(
      "[rentees] profile insert failed, rolling back auth user:",
      profileInsertError.code,
      profileInsertError.message
    );
    const { error: rollbackError } =
      await adminSupabase.auth.admin.deleteUser(newUserId);
    if (rollbackError) {
      console.error(
        "[rentees] auth user rollback failed:",
        rollbackError.message
      );
    }
    return {
      ok: false,
      error:
        profileInsertError.code === "23505"
          ? DUPLICATE_PASSCODE_ERROR
          : "Failed to provision rentee profile. No account was created.",
    };
  }

  if (unitId) {
    const { error: unitAssignError } = await adminSupabase
      .from("units")
      .update({ rentee_id: newUserId })
      .eq("id", unitId)
      .eq("owner_id", user.id);

    if (unitAssignError) {
      console.error(
        "[rentees] unit assignment failed after account creation:",
        unitAssignError.code,
        unitAssignError.message
      );
      revalidateRenteeViews();
      return {
        ok: true,
        message:
          "Tenant access created, but automatic unit assignment failed. Assign the unit manually above.",
        data: { id: newUserId, fullName },
      };
    }
  }

  revalidateRenteeViews();
  return {
    ok: true,
    message: `Tenant access provisioned for ${fullName}.`,
    data: { id: newUserId, fullName },
  };
}

export async function resetRenteePasswordAction(
  renteeId: string,
  newPassword: string
): Promise<ActionResult> {
  const { user } = await requireOwner();

  const parsed = resetRenteePasswordSchema.safeParse({ renteeId, newPassword });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid password reset input.",
    };
  }

  const adminSupabase = createAdminClient();
  const nextPasscodeHash = hashTenantPasscode(parsed.data.newPassword);

  const { data: targetProfile, error: lookupError } = await adminSupabase
    .from("profiles")
    .select("id, role, owner_id, passcode_hash")
    .eq("id", parsed.data.renteeId)
    .maybeSingle();

  if (
    lookupError ||
    !targetProfile ||
    targetProfile.role !== "tenant" ||
    targetProfile.owner_id !== user.id
  ) {
    return { ok: false, error: "Tenant account could not be found." };
  }

  // Ensure the new passcode is not already used by another profile
  const { data: conflictingProfile, error: conflictCheckError } =
    await adminSupabase
      .from("profiles")
      .select("id")
      .eq("passcode_hash", nextPasscodeHash)
      .neq("id", parsed.data.renteeId)
      .maybeSingle();

  if (conflictCheckError) {
    console.error(
      "[rentees] resetRenteePasswordAction uniqueness check failed:",
      conflictCheckError.code,
      conflictCheckError.message
    );
    return { ok: false, error: "Unable to verify password uniqueness." };
  }

  if (conflictingProfile) {
    return { ok: false, error: DUPLICATE_PASSCODE_ERROR };
  }

  // Update passcode_hash first so DB unique constraint guards concurrent races
  const { error: hashUpdateError } = await adminSupabase
    .from("profiles")
    .update({ passcode_hash: nextPasscodeHash })
    .eq("id", parsed.data.renteeId);

  if (hashUpdateError) {
    if (hashUpdateError.code === "23505") {
      return { ok: false, error: DUPLICATE_PASSCODE_ERROR };
    }
    console.error(
      "[rentees] resetRenteePasswordAction hash update failed:",
      hashUpdateError.code,
      hashUpdateError.message
    );
    return { ok: false, error: "Failed to update tenant access password." };
  }

  const { error: authUpdateError } =
    await adminSupabase.auth.admin.updateUserById(parsed.data.renteeId, {
      password: parsed.data.newPassword,
    });

  if (authUpdateError) {
    console.error(
      "[rentees] resetRenteePasswordAction auth update failed, restoring hash:",
      authUpdateError.status,
      authUpdateError.message
    );
    await adminSupabase
      .from("profiles")
      .update({ passcode_hash: targetProfile.passcode_hash })
      .eq("id", parsed.data.renteeId);
    return { ok: false, error: "Failed to reset rentee password." };
  }

  revalidateRenteeViews();
  return { ok: true, message: "Password updated successfully." };
}

export async function toggleRenteeStatusAction(
  renteeId: string,
  isActive: boolean,
  unassignUnit = false
): Promise<ActionResult> {
  const { user } = await requireOwner();

  const parsed = toggleRenteeStatusSchema.safeParse({
    renteeId,
    isActive,
    unassignUnit,
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid status update input.",
    };
  }

  const adminSupabase = createAdminClient();

  const { data: targetProfile, error: lookupError } = await adminSupabase
    .from("profiles")
    .select("id, role, owner_id")
    .eq("id", parsed.data.renteeId)
    .maybeSingle();

  if (
    lookupError ||
    !targetProfile ||
    targetProfile.role !== "tenant" ||
    targetProfile.owner_id !== user.id
  ) {
    return { ok: false, error: "Tenant account could not be found." };
  }

  const { error: updateError } = await adminSupabase
    .from("profiles")
    .update({
      is_active: parsed.data.isActive,
      status: parsed.data.isActive ? "active" : "suspended",
    })
    .eq("id", parsed.data.renteeId);

  if (updateError) {
    console.error(
      "[rentees] toggleRenteeStatusAction failed:",
      updateError.code,
      updateError.message
    );
    return { ok: false, error: "Failed to update rentee access status." };
  }

  if (!parsed.data.isActive && parsed.data.unassignUnit) {
    const { error: unassignError } = await adminSupabase
      .from("units")
      .update({ rentee_id: null })
      .eq("rentee_id", parsed.data.renteeId)
      .eq("owner_id", user.id);

    if (unassignError) {
      console.error(
        "[rentees] unassign unit failed:",
        unassignError.code,
        unassignError.message
      );
      revalidateRenteeViews();
      return {
        ok: false,
        error:
          "Access disabled, but failed to unassign the rentee from their unit.",
      };
    }
  }

  revalidateRenteeViews();
  return {
    ok: true,
    message: parsed.data.isActive
      ? "Rentee access reactivated."
      : parsed.data.unassignUnit
        ? "Rentee access disabled and unit unassigned."
        : "Rentee access disabled.",
  };
}

const updateRenteeSchema = z.object({
  renteeId: z.string().uuid("Invalid rentee identifier."),
  fullName: z
    .string()
    .trim()
    .min(2, "Rentee name must be at least 2 characters.")
    .max(120, "Rentee name must be 120 characters or fewer."),
  phone: z
    .string()
    .trim()
    .max(30, "Phone number must be 30 characters or fewer.")
    .optional()
    .nullable()
    .transform((val) => (!val ? null : val)),
  unitId: z
    .union([
      z.string().uuid("Invalid unit selection."),
      z.literal(""),
      z.literal("unassigned"),
      z.null(),
    ])
    .optional()
    .transform((val) => (!val || val === "unassigned" ? null : val)),
  isActive: z.boolean(),
  newPassword: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((val) => (!val ? null : val))
    .refine(
      (val) => val === null || (val.length >= 8 && val.length <= 128),
      "New password must be between 8 and 128 characters."
    ),
});

const deleteRenteeSchema = z.object({
  renteeId: z.string().uuid("Invalid rentee identifier."),
});

export type UpdateRenteeInput = z.input<typeof updateRenteeSchema>;

export async function updateRenteeAction(
  input: UpdateRenteeInput
): Promise<ActionResult> {
  const { user } = await requireOwner();

  const parsed = updateRenteeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid rentee update details.",
    };
  }

  const { renteeId, fullName, phone, unitId, isActive, newPassword } =
    parsed.data;
  const adminSupabase = createAdminClient();

  const { data: targetProfile, error: lookupError } = await adminSupabase
    .from("profiles")
    .select("id, role, owner_id, passcode_hash")
    .eq("id", renteeId)
    .maybeSingle();

  if (
    lookupError ||
    !targetProfile ||
    targetProfile.role !== "tenant" ||
    targetProfile.owner_id !== user.id
  ) {
    return { ok: false, error: "Tenant account could not be found." };
  }

  if (unitId) {
    const { data: unitRow, error: unitCheckError } = await adminSupabase
      .from("units")
      .select("id")
      .eq("id", unitId)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (unitCheckError || !unitRow) {
      return { ok: false, error: "Selected unit could not be found." };
    }
  }

  let nextPasscodeHash: string | undefined;
  if (newPassword) {
    nextPasscodeHash = hashTenantPasscode(newPassword);

    const { data: conflict, error: conflictError } = await adminSupabase
      .from("profiles")
      .select("id")
      .eq("passcode_hash", nextPasscodeHash)
      .neq("id", renteeId)
      .maybeSingle();

    if (conflictError) {
      console.error(
        "[rentees] updateRenteeAction passcode check failed:",
        conflictError.code,
        conflictError.message
      );
      return { ok: false, error: "Unable to verify password uniqueness." };
    }

    if (conflict) {
      return { ok: false, error: DUPLICATE_PASSCODE_ERROR };
    }
  }

  const profileUpdate: {
    full_name: string;
    phone: string | null;
    is_active: boolean;
    status: "active" | "suspended";
    passcode_hash?: string;
  } = {
    full_name: fullName,
    phone,
    is_active: isActive,
    status: isActive ? "active" : "suspended",
  };

  if (nextPasscodeHash !== undefined) {
    profileUpdate.passcode_hash = nextPasscodeHash;
  }

  const { error: profileUpdateError } = await adminSupabase
    .from("profiles")
    .update(profileUpdate)
    .eq("id", renteeId);

  if (profileUpdateError) {
    if (profileUpdateError.code === "23505") {
      return { ok: false, error: DUPLICATE_PASSCODE_ERROR };
    }
    console.error(
      "[rentees] updateRenteeAction profile update failed:",
      profileUpdateError.code,
      profileUpdateError.message
    );
    return { ok: false, error: "Failed to update rentee profile." };
  }

  if (newPassword) {
    const { error: authUpdateError } =
      await adminSupabase.auth.admin.updateUserById(renteeId, {
        password: newPassword,
        user_metadata: { full_name: fullName },
      });

    if (authUpdateError) {
      console.error(
        "[rentees] updateRenteeAction auth password update failed, restoring hash:",
        authUpdateError.status,
        authUpdateError.message
      );
      await adminSupabase
        .from("profiles")
        .update({ passcode_hash: targetProfile.passcode_hash })
        .eq("id", renteeId);
      return {
        ok: false,
        error: "Profile saved, but updating the access password failed.",
      };
    }
  }

  // Sync unit assignment: clear any previously assigned units not matching unitId
  const { data: currentUnits } = await adminSupabase
    .from("units")
    .select("id")
    .eq("rentee_id", renteeId)
    .eq("owner_id", user.id);

  const previouslyAssignedIds = (currentUnits ?? []).map((u) => u.id);
  const toClear = previouslyAssignedIds.filter((id) => id !== unitId);

  if (toClear.length > 0) {
    const { error: clearErr } = await adminSupabase
      .from("units")
      .update({ rentee_id: null })
      .in("id", toClear);

    if (clearErr) {
      console.error(
        "[rentees] Failed to unassign previous unit:",
        clearErr.code,
        clearErr.message
      );
    }
  }

  if (unitId && !previouslyAssignedIds.includes(unitId)) {
    const { error: assignErr } = await adminSupabase
      .from("units")
      .update({ rentee_id: renteeId })
      .eq("id", unitId)
      .eq("owner_id", user.id);

    if (assignErr) {
      console.error(
        "[rentees] Failed to assign new unit:",
        assignErr.code,
        assignErr.message
      );
      revalidateRenteeViews();
      return {
        ok: false,
        error: "Rentee details saved, but unit assignment failed.",
      };
    }
  }

  revalidateRenteeViews();
  return { ok: true, message: `Updated ${fullName}.` };
}

export async function deleteRenteeAction(
  renteeId: string
): Promise<ActionResult> {
  const { user } = await requireOwner();

  const parsed = deleteRenteeSchema.safeParse({ renteeId });
  if (!parsed.success) {
    return { ok: false, error: "Invalid rentee identifier." };
  }

  const adminSupabase = createAdminClient();

  const { data: targetProfile, error: lookupError } = await adminSupabase
    .from("profiles")
    .select("id, role, owner_id, full_name")
    .eq("id", parsed.data.renteeId)
    .maybeSingle();

  if (
    lookupError ||
    !targetProfile ||
    targetProfile.role !== "tenant" ||
    targetProfile.owner_id !== user.id
  ) {
    return { ok: false, error: "Tenant account could not be found." };
  }

  const [invoicesCheck, paymentsCheck] = await Promise.all([
    adminSupabase
      .from("invoices")
      .select("id", { count: "exact", head: true })
      .eq("rentee_id", parsed.data.renteeId),
    adminSupabase
      .from("payments")
      .select("id", { count: "exact", head: true })
      .eq("rentee_id", parsed.data.renteeId),
  ]);

  const invoiceCount = invoicesCheck.count ?? 0;
  const paymentCount = paymentsCheck.count ?? 0;

  if (invoiceCount > 0 || paymentCount > 0) {
    return {
      ok: false,
      error:
        "This rentee has existing statements or payment records. Set status to Disabled instead of deleting so financial ledger history stays intact.",
    };
  }

  // Unassign any linked units first
  await adminSupabase
    .from("units")
    .update({ rentee_id: null })
    .eq("rentee_id", parsed.data.renteeId)
    .eq("owner_id", user.id);

  const { error: profileDeleteError } = await adminSupabase
    .from("profiles")
    .delete()
    .eq("id", parsed.data.renteeId);

  if (profileDeleteError) {
    console.error(
      "[rentees] deleteRenteeAction profile delete failed:",
      profileDeleteError.code,
      profileDeleteError.message
    );
    return { ok: false, error: "Failed to delete rentee profile." };
  }

  const { error: authDeleteError } =
    await adminSupabase.auth.admin.deleteUser(parsed.data.renteeId);

  if (authDeleteError) {
    console.error(
      "[rentees] deleteRenteeAction auth user delete failed:",
      authDeleteError.status,
      authDeleteError.message
    );
  }

  revalidateRenteeViews();
  return {
    ok: true,
    message: `Deleted ${targetProfile.full_name}.`,
  };
}
