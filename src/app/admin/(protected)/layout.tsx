import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { RentCueLoader } from "@/components/ui/RentCueLoader";

async function SuperAdminShell({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/admin/login");
  }

  const [
    { data: profile },
    { count: pendingOwnersCount },
    { count: openSupportCount },
    { data: settings },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name, email, role, status, is_active")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "owner")
      .eq("status", "pending"),
    supabase
      .from("support_tickets")
      .select("id", { count: "exact", head: true })
      .eq("target_role", "admin")
      .in("status", ["open", "in_progress"]),
    supabase
      .from("system_settings")
      .select("maintenance_mode")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  if (!profile) {
    redirect("/admin/login?error=account_disabled");
  }

  if (profile.role === "owner") {
    redirect(
      profile.status === "active" && profile.is_active
        ? "/owner"
        : "/owner/pending"
    );
  }

  if (profile.role === "tenant") {
    redirect("/portal");
  }

  if (profile.status !== "active" || !profile.is_active) {
    redirect("/admin/login?error=account_disabled");
  }

  const maintenanceOn = Boolean(settings?.maintenance_mode);

  const footerSlot = (
    <div className="space-y-3">
      <Link
        href="/admin/settings"
        className="flex items-center gap-2 pb-1 text-xs text-[#9EB0C0] transition-colors hover:text-[#FFFFFF]"
      >
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            maintenanceOn ? "bg-[#F07C24]" : "bg-[#158A82]"
          }`}
          aria-hidden="true"
        />
        <span>
          {maintenanceOn ? "Maintenance mode active" : "All systems operational"}
        </span>
      </Link>

      <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-[#FFFFFF]">
            {profile.full_name}
          </p>
          <p className="truncate text-[11px] text-[#9EB0C0]">
            {profile.email}
          </p>
        </div>

        <SignOutButton
          redirectTo="/admin/login"
          title="Sign out"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#2D3E52] bg-[#273749] px-2.5 text-xs font-medium text-[#FFFFFF] transition-colors hover:border-[#158A82] hover:bg-[#158A82] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158A82] disabled:opacity-60"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Out</span>
        </SignOutButton>
      </div>
    </div>
  );

  return (
    <div className="bg-app-canvas min-h-dvh text-[#1B2633]">
      <AdminSidebar
        footerSlot={footerSlot}
        pendingOwnersCount={pendingOwnersCount ?? 0}
        openSupportCount={openSupportCount ?? 0}
      />

      <div className="flex min-h-dvh flex-col lg:pl-64">
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense
      fallback={
        <div className="bg-app-canvas flex min-h-dvh items-center justify-center p-8">
          <RentCueLoader label="Loading Super Admin console…" />
        </div>
      }
    >
      <SuperAdminShell>{children}</SuperAdminShell>
    </Suspense>
  );
}
