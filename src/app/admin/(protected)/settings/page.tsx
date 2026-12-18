import { Suspense } from "react";
import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { requireAdmin } from "@/lib/auth/require-admin";
import { SystemSettingsForm } from "@/components/admin/SystemSettingsForm";

export const metadata: Metadata = {
  title: "Platform Controls — RentCue Super Admin",
  description:
    "Manage platform maintenance mode and property owner self-registration controls.",
};

async function SettingsContent() {
  const { supabase } = await requireAdmin();

  const { data, error } = await supabase
    .from("system_settings")
    .select("maintenance_mode, registrations_open, maintenance_message, updated_at")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg p-5 text-sm text-status-overdue-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Unable to load system settings</p>
          <p className="mt-1 text-xs">{error.message}</p>
        </div>
      </div>
    );
  }

  return (
    <SystemSettingsForm
      initialMaintenanceMode={data?.maintenance_mode ?? false}
      initialRegistrationsOpen={data?.registrations_open ?? true}
      initialMaintenanceMessage={
        data?.maintenance_message ??
        "RentCue is currently undergoing scheduled maintenance. Please check back shortly."
      }
      updatedAt={data?.updated_at ?? null}
    />
  );
}

export default function AdminSettingsPage() {
  return (
    <div className="max-w-3xl space-y-8">
      <header className="border-b border-border pb-6">
        <p className="eyebrow">System Maintenance &amp; Controls</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          Platform controls
        </h1>
        <p className="mt-1 text-sm text-muted">
          Control global maintenance mode and whether new property owners can
          register for accounts.
        </p>
      </header>

      <Suspense
        fallback={
          <div className="h-64 rounded-2xl border border-border bg-surface" />
        }
      >
        <SettingsContent />
      </Suspense>
    </div>
  );
}
