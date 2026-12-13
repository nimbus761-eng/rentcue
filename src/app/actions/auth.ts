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

const adminLoginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Please enter your password."),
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
  "Your account has been disabled. Please contact your property administrator.";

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
    .select("id, email, role, is_active")
    .eq("passcode_hash", passcodeHash)
    .eq("role", "rentee")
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

  if (!profile || !profile.is_active) {
    await delay(400);
    return { error: INVALID_PASSCODE_ERROR };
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
          "Portal login is temporarily unavailable. Please contact your property administrator.",
      };
    }
    await delay(400);
    return { error: INVALID_PASSCODE_ERROR };
  }

  redirect("/portal");
}

export async function adminLoginAction(
  formData: FormData
): Promise<LoginActionState> {
  const parsed = adminLoginSchema.safeParse({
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
          "Email sign-in is disabled in Supabase. Enable the Email provider in Supabase Dashboard → Authentication → Sign In / Providers.",
      };
    }

    if (error?.code === "email_not_confirmed") {
      return {
        error:
          "This email address has not been confirmed yet. Confirm the user in Supabase Dashboard → Authentication → Users.",
      };
    }

    return { error: GENERIC_AUTH_ERROR };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError) {
    console.error(
      "[auth] Failed to fetch profile from public.profiles:",
      profileError.code,
      profileError.message
    );
    await supabase.auth.signOut();
    return {
      error:
        "Signed in, but unable to read your profile from the database. Check server logs and table permissions.",
    };
  }

  if (!profile) {
    console.error(
      "[auth] Authenticated user has no row in public.profiles:",
      data.user.id,
      data.user.email
    );
    await supabase.auth.signOut();
    return {
      error:
        "Your account has no profile record in public.profiles yet. Please provision your profile row.",
    };
  }

  if (!profile.is_active) {
    await supabase.auth.signOut();
    return { error: DISABLED_ACCOUNT_ERROR };
  }

  if (profile.role !== "admin") {
    redirect("/portal");
  }

  redirect("/admin");
}

export async function logoutAction(): Promise<void> {
  const supabase = await createServerSupabase();
  let redirectTarget = "/";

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
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    return {
      error: "Your account is currently disabled.",
    };
  }

  const newPassword = parsed.data.newPassword;

  if (profile.role === "rentee") {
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
      error:
        "Unable to save your phone number. Ensure migration 007_rentee_phone_self_update.sql has been applied.",
    };
  }

  revalidatePath("/portal");
  revalidatePath("/admin/rentees");
  return { success: true, phone: parsed.data.phone };
}
