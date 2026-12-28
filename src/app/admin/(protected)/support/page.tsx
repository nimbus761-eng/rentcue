import { Suspense } from "react";
import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { requireAdmin } from "@/lib/auth/require-admin";
import { loadSupportTicketsForUser } from "@/lib/support/load-tickets";
import { SupportWorkspace } from "@/components/support/SupportWorkspace";

export const metadata: Metadata = {
  title: "Support Queue — RentCue Super Admin",
  description:
    "Manage platform support tickets from tenants and property owners.",
};

async function AdminSupportContent() {
  const { supabase, user } = await requireAdmin();
  const { tickets, error } = await loadSupportTicketsForUser(supabase);

  if (error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg p-5 text-sm text-status-overdue-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Unable to load support queue</p>
          <p className="mt-1 text-xs">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <SupportWorkspace
      tickets={tickets}
      currentUserId={user.id}
      viewerRole="admin"
    />
  );
}

export default function AdminSupportPage() {
  return (
    <div className="space-y-8">
      <header className="border-b border-[#DDE5E8] pb-6">
        <p className="eyebrow">Platform Support</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#1B2633] sm:text-3xl">
          Support queue
        </h1>
        <p className="mt-1 text-sm text-[#4B5D6B]">
          Respond to platform support requests from tenants and property owners,
          and update ticket statuses.
        </p>
      </header>

      <Suspense
        fallback={
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="skeleton-shimmer h-[500px] rounded-2xl lg:col-span-5" />
            <div className="skeleton-shimmer h-[500px] rounded-2xl lg:col-span-7" />
          </div>
        }
      >
        <AdminSupportContent />
      </Suspense>
    </div>
  );
}
