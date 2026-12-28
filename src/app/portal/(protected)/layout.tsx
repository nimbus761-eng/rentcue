import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarRange, LifeBuoy, LogOut } from "lucide-react";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { getUserNotificationFeed } from "@/app/actions/notifications";
import { BrandLogo } from "@/components/BrandLogo";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { BetaTag } from "@/components/ui/BetaTag";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { PinnedNotificationBanner } from "@/components/notifications/PinnedNotificationBanner";
import { ChangePasswordButton } from "@/components/portal/ChangePasswordModal";

async function PortalAuthHeaderContent() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/portal/login");
  }

  const [{ data: profile }, notifications] = await Promise.all([
    supabase
      .from("profiles")
      .select("role, status, is_active")
      .eq("id", user.id)
      .maybeSingle(),
    getUserNotificationFeed(user.id, "tenant"),
  ]);

  if (!profile || profile.status !== "active" || !profile.is_active) {
    redirect("/portal/login?error=account_suspended");
  }

  if (profile.role === "admin") {
    redirect("/admin");
  }

  if (profile.role === "owner") {
    redirect("/owner");
  }

  return (
    <div className="flex items-center gap-2">
      <NotificationBell initialNotifications={notifications} />

      <ChangePasswordButton />

      <SignOutButton
        redirectTo="/portal/login"
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DDE5E8] bg-[#F4F7F8] px-3 text-xs font-medium text-[#1B2633] transition-colors hover:border-[#1E2B3A]/35 hover:text-[#158A82] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
      >
        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        Sign Out
      </SignOutButton>
    </div>
  );
}

async function PortalPinnedBanner() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const notifications = await getUserNotificationFeed(user.id, "tenant");
  const pinned = notifications.filter((n) => n.is_pinned && !n.is_read);
  return <PinnedNotificationBanner pinnedNotifications={pinned} />;
}

function PortalAuthHeaderFallback() {
  return <div className="skeleton-shimmer h-9 w-44 rounded-lg" />;
}

export default function PortalLayout({ children }: LayoutProps<"/portal">) {
  return (
    <div className="bg-app-canvas flex min-h-dvh flex-col text-ink print:bg-white">
      <header className="sticky top-0 z-20 border-b border-[#2D3E52]/10 bg-white/75 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:h-15 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4 sm:gap-6">
            <Link href="/portal" className="flex shrink-0 items-center gap-2">
              <BrandLogo size="sm" />
              <span className="inline-flex items-center text-base font-semibold tracking-tight text-ink">
                RentCue
                <BetaTag variant="light" />
              </span>
            </Link>

            <Link
              href="/portal/history"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5D6B] transition-colors hover:text-[#158A82]"
            >
              <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
              <span>History</span>
            </Link>

            <Link
              href="/portal/support"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5D6B] transition-colors hover:text-[#158A82]"
            >
              <LifeBuoy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Help</span>
            </Link>
          </div>

          <Suspense fallback={<PortalAuthHeaderFallback />}>
            <PortalAuthHeaderContent />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:p-0">
        <Suspense fallback={null}>
          <PortalPinnedBanner />
        </Suspense>
        <InstallPrompt className="mb-4 print:hidden" />
        {children}
      </main>
    </div>
  );
}
