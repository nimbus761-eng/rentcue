import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { BrandLogo } from "@/components/BrandLogo";
import { IosInstallTip } from "@/components/pwa/InstallPrompt";
import { BetaTag } from "@/components/ui/BetaTag";
import { TenantPasscodeForm } from "@/components/auth/TenantPasscodeForm";

export const metadata: Metadata = {
  title: "Renter Sign In — RentCue",
  description:
    "Sign in with your space password to view your rent statement, utility breakdown, and payment status.",
};

const ERROR_MESSAGES: Record<string, string> = {
  account_disabled:
    "Your account access has been disabled. Please contact your property owner.",
  account_suspended:
    "Your tenant account has been suspended. Please contact your property owner or platform support.",
  unauthorized: "Please enter your access password to continue.",
};

async function RedirectAuthenticatedUser() {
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

  if (
    profile.role === "admin" &&
    profile.status === "active" &&
    profile.is_active
  ) {
    redirect("/admin");
  }

  if (profile.role === "owner") {
    redirect(
      profile.status === "active" && profile.is_active
        ? "/owner"
        : "/owner/pending"
    );
  }

  if (
    profile.role === "tenant" &&
    profile.status === "active" &&
    profile.is_active
  ) {
    redirect("/portal");
  }

  return null;
}

async function PasscodeFormWithSearchParams({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;
  const initialError = rawError
    ? (ERROR_MESSAGES[rawError] ??
      "Unable to verify your session. Please enter your access password again.")
    : null;

  return <TenantPasscodeForm initialError={initialError} />;
}

export default function PortalLoginPage({
  searchParams,
}: PageProps<"/portal/login">) {
  return (
    <main className="bg-app-canvas flex min-h-dvh flex-col items-center justify-center px-4 py-8 text-ink">
      <Suspense fallback={null}>
        <RedirectAuthenticatedUser />
      </Suspense>

      <div className="w-full max-w-[420px]">
        <div className="mb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5D6B] transition-colors hover:text-[#1B2633]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to role selection
          </Link>
        </div>

        <section
          aria-label="RentCue statement access"
          className="w-full overflow-hidden rounded-2xl border border-[#2D3E52]/10 bg-white shadow-sm"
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
              Tenant Billing Portal
            </p>
          </div>

          <div className="p-6 sm:p-8">
            <div className="mb-6">
              <h1 className="text-xl font-semibold tracking-tight text-ink">
                Welcome back
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                Enter your space password to check your latest bill and payment
                status.
              </p>
            </div>

            <Suspense fallback={<TenantPasscodeForm />}>
              <PasscodeFormWithSearchParams searchParams={searchParams} />
            </Suspense>

            <div className="mt-6 border-t border-[#DDE5E8] pt-4 text-center">
              <p className="text-xs text-[#4B5D6B]">
                Forgot your password? Reach out to your property owner.
              </p>
              <IosInstallTip className="mt-1.5" />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
