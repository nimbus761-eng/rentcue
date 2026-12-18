import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { BrandLogo } from "@/components/BrandLogo";
import { BetaTag } from "@/components/ui/BetaTag";
import { AdminLoginForm } from "@/components/auth/AdminLoginForm";

export const metadata: Metadata = {
  title: "Admin Sign In — RentCue",
  description: "Authorized platform administrator sign-in.",
  robots: {
    index: false,
    follow: false,
  },
};

const ERROR_MESSAGES: Record<string, string> = {
  account_disabled:
    "This administrator account has been disabled. Contact the platform owner.",
  unauthorized: "Please sign in with a Super Admin account to continue.",
};

async function RedirectAuthenticatedAdmin() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, status, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    return null;
  }

  if (profile.role === "admin" && profile.status === "active" && profile.is_active) {
    redirect("/admin");
  }

  if (profile.role === "owner") {
    redirect(
      profile.status === "active" && profile.is_active
        ? "/owner"
        : "/owner/pending"
    );
  }

  if (profile.role === "tenant" && profile.status === "active" && profile.is_active) {
    redirect("/portal");
  }

  return null;
}

async function AdminLoginFormWithSearchParams({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;
  const initialError = rawError
    ? (ERROR_MESSAGES[rawError] ??
      "Unable to verify your session. Please sign in again.")
    : null;

  return <AdminLoginForm initialError={initialError} />;
}

export default function AdminLoginPage({
  searchParams,
}: PageProps<"/admin/login">) {
  return (
    <main className="bg-app-canvas flex min-h-dvh flex-col items-center justify-center px-4 py-8 text-ink">
      <Suspense fallback={null}>
        <RedirectAuthenticatedAdmin />
      </Suspense>

      <section
        aria-label="RentCue admin sign in"
        className="w-full max-w-[420px] overflow-hidden rounded-2xl border border-[#2D3E52]/10 bg-white shadow-sm"
      >
        <div className="bg-[#1E2B3A] px-6 pt-7 pb-6 text-center">
          <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl bg-white">
            <BrandLogo size="sm" />
          </div>

          <p className="inline-flex items-center justify-center text-2xl font-bold tracking-tight text-[#FFFFFF]">
            RentCue
            <BetaTag variant="dark" />
          </p>

          <p className="mt-2 text-[11px] font-medium tracking-[0.12em] text-[#9EB0C0] uppercase">
            Admin Console
          </p>
        </div>

        <div className="p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              Platform Admin Sign In
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Sign in to oversee property owners, tenant accounts, platform
              controls, and audit logs.
            </p>
          </div>

          <Suspense fallback={<AdminLoginForm />}>
            <AdminLoginFormWithSearchParams searchParams={searchParams} />
          </Suspense>

          <p className="mt-6 border-t border-[#DDE5E8] pt-4 text-center text-xs text-[#4B5D6B]">
            Restricted to authorized RentCue Super Administrators.
          </p>
        </div>
      </section>
    </main>
  );
}
