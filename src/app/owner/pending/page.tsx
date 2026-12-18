import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Ban, Clock, LogOut, ShieldAlert } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { BetaTag } from "@/components/ui/BetaTag";
import { createClient as createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Account Status — RentCue Owner",
  description: "Owner account approval and access status.",
  robots: {
    index: false,
    follow: false,
  },
};

const STATUS_COPY = {
  pending: {
    badge: "PENDING APPROVAL",
    badgeClass:
      "border-status-pending-text/25 bg-status-pending-bg text-status-pending-text",
    icon: Clock,
    title: "Your owner account is pending approval",
    description:
      "Your owner account is pending administrator approval. You'll be able to access your workspace once approved.",
  },
  rejected: {
    badge: "APPLICATION DECLINED",
    badgeClass:
      "border-status-overdue-text/25 bg-status-overdue-bg text-status-overdue-text",
    icon: Ban,
    title: "Your owner registration was not approved",
    description:
      "A platform administrator has declined this owner account request. If you believe this was a mistake, please reach out to RentCue support.",
  },
  suspended: {
    badge: "ACCOUNT SUSPENDED",
    badgeClass:
      "border-status-overdue-text/25 bg-status-overdue-bg text-status-overdue-text",
    icon: ShieldAlert,
    title: "Your owner account is currently suspended",
    description:
      "Workspace access has been temporarily suspended by a platform administrator. Please contact support to resolve and reactivate your account.",
  },
} as const;

async function PendingStatusContent() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/owner/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, business_name, email, role, status, is_active, created_at")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    redirect("/owner/login");
  }

  if (profile.role === "admin") {
    redirect("/admin");
  }

  if (profile.role === "tenant") {
    redirect("/portal");
  }

  if (profile.status === "active" && profile.is_active) {
    redirect("/owner");
  }

  const statusKey =
    profile.status === "rejected"
      ? "rejected"
      : profile.status === "suspended" || !profile.is_active
        ? "suspended"
        : "pending";

  const copy = STATUS_COPY[statusKey];
  const StatusIcon = copy.icon;

  return (
    <div className="p-6 sm:p-8">
      <div className="flex flex-col items-center text-center">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10px] font-semibold tracking-wider uppercase ${copy.badgeClass}`}
        >
          <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {copy.badge}
        </span>

        <h1 className="mt-4 text-xl font-semibold tracking-tight text-ink">
          {copy.title}
        </h1>

        <p className="mt-2 text-sm leading-relaxed text-muted">
          {copy.description}
        </p>
      </div>

      <div className="mt-6 rounded-2xl border border-[#DDE5E8] bg-canvas/70 p-4 text-xs">
        <div className="flex items-center justify-between gap-2 py-1">
          <span className="text-muted">Account</span>
          <span className="truncate font-semibold text-ink">
            {profile.full_name}
          </span>
        </div>
        {profile.business_name ? (
          <div className="flex items-center justify-between gap-2 border-t border-[#DDE5E8] py-1.5">
            <span className="text-muted">Property</span>
            <span className="truncate font-medium text-ink">
              {profile.business_name}
            </span>
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-2 border-t border-[#DDE5E8] py-1.5">
          <span className="text-muted">Email</span>
          <span className="truncate font-mono text-ink">{profile.email}</span>
        </div>
      </div>

      <div className="mt-6">
        <SignOutButton
          redirectTo="/owner/login"
          className="inline-flex h-11 min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#DDE5E8] bg-white px-4 text-sm font-semibold text-[#1B2633] transition-colors hover:border-[#2D3E52] hover:bg-[#F4F7F8] disabled:opacity-60"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign Out
        </SignOutButton>
      </div>
    </div>
  );
}

export default function OwnerPendingPage() {
  return (
    <main className="bg-app-canvas flex min-h-dvh flex-col items-center justify-center px-4 py-8 text-ink">
      <section
        aria-label="RentCue owner account status"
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
            Owner Console
          </p>
        </div>

        <Suspense
          fallback={
            <div className="p-8">
              <div className="h-32 rounded-xl bg-border/40" />
            </div>
          }
        >
          <PendingStatusContent />
        </Suspense>
      </section>
    </main>
  );
}
