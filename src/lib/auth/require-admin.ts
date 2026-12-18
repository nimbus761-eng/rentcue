import type { User } from "@supabase/supabase-js";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import type { Profile } from "@/types/database";

export interface VerifiedAdminContext {
  user: User;
  profile: Omit<Profile, "passcode_hash">;
  supabase: Awaited<ReturnType<typeof createServerSupabase>>;
}

export async function requireAdmin(): Promise<VerifiedAdminContext> {
  const supabase = await createServerSupabase();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("Unauthorized: You must be signed in to perform this action.");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, phone, role, status, business_name, owner_id, approved_at, approved_by, is_active, created_at"
    )
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    throw new Error("Forbidden: Unable to verify administrator profile.");
  }

  if (profile.role !== "admin" || profile.status !== "active" || !profile.is_active) {
    throw new Error("Forbidden: Active platform administrator privileges are required.");
  }

  return { user, profile, supabase };
}
