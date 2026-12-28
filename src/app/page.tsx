import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Building2, Check, Home } from "lucide-react";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { BrandLogo } from "@/components/BrandLogo";
import { InstallPrompt, IosInstallTip } from "@/components/pwa/InstallPrompt";
import { BetaTag } from "@/components/ui/BetaTag";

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

const RENTER_FEATURES = [
  "Instant statement & balance view",
  "Clear prepaid & utility breakdown",
  "Sign in with your space password",
] as const;

const OWNER_FEATURES = [
  "Automated monthly bill builder",
  "Sub-meter kWh & rate schedules",
  "Item-level payment tracking",
] as const;

export default function HomePage() {
  return (
    <div className="bg-app-canvas flex min-h-dvh flex-col text-[#1B2633]">
      <Suspense fallback={null}>
        <RedirectAuthenticatedUser />
      </Suspense>

      {/* Minimal Top Brand Strip */}
      <header className="mx-auto flex w-full max-w-4xl items-center justify-center px-5 pt-6 pb-2 sm:justify-start sm:px-8">
        <Link href="/" className="inline-flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-[#DDE5E8]">
            <BrandLogo size="sm" />
          </span>
          <span className="inline-flex items-center text-xl font-bold tracking-tight text-[#1B2633]">
            RentCue
            <BetaTag variant="light" />
          </span>
        </Link>
      </header>

      {/* Centered Hero & Role Picker */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6">
        <div className="text-center">
          <p className="text-[11px] font-medium tracking-[0.14em] text-[#6B7D8C] uppercase">
            Rental &amp; Utility Billing
          </p>

          <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#1B2633] sm:text-4xl">
            Choose how you’ll sign in
          </h1>

          <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#4B5D6B] sm:text-base">
            Simple, transparent rent statements, utility readings, and payment
            tracking.
          </p>
        </div>

        {/* Two Role Cards */}
        <div className="mt-8 grid w-full grid-cols-1 gap-4 sm:mt-10 sm:grid-cols-2 sm:gap-6">
          {/* 1. Renter / Tenant Card */}
          <section
            aria-labelledby="role-renter-heading"
            className="glass-card flex h-full flex-col rounded-2xl p-6 transition-colors duration-200 hover:border-[#1E2B3A]/25 sm:p-8"
          >
            <Home
              className="h-5 w-5 text-[#1E2B3A]"
              strokeWidth={1.75}
              aria-hidden="true"
            />

            <h2
              id="role-renter-heading"
              className="mt-4 text-xl font-bold tracking-tight text-[#1B2633]"
            >
              I’m a Renter
            </h2>

            <p className="mt-1.5 text-sm leading-relaxed text-[#4B5D6B]">
              View your current bill, electricity breakdown, due dates, and
              payment history.
            </p>

            <ul className="mt-5 space-y-2.5">
              {RENTER_FEATURES.map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2.5 text-sm text-[#1B2633]"
                >
                  <Check
                    className="h-4 w-4 shrink-0 text-[#158A82]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-auto pt-6">
              <Link
                href="/portal/login"
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#158A82] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0F6D67] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158A82]"
              >
                Continue as Renter
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </section>

          {/* 2. Property Owner Card */}
          <section
            aria-labelledby="role-owner-heading"
            className="flex h-full flex-col rounded-2xl border border-[#2D3E52] bg-[#1E2B3A] p-6 text-white shadow-sm sm:p-8"
          >
            <Building2
              className="h-5 w-5 text-[#E5ECF1]"
              strokeWidth={1.75}
              aria-hidden="true"
            />

            <h2
              id="role-owner-heading"
              className="mt-4 text-xl font-bold tracking-tight text-white"
            >
              I’m a Property Owner
            </h2>

            <p className="mt-1.5 text-sm leading-relaxed text-[#9EB0C0]">
              Manage your units, tenants, monthly power rates, statements, and
              collections.
            </p>

            <ul className="mt-5 space-y-2.5">
              {OWNER_FEATURES.map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2.5 text-sm text-[#E5ECF1]"
                >
                  <Check
                    className="h-4 w-4 shrink-0 text-[#9EB0C0]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-auto space-y-2.5 pt-6">
              <Link
                href="/owner/login"
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-transparent bg-white px-4 text-sm font-semibold text-[#1E2B3A] transition-colors hover:border-[#158A82] hover:bg-[#F4F7F8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Owner Sign In
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <p className="text-center text-xs text-[#9EB0C0]">
                New owner?{" "}
                <Link
                  href="/owner/register"
                  className="font-semibold text-[#E5ECF1] underline underline-offset-4 transition-colors hover:text-white"
                >
                  Register an account
                </Link>
              </p>
            </div>
          </section>
        </div>

        <InstallPrompt className="mt-6 w-full" />
      </main>

      {/* Subtle Bottom Line */}
      <footer className="px-4 py-5 text-center text-xs text-[#6B7D8C]">
        <p>RentCue (Beta) · Clear monthly billing for renters and property owners</p>
        <IosInstallTip className="mt-1.5" />
      </footer>
    </div>
  );
}
