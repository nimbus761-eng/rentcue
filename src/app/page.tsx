import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { BrandLogo } from "@/components/BrandLogo";
import { TenantPasscodeForm } from "@/components/auth/TenantPasscodeForm";

export const metadata: Metadata = {
  title: "RentCue — Statement Portal",
  description:
    "Enter your access password to view your billing statement and payment history.",
};

const ERROR_MESSAGES: Record<string, string> = {
  account_disabled:
    "Your account access has been disabled. Please contact your administrator.",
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
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (profile && profile.is_active) {
    redirect(profile.role === "admin" ? "/admin" : "/portal");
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

export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <main className="bg-fintech-warm flex min-h-dvh flex-col items-center justify-center px-4 py-8 text-ink">
      <Suspense fallback={null}>
        <RedirectAuthenticatedUser />
      </Suspense>

      <section
        aria-label="RentCue statement access"
        className="w-full max-w-[420px] overflow-hidden rounded-3xl border border-white bg-white/90 shadow-[0_24px_60px_-15px_rgba(22,33,30,0.16)] backdrop-blur-xl"
      >
        <div className="relative overflow-hidden bg-[#16211E] px-6 pt-7 pb-6 text-center">
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(198,83,45,0.22),transparent_70%)]"
            aria-hidden="true"
          />

          <div className="relative">
            <div className="mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-md">
              <BrandLogo size="md" />
            </div>

            <p className="text-2xl font-bold tracking-tight text-[#F7F5F0]">
              RentCue
            </p>

            <span className="mt-2.5 inline-flex items-center rounded-full border border-white/15 bg-white/10 px-3 py-1 font-mono text-[10px] font-semibold tracking-wider text-[#F28C68] uppercase">
              TENANT BILLING PORTAL
            </span>
          </div>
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

          <p className="mt-6 border-t border-[#EAE5DC] pt-4 text-center text-xs text-[#5C6662]">
            Forgot your password? Reach out to your property administrator.
          </p>
        </div>
      </section>
    </main>
  );
}
