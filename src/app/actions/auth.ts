"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hashTenantPasscode } from "@/lib/auth/passcode";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerSupabase } from "@/lib/supabase/server";

export interface LoginActionState {
  error: string | null;
}

export type UpdatePasswordResult = { success: true } | { error: string };
export type UpdatePhoneResult =
  | { success: true; phone: string }
  | { error: string };

const tenantPasscodeSchema = z.object({
  passcode: z
    .string()
    .trim()
    .min(8, "Please enter your access password (at least 8 characters).")
    .max(128, "Invalid access password."),
});

const emailPasswordLoginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Please enter your password."),
});

const ownerRegisterSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(120, "Full name must be 120 characters or fewer."),
    businessName: z
      .string()
      .trim()
      .max(120, "Property / business name must be 120 characters or fewer.")
      .optional()
      .nullable()
      .transform((val) => (!val ? null : val)),
    email: z.string().trim().toLowerCase().email("Please enter a valid email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password must be 128 characters or fewer."),
    confirmPassword: z.string().min(1, "Please confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

const updateOwnPasswordSchema = z
  .object({
    newPassword: z
      .string()
      .trim()
      .min(8, "New password must be at least 8 characters.")
      .max(128, "New password must be 128 characters or fewer."),
    confirmPassword: z
      .string()
      .trim()
      .min(1, "Please confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

const GENERIC_AUTH_ERROR = "Invalid email or password.";
const INVALID_PASSCODE_ERROR = "Invalid access password.";
const DISABLED_ACCOUNT_ERROR =
  "Your account has been suspended or disabled. Please contact your administrator.";

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function tenantPasscodeLoginAction(
  formData: FormData
): Promise<LoginActionState> {
  const parsed = tenantPasscodeSchema.safeParse({
    passcode: formData.get("passcode"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? INVALID_PASSCODE_ERROR,
    };
  }

  const passcode = parsed.data.passcode;
  const passcodeHash = hashTenantPasscode(passcode);
  const adminSupabase = createAdminClient();

  const { data: profile, error: lookupError } = await adminSupabase
    .from("profiles")
    .select("id, email, role, status, is_active")
    .eq("passcode_hash", passcodeHash)
    .eq("role", "tenant")
    .maybeSingle();

  if (lookupError) {
    console.error(
      "[auth] tenantPasscodeLoginAction lookup failed:",
      lookupError.code,
      lookupError.message
    );
    await delay(400);
    return { error: INVALID_PASSCODE_ERROR };
  }

  if (!profile) {
    await delay(400);
    return { error: INVALID_PASSCODE_ERROR };
  }

  if (profile.status !== "active" || !profile.is_active) {
    await delay(400);
    return { error: DISABLED_ACCOUNT_ERROR };
  }

  const supabase = await createServerSupabase();
  const { data, error: signInError } = await supabase.auth.signInWithPassword({
    email: profile.email,
    password: passcode,
  });

  if (signInError || !data.user) {
    if (signInError?.code === "email_provider_disabled") {
      return {
        error:
          "Portal login is temporarily unavailable. Please contact your property owner.",
      };
    }
    await delay(400);
    return { error: INVALID_PASSCODE_ERROR };
  }

  redirect("/portal");
}

export async function ownerLoginAction(
  formData: FormData
): Promise<LoginActionState> {
  const parsed = emailPasswordLoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ??
        "Please enter a valid email and password.",
    };
  }

  const supabase = await createServerSupabase();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    if (error?.code === "email_provider_disabled") {
      return {
        error:
          "Email sign-in is disabled in Supabase. Enable the Email provider in Supabase Dashboard.",
      };
    }
    if (error?.code === "email_not_confirmed") {
      return {
        error:
          "This email address has not been confirmed yet. Please check your inbox or contact support.",
      };
    }
    return { error: GENERIC_AUTH_ERROR };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, status, is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError || !profile) {
    await supabase.auth.signOut();
    return {
      error: "Unable to verify your owner profile. Please contact support.",
    };
  }

  if (profile.role !== "owner") {
    await supabase.auth.signOut();
    return {
      error:
        "This sign-in is for property owner accounts only. Please use your designated login portal.",
    };
  }

  // Owner role: pending, rejected, or suspended owners go to /owner/pending
  if (profile.status !== "active" || !profile.is_active) {
    redirect("/owner/pending");
  }

  redirect("/owner");
}

export async function registerOwnerAction(
  formData: FormData
): Promise<LoginActionState> {
  const parsed = ownerRegisterSchema.safeParse({
    fullName: formData.get("fullName"),
    businessName: formData.get("businessName"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ??
        "Please check your registration details.",
    };
  }

  const adminSupabase = createAdminClient();

  // Check if platform registrations are currently open
  const { data: settings } = await adminSupabase
    .from("system_settings")
    .select("registrations_open")
    .eq("id", 1)
    .maybeSingle();

  if (settings && !settings.registrations_open) {
    return {
      error:
        "New owner registrations are temporarily paused by the platform administrator. Please try again later.",
    };
  }

  const { fullName, businessName, email, password } = parsed.data;

  // Check if an account with this email already exists in profiles
  const { data: existingProfile } = await adminSupabase
    .from("profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle();

  if (existingProfile) {
    return {
      error: "An account with this email address already exists. Please sign in instead.",
    };
  }

  const { data: createdAuth, error: createUserError } =
    await adminSupabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, business_name: businessName },
    });

  if (createUserError || !createdAuth.user) {
    console.error(
      "[auth] registerOwnerAction createUser failed:",
      createUserError?.status,
      createUserError?.message
    );
    const msg = createUserError?.message?.toLowerCase() ?? "";
    if (msg.includes("already") || msg.includes("registered")) {
      return {
        error: "An account with this email address already exists. Please sign in instead.",
      };
    }
    return {
      error:
        createUserError?.message ??
        "Unable to create your owner account right now. Please try again.",
    };
  }

  const newUserId = createdAuth.user.id;

  const { error: profileError } = await adminSupabase.from("profiles").upsert(
    {
      id: newUserId,
      full_name: fullName,
      business_name: businessName,
      email,
      role: "owner",
      status: "pending",
      is_active: true,
    },
    { onConflict: "id" }
  );

  if (profileError) {
    console.error(
      "[auth] registerOwnerAction profile insert failed, rolling back auth user:",
      profileError.code,
      profileError.message
    );
    await adminSupabase.auth.admin.deleteUser(newUserId);
    return {
      error: "Failed to provision your owner profile. Please try again.",
    };
  }

  const supabase = await createServerSupabase();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (signInError) {
    console.error(
      "[auth] registerOwnerAction auto sign-in failed:",
      signInError.code,
      signInError.message
    );
    redirect("/owner/login");
  }

  revalidatePath("/admin");
  revalidatePath("/admin/owners");
  redirect("/owner/pending");
}

export async function adminLoginAction(
  formData: FormData
): Promise<LoginActionState> {
  const parsed = emailPasswordLoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ??
        "Please enter a valid email and password.",
    };
  }

  const supabase = await createServerSupabase();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    if (error && error.code !== "invalid_credentials") {
      console.error(
        "[auth] adminLoginAction signInWithPassword failed:",
        error.status,
        error.code,
        error.message
      );
    }

    if (error?.code === "email_provider_disabled") {
      return {
        error:
          "Email sign-in is disabled in Supabase. Enable the Email provider in Supabase Dashboard.",
      };
    }

    if (error?.code === "email_not_confirmed") {
      return {
        error:
          "This email address has not been confirmed yet. Confirm the user in Supabase Dashboard.",
      };
    }

    return { error: GENERIC_AUTH_ERROR };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, status, is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError || !profile) {
    await supabase.auth.signOut();
    return {
      error: "Unable to verify administrator profile.",
    };
  }

  if (profile.role !== "admin") {
    await supabase.auth.signOut();
    return {
      error:
        "This sign-in is restricted to platform Super Administrators. Property owners should sign in at /owner/login.",
    };
  }

  if (profile.status !== "active" || !profile.is_active) {
    await supabase.auth.signOut();
    return { error: DISABLED_ACCOUNT_ERROR };
  }

  redirect("/admin");
}

const ALLOWED_LOGOUT_REDIRECTS = new Set([
  "/portal/login",
  "/owner/login",
  "/admin/login",
]);

export async function logoutAction(redirectTo?: string): Promise<void> {
  const supabase = await createServerSupabase();
  let redirectTarget =
    redirectTo && ALLOWED_LOGOUT_REDIRECTS.has(redirectTo)
      ? redirectTo
      : "/portal/login";

  if (!redirectTo || !ALLOWED_LOGOUT_REDIRECTS.has(redirectTo)) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (profile?.role === "admin") {
        redirectTarget = "/admin/login";
      } else if (profile?.role === "owner") {
        redirectTarget = "/owner/login";
      }
    }
  }

  await supabase.auth.signOut();
  redirect(redirectTarget);
}

export async function updateOwnPasswordAction(
  formData: FormData
): Promise<UpdatePasswordResult> {
  const parsed = updateOwnPasswordSchema.safeParse({
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ??
        "Please enter and confirm a valid new password.",
    };
  }

  const supabase = await createServerSupabase();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      error: "Your session has expired. Please sign in again.",
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, status, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.status !== "active" || !profile.is_active) {
    return {
      error: "Your account is currently disabled.",
    };
  }

  const newPassword = parsed.data.newPassword;

  if (profile.role === "tenant") {
    const adminSupabase = createAdminClient();
    const nextPasscodeHash = hashTenantPasscode(newPassword);

    const { data: existingProfile, error: conflictError } = await adminSupabase
      .from("profiles")
      .select("id")
      .eq("passcode_hash", nextPasscodeHash)
      .neq("id", user.id)
      .maybeSingle();

    if (conflictError) {
      console.error(
        "[auth] updateOwnPasswordAction uniqueness check failed:",
        conflictError.code,
        conflictError.message
      );
      return {
        error: "Unable to verify password availability. Please try again.",
      };
    }

    if (existingProfile) {
      return {
        error:
          "This password is already in use. Please choose a different unique password.",
      };
    }

    const { data: currentRow } = await adminSupabase
      .from("profiles")
      .select("passcode_hash")
      .eq("id", user.id)
      .maybeSingle();

    const { error: hashError } = await adminSupabase
      .from("profiles")
      .update({ passcode_hash: nextPasscodeHash })
      .eq("id", user.id);

    if (hashError) {
      if (hashError.code === "23505") {
        return {
          error:
            "This password is already in use. Please choose a different unique password.",
        };
      }
      console.error(
        "[auth] updateOwnPasswordAction hash update failed:",
        hashError.code,
        hashError.message
      );
      return {
        error: "Unable to update your access password right now.",
      };
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (updateError) {
      console.error(
        "[auth] updateOwnPasswordAction auth update failed, restoring hash:",
        updateError.status,
        updateError.code,
        updateError.message
      );
      await adminSupabase
        .from("profiles")
        .update({ passcode_hash: currentRow?.passcode_hash ?? null })
        .eq("id", user.id);
      return {
        error:
          updateError.message ||
          "Unable to update your password right now. Please try again.",
      };
    }

    return { success: true };
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (updateError) {
    console.error(
      "[auth] updateOwnPasswordAction failed:",
      updateError.status,
      updateError.code,
      updateError.message
    );
    return {
      error:
        updateError.message ||
        "Unable to update your password right now. Please try again.",
    };
  }

  return { success: true };
}

const updateOwnPhoneSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(7, "Phone number must be at least 7 characters.")
    .max(20, "Phone number must be 20 characters or fewer.")
    .regex(
      /^[0-9+\-()\s]+$/,
      "Phone number may only contain digits, spaces, +, -, and parentheses."
    )
    .refine(
      (val) => val.replace(/\D/g, "").length >= 7,
      "Please enter a valid phone number with at least 7 digits."
    ),
});

export async function updateOwnPhoneAction(
  formData: FormData
): Promise<UpdatePhoneResult> {
  const parsed = updateOwnPhoneSchema.safeParse({
    phone: formData.get("phone"),
  });

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ??
        "Please enter a valid phone number.",
    };
  }

  const supabase = await createServerSupabase();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      error: "Your session has expired. Please sign in again.",
    };
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update({ phone: parsed.data.phone })
    .eq("id", user.id);

  if (updateError) {
    console.error(
      "[auth] updateOwnPhoneAction failed:",
      updateError.code,
      updateError.message
    );
    return {
      error: "Unable to save your phone number right now.",
    };
  }

  revalidatePath("/portal");
  revalidatePath("/owner/rentees");
  return { success: true, phone: parsed.data.phone };
}
