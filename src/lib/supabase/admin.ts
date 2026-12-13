import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

if (typeof window !== "undefined") {
  throw new Error(
    "Supabase admin client cannot be imported or used in the browser. Use server-only modules or Server Actions."
  );
}

export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error(
      "Supabase admin client cannot be used on the client side."
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables."
    );
  }

  return createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
