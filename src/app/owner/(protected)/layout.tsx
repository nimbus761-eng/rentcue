import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { getUserNotificationFeed } from "@/app/actions/notifications";
import { getMonthlyRateSchedule } from "@/app/actions/rates";
import { formatBillingMonthLabel } from "@/lib/billing-utils";
import { formatKwhRate } from "@/lib/format";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { PinnedNotificationBanner } from "@/components/notifications/PinnedNotificationBanner";
import { OwnerSidebar } from "@/components/owner/OwnerSidebar";

async function OwnerSidebarFooterContent() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/owner/login");
  }

  const [{ data: profile }, rateSchedule] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name, business_name, email, role, status, is_active")
      .eq("id", user.id)
      .maybeSingle(),
    getMonthlyRateSchedule(user.id),
  ]);

  if (!profile) {
    redirect("/owner/login?error=account_disabled");
  }

  if (profile.role === "admin") {
    redirect("/admin");
  }

  if (profile.role !== "owner") {
    redirect("/portal");
  }

  if (profile.status !== "active" || !profile.is_active) {
    redirect("/owner/pending");
  }

  const monthLabel = formatBillingMonthLabel(rateSchedule.currentMonth);

  return (
    <div className="space-y-3">
      {/* Flat unboxed Monthly Power Rate status */}
      <Link
        href="/owner/billing"
        className="block pb-1 transition-opacity hover:opacity-85"
      >
        <p className="text-xs text-[#9EB0C0]">Power rate</p>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          {rateSchedule.activeRate !== null ? (
            <>
              <span className="font-mono text-sm font-medium text-[#E5ECF1] tabular-nums">
                {formatKwhRate(rateSchedule.activeRate)}
              </span>
              <span className="text-xs text-[#9EB0C0]">{monthLabel}</span>
            </>
          ) : (
            <>
              <span className="text-sm font-medium text-[#E5ECF1]">
                Not set
              </span>
              <span className="text-xs font-medium text-[#F07C24]">
                Pending
              </span>
            </>
          )}
        </div>
      </Link>

      {/* Owner Profile + Sign Out */}
      <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-[#FFFFFF]">
            {profile.business_name || profile.full_name}
          </p>
          <p className="truncate text-[11px] text-[#9EB0C0]">
            {profile.email}
          </p>
        </div>

        <SignOutButton
          redirectTo="/owner/login"
          title="Sign out"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#2D3E52] bg-[#273749] px-2.5 text-xs font-medium text-[#FFFFFF] transition-colors hover:border-[#158A82] hover:bg-[#158A82] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158A82] disabled:opacity-60"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Out</span>
        </SignOutButton>
      </div>
    </div>
  );
}

async function OwnerBellSlot() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const notifications = await getUserNotificationFeed(user.id, "owner");
  return (
    <NotificationBell
      initialNotifications={notifications}
      viewAllHref="/owner/notifications"
    />
  );
}

async function OwnerPinnedBanner() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const notifications = await getUserNotificationFeed(user.id, "owner");
  const pinned = notifications.filter((n) => n.is_pinned && !n.is_read);
  return <PinnedNotificationBanner pinnedNotifications={pinned} />;
}

function OwnerSidebarFooterFallback() {
  return (
    <div className="space-y-3">
      <div className="skeleton-dark h-14 rounded-lg" />
      <div className="skeleton-dark h-8 rounded-lg" />
    </div>
  );
}

export default function OwnerLayout({ children }: LayoutProps<"/owner">) {
  return (
    <div className="bg-app-canvas min-h-dvh text-[#1B2633]">
      <OwnerSidebar
        headerActionsSlot={
          <Suspense fallback={null}>
            <OwnerBellSlot />
          </Suspense>
        }
        footerSlot={
          <Suspense fallback={<OwnerSidebarFooterFallback />}>
            <OwnerSidebarFooterContent />
          </Suspense>
        }
      />

      <div className="flex min-h-dvh flex-col lg:pl-64">
        {/* Desktop Top Utility Bar with Notification Bell */}
        <div className="hidden lg:sticky lg:top-0 lg:z-20 lg:flex lg:h-14 lg:items-center lg:justify-end lg:border-b lg:border-[#2D3E52]/10 lg:bg-white/65 lg:px-8 lg:backdrop-blur-md">
          <Suspense fallback={<div className="skeleton-shimmer h-9 w-9 rounded-lg" />}>
            <OwnerBellSlot />
          </Suspense>
        </div>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Suspense fallback={null}>
            <OwnerPinnedBanner />
          </Suspense>
          {children}
        </main>
      </div>
    </div>
  );
}
