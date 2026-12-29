import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { getUserNotificationFeed } from "@/app/actions/notifications";
import { BrandLogo } from "@/components/BrandLogo";
import { PinnedNotificationBanner } from "@/components/notifications/PinnedNotificationBanner";
import { PortalTopbar } from "@/components/portal/PortalTopbar";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { BetaTag } from "@/components/ui/BetaTag";

async function PortalAuthTopbar() {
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

  return <PortalTopbar notifications={notifications} />;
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

function PortalTopbarFallback() {
  return (
    <header className="sticky top-0 z-20 border-b border-[#DDE5E8] bg-white/90 backdrop-blur-md print:hidden">
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between px-4 md:h-15 md:px-6 lg:px-8">
        <div className="flex shrink-0 items-center gap-2">
          <BrandLogo size="sm" />
          <span className="inline-flex items-center text-base font-semibold tracking-tight text-[#1B2633]">
            RentCue
            <BetaTag variant="light" />
          </span>
        </div>
        <div className="skeleton-shimmer h-9 w-20 rounded-lg md:w-64" />
      </div>
    </header>
  );
}

export default function PortalLayout({ children }: LayoutProps<"/portal">) {
  return (
    <div className="bg-app-canvas flex min-h-dvh flex-col text-ink print:bg-white">
      <Suspense fallback={<PortalTopbarFallback />}>
        <PortalAuthTopbar />
      </Suspense>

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
