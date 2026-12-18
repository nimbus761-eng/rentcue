"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hashTenantPasscode } from "@/lib/auth/passcode";
import { requireAdmin } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionResult } from "./units";
import type { AccountStatus } from "@/types/database";

const ownerStatusActionSchema = z.object({
  ownerId: z.string().uuid("Invalid owner identifier."),
  action: z.enum(["approve", "reject", "suspend", "reactivate"]),
});

const tenantStatusAdminSchema = z.object({
  tenantId: z.string().uuid("Invalid tenant identifier."),
  suspend: z.boolean(),
});

const resetTenantPasswordAdminSchema = z.object({
  tenantId: z.string().uuid("Invalid tenant identifier."),
  newPassword: z
    .string()
    .trim()
    .min(8, "New password must be at least 8 characters.")
    .max(128, "New password must be 128 characters or fewer."),
});

const updateSystemSettingsSchema = z.object({
  maintenanceMode: z.boolean(),
  registrationsOpen: z.boolean(),
  maintenanceMessage: z
    .string()
    .trim()
    .max(500, "Maintenance message must be 500 characters or fewer.")
    .optional()
    .nullable()
    .transform((val) => (!val ? null : val)),
});

export type OwnerStatusActionInput = z.input<typeof ownerStatusActionSchema>;
export type TenantStatusAdminInput = z.input<typeof tenantStatusAdminSchema>;
export type ResetTenantPasswordAdminInput = z.input<
  typeof resetTenantPasswordAdminSchema
>;
export type UpdateSystemSettingsInput = z.input<
  typeof updateSystemSettingsSchema
>;

async function writeAuditLog(params: {
  actorId: string;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const adminSupabase = createAdminClient();
  const { error } = await adminSupabase.from("audit_logs").insert({
    actor_id: params.actorId,
    action: params.action,
    target_type: params.targetType,
    target_id: params.targetId,
    metadata: params.metadata ?? {},
  });

  if (error) {
    console.error(
      "[super-admin] Failed to write audit log:",
      error.code,
      error.message
    );
  }
}

export async function updateOwnerStatusAction(
  input: OwnerStatusActionInput
): Promise<ActionResult> {
  const { user: adminUser } = await requireAdmin();

  const parsed = ownerStatusActionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid owner moderation input.",
    };
  }

  const { ownerId, action } = parsed.data;
  const adminSupabase = createAdminClient();

  const { data: targetOwner, error: lookupError } = await adminSupabase
    .from("profiles")
    .select("id, full_name, email, business_name, role, status")
    .eq("id", ownerId)
    .maybeSingle();

  if (lookupError || !targetOwner || targetOwner.role !== "owner") {
    return { ok: false, error: "Property owner account could not be found." };
  }

  let nextStatus: AccountStatus;
  let nextIsActive: boolean;
  const updatePayload: {
    status: AccountStatus;
    is_active: boolean;
    approved_at?: string;
    approved_by?: string;
  } = {
    status: "active",
    is_active: true,
  };

  switch (action) {
    case "approve":
      nextStatus = "active";
      nextIsActive = true;
      updatePayload.approved_at = new Date().toISOString();
      updatePayload.approved_by = adminUser.id;
      break;
    case "reject":
      nextStatus = "rejected";
      nextIsActive = false;
      break;
    case "suspend":
      nextStatus = "suspended";
      nextIsActive = false;
      break;
    case "reactivate":
      nextStatus = "active";
      nextIsActive = true;
      break;
  }

  updatePayload.status = nextStatus;
  updatePayload.is_active = nextIsActive;

  const { error: updateError } = await adminSupabase
    .from("profiles")
    .update(updatePayload)
    .eq("id", ownerId);

  if (updateError) {
    console.error(
      "[super-admin] updateOwnerStatusAction failed:",
      updateError.code,
      updateError.message
    );
    return { ok: false, error: "Failed to update owner account status." };
  }

  await writeAuditLog({
    actorId: adminUser.id,
    action: `owner_${action}`,
    targetType: "owner",
    targetId: ownerId,
    metadata: {
      owner_name: targetOwner.full_name,
      owner_email: targetOwner.email,
      business_name: targetOwner.business_name,
      previous_status: targetOwner.status,
      new_status: nextStatus,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/admin/owners");
  revalidatePath("/admin/audit");
  revalidatePath("/owner/pending");

  const labelMap: Record<typeof action, string> = {
    approve: `Approved ${targetOwner.full_name}.`,
    reject: `Rejected ${targetOwner.full_name}.`,
    suspend: `Suspended ${targetOwner.full_name}.`,
    reactivate: `Reactivated ${targetOwner.full_name}.`,
  };

  return { ok: true, message: labelMap[action] };
}

export async function toggleTenantStatusAdminAction(
  input: TenantStatusAdminInput
): Promise<ActionResult> {
  const { user: adminUser } = await requireAdmin();

  const parsed = tenantStatusAdminSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid tenant status input.",
    };
  }

  const { tenantId, suspend } = parsed.data;
  const adminSupabase = createAdminClient();

  const { data: targetTenant, error: lookupError } = await adminSupabase
    .from("profiles")
    .select("id, full_name, role, status, owner_id")
    .eq("id", tenantId)
    .maybeSingle();

  if (lookupError || !targetTenant || targetTenant.role !== "tenant") {
    return { ok: false, error: "Tenant account could not be found." };
  }

  const nextStatus: AccountStatus = suspend ? "suspended" : "active";
  const nextIsActive = !suspend;

  const { error: updateError } = await adminSupabase
    .from("profiles")
    .update({ status: nextStatus, is_active: nextIsActive })
    .eq("id", tenantId);

  if (updateError) {
    console.error(
      "[super-admin] toggleTenantStatusAdminAction failed:",
      updateError.code,
      updateError.message
    );
    return { ok: false, error: "Failed to update tenant status." };
  }

  await writeAuditLog({
    actorId: adminUser.id,
    action: suspend ? "tenant_suspended" : "tenant_reactivated",
    targetType: "tenant",
    targetId: tenantId,
    metadata: {
      tenant_name: targetTenant.full_name,
      owner_id: targetTenant.owner_id,
      previous_status: targetTenant.status,
      new_status: nextStatus,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/admin/tenants");
  revalidatePath("/admin/audit");
  revalidatePath("/portal");

  return {
    ok: true,
    message: suspend
      ? `Suspended ${targetTenant.full_name}.`
      : `Reactivated ${targetTenant.full_name}.`,
  };
}

export async function resetTenantPasswordAdminAction(
  input: ResetTenantPasswordAdminInput
): Promise<ActionResult> {
  const { user: adminUser } = await requireAdmin();

  const parsed = resetTenantPasswordAdminSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid password reset input.",
    };
  }

  const { tenantId, newPassword } = parsed.data;
  const adminSupabase = createAdminClient();
  const nextPasscodeHash = hashTenantPasscode(newPassword);

  const { data: targetTenant, error: lookupError } = await adminSupabase
    .from("profiles")
    .select("id, full_name, role, passcode_hash")
    .eq("id", tenantId)
    .maybeSingle();

  if (lookupError || !targetTenant || targetTenant.role !== "tenant") {
    return { ok: false, error: "Tenant account could not be found." };
  }

  const { data: conflict } = await adminSupabase
    .from("profiles")
    .select("id")
    .eq("passcode_hash", nextPasscodeHash)
    .neq("id", tenantId)
    .maybeSingle();

  if (conflict) {
    return {
      ok: false,
      error:
        "This access password is already assigned to another tenant. Please choose a unique password.",
    };
  }

  const { error: hashError } = await adminSupabase
    .from("profiles")
    .update({ passcode_hash: nextPasscodeHash })
    .eq("id", tenantId);

  if (hashError) {
    if (hashError.code === "23505") {
      return {
        ok: false,
        error: "This access password is already in use by another tenant.",
      };
    }
    console.error(
      "[super-admin] resetTenantPasswordAdminAction hash update failed:",
      hashError.code,
      hashError.message
    );
    return { ok: false, error: "Failed to update tenant access password." };
  }

  const { error: authError } = await adminSupabase.auth.admin.updateUserById(
    tenantId,
    { password: newPassword }
  );

  if (authError) {
    await adminSupabase
      .from("profiles")
      .update({ passcode_hash: targetTenant.passcode_hash })
      .eq("id", tenantId);
    console.error(
      "[super-admin] resetTenantPasswordAdminAction auth update failed:",
      authError.message
    );
    return { ok: false, error: "Failed to reset tenant password." };
  }

  await writeAuditLog({
    actorId: adminUser.id,
    action: "tenant_password_reset",
    targetType: "tenant",
    targetId: tenantId,
    metadata: {
      tenant_name: targetTenant.full_name,
    },
  });

  revalidatePath("/admin/tenants");
  revalidatePath("/admin/audit");

  return {
    ok: true,
    message: `Password reset for ${targetTenant.full_name}.`,
  };
}

export async function updateSystemSettingsAction(
  input: UpdateSystemSettingsInput
): Promise<ActionResult> {
  const { user: adminUser } = await requireAdmin();

  const parsed = updateSystemSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid system settings.",
    };
  }

  const adminSupabase = createAdminClient();

  const { error } = await adminSupabase.from("system_settings").upsert(
    {
      id: 1,
      maintenance_mode: parsed.data.maintenanceMode,
      registrations_open: parsed.data.registrationsOpen,
      maintenance_message: parsed.data.maintenanceMessage,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );

  if (error) {
    console.error(
      "[super-admin] updateSystemSettingsAction failed:",
      error.code,
      error.message
    );
    return { ok: false, error: "Failed to update platform settings." };
  }

  await writeAuditLog({
    actorId: adminUser.id,
    action: "system_settings_updated",
    targetType: "system_settings",
    targetId: "1",
    metadata: {
      maintenance_mode: parsed.data.maintenanceMode,
      registrations_open: parsed.data.registrationsOpen,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/audit");
  revalidatePath("/owner/register");

  return { ok: true, message: "Platform settings saved." };
}
