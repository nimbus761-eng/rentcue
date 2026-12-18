import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { BrandLogo } from "@/components/BrandLogo";
import { BetaTag } from "@/components/ui/BetaTag";
import { OwnerLoginForm } from "@/components/auth/OwnerLoginForm";

export const metadata: Metadata = {
  title: "Owner Sign In — RentCue",
  description: "Sign in to your RentCue property owner console.",
  robots: {
    index: false,
    follow: false,
  },
};

const ERROR_MESSAGES: Record<string, string> = {
  account_disabled:
    "Your owner account is currently suspended or inactive. Contact platform support for assistance.",
  unauthorized: "Please sign in with your owner account to continue.",
};

async function RedirectAuthenticatedOwner() {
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

  if (profile.role === "tenant" && profile.status === "active" && profile.is_active) {
    redirect("/portal");
  }

  if (profile.role === "owner") {
    redirect(
      profile.status === "active" && profile.is_active
        ? "/owner"
        : "/owner/pending"
    );
  }

  return null;
}

async function OwnerLoginFormWithSearchParams({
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

  return <OwnerLoginForm initialError={initialError} />;
}

export default function OwnerLoginPage({
  searchParams,
}: PageProps<"/owner/login">) {
  return (
    <main className="bg-app-canvas flex min-h-dvh flex-col items-center justify-center px-4 py-8 text-ink">
      <Suspense fallback={null}>
        <RedirectAuthenticatedOwner />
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
          aria-label="RentCue owner sign in"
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
              Owner Console
            </p>
          </div>

        <div className="p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              Owner Sign In
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Sign in to manage your units, meter readings, and monthly tenant
              statements.
            </p>
          </div>

          <Suspense fallback={<OwnerLoginForm />}>
            <OwnerLoginFormWithSearchParams searchParams={searchParams} />
          </Suspense>

          <p className="mt-6 border-t border-[#DDE5E8] pt-4 text-center text-xs text-[#4B5D6B]">
            New property owner?{" "}
            <Link
              href="/owner/register"
              className="font-semibold text-[#158A82] underline decoration-[#158A82]/35 underline-offset-4 hover:decoration-[#158A82]"
            >
              Register an account
            </Link>
          </p>
        </div>
        </section>
      </div>
    </main>
  );
}
