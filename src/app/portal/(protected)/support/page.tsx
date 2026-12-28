import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { loadSupportTicketsForUser } from "@/lib/support/load-tickets";
import { SupportWorkspace } from "@/components/support/SupportWorkspace";

export const metadata: Metadata = {
  title: "Help & Support — RentCue Portal",
  description:
    "Contact your property owner or RentCue platform support and track ticket replies.",
};

async function PortalSupportContent() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/portal/login");
  }

  const [{ data: profile }, { tickets, error }] = await Promise.all([
    supabase
      .from("profiles")
      .select("owner_id")
      .eq("id", user.id)
      .maybeSingle(),
    loadSupportTicketsForUser(supabase),
  ]);

  if (error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg p-5 text-sm text-status-overdue-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Unable to load support tickets</p>
          <p className="mt-1 text-xs">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <SupportWorkspace
      tickets={tickets}
      currentUserId={user.id}
      viewerRole="tenant"
      hasOwner={Boolean(profile?.owner_id)}
    />
  );
}

export default function PortalSupportPage() {
  return (
    <div className="space-y-6">
      <div className="border-b border-[#DDE5E8] pb-5">
        <Link
          href="/portal"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5D6B] transition-colors hover:text-[#1B2633]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to overview
        </Link>
        <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-[#1B2633]">
          Help &amp; Support
        </h1>
        <p className="mt-1 text-sm text-[#4B5D6B]">
          Message your property owner about rent or utilities, or reach RentCue
          platform support for account help.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="skeleton-shimmer h-[480px] rounded-2xl lg:col-span-5" />
            <div className="skeleton-shimmer h-[480px] rounded-2xl lg:col-span-7" />
          </div>
        }
      >
        <PortalSupportContent />
      </Suspense>
    </div>
  );
}
