import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { BrandLogo } from "@/components/BrandLogo";
import { BetaTag } from "@/components/ui/BetaTag";
import { OwnerRegisterForm } from "@/components/auth/OwnerRegisterForm";

export const metadata: Metadata = {
  title: "Owner Registration — RentCue",
  description: "Create a RentCue property owner account.",
};

async function RegisterFormLoader() {
  const supabase = await createServerSupabase();

  const [authResult, settingsResult] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("system_settings")
      .select("registrations_open")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  const user = authResult.data.user;
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, status, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.role === "admin" && profile.status === "active") {
      redirect("/admin");
    }
    if (profile?.role === "tenant" && profile.status === "active") {
      redirect("/portal");
    }
    if (profile?.role === "owner") {
      redirect(
        profile.status === "active" && profile.is_active
          ? "/owner"
          : "/owner/pending"
      );
    }
  }

  const registrationsOpen = settingsResult.data?.registrations_open ?? true;

  return <OwnerRegisterForm registrationsOpen={registrationsOpen} />;
}

export default function OwnerRegisterPage() {
  return (
    <main className="bg-app-canvas flex min-h-dvh flex-col items-center justify-center px-4 py-8 text-ink">
      <section
        aria-label="RentCue owner registration"
        className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-[#2D3E52]/10 bg-white shadow-sm"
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
            Owner Registration
          </p>
        </div>

        <div className="p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              Create your owner account
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Register as a property owner or lessor. New accounts are reviewed
              by a platform administrator before activation.
            </p>
          </div>

          <Suspense fallback={<OwnerRegisterForm registrationsOpen={true} />}>
            <RegisterFormLoader />
          </Suspense>

          <p className="mt-6 border-t border-[#DDE5E8] pt-4 text-center text-xs text-[#4B5D6B]">
            Already have an account?{" "}
            <Link
              href="/owner/login"
              className="font-semibold text-[#158A82] underline decoration-[#158A82]/35 underline-offset-4 hover:decoration-[#158A82]"
            >
              Sign in
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
