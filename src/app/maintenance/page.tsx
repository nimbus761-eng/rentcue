import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Wrench } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { BetaTag } from "@/components/ui/BetaTag";
import { createClient as createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Scheduled Maintenance — RentCue",
  description: "RentCue is currently undergoing scheduled maintenance.",
  robots: {
    index: false,
    follow: false,
  },
};

const DEFAULT_MESSAGE =
  "RentCue is currently undergoing scheduled maintenance. Please check back shortly.";

async function MaintenanceMessageContent() {
  let message = DEFAULT_MESSAGE;
  let isActive = true;

  try {
    const supabase = await createServerSupabase();
    const { data } = await supabase
      .from("system_settings")
      .select("maintenance_mode, maintenance_message")
      .eq("id", 1)
      .maybeSingle();

    if (data) {
      isActive = Boolean(data.maintenance_mode);
      if (data.maintenance_message) {
        message = data.maintenance_message;
      }
    }
  } catch {
    // Gracefully fall back to default message
  }

  return (
    <div className="p-6 text-center sm:p-8">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-status-pending-text/25 bg-status-pending-bg px-3 py-1 font-mono text-[10px] font-semibold tracking-wider text-status-pending-text uppercase">
        <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
        {isActive ? "MAINTENANCE IN PROGRESS" : "SERVICE OPERATIONAL"}
      </span>

      <h1 className="mt-4 text-xl font-semibold tracking-tight text-ink">
        {isActive ? "We'll be right back" : "Maintenance has ended"}
      </h1>

      <p className="mt-2.5 text-sm leading-relaxed text-muted">
        {isActive
          ? message
          : "RentCue is back online. You can return to your portal now."}
      </p>

      {!isActive ? (
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/portal/login"
            className="inline-flex h-10 items-center rounded-xl bg-[#158A82] px-4 text-xs font-semibold text-white hover:bg-[#0F6D67]"
          >
            Tenant Portal
          </Link>
          <Link
            href="/owner/login"
            className="inline-flex h-10 items-center rounded-xl border border-border bg-surface px-4 text-xs font-semibold text-ink hover:border-ink"
          >
            Owner Console
          </Link>
        </div>
      ) : null}

      <p className="mt-6 border-t border-[#DDE5E8] pt-4 text-xs text-[#4B5D6B]">
        Platform administrator?{" "}
        <Link
          href="/admin/login"
          className="font-semibold text-[#158A82] underline decoration-[#158A82]/35 underline-offset-4 hover:decoration-[#158A82]"
        >
          Admin sign in
        </Link>
      </p>
    </div>
  );
}

export default function MaintenancePage() {
  return (
    <main className="bg-app-canvas flex min-h-dvh flex-col items-center justify-center px-4 py-8 text-ink">
      <section
        aria-label="RentCue maintenance notice"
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
            System Status
          </p>
        </div>

        <Suspense
          fallback={
            <div className="p-8 text-center text-sm text-muted">
              Loading status...
            </div>
          }
        >
          <MaintenanceMessageContent />
        </Suspense>
      </section>
    </main>
  );
}
