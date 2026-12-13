import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut, Zap } from "lucide-react";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { logoutAction } from "@/app/actions/auth";
import { getMonthlyRateSchedule } from "@/app/actions/rates";
import { formatBillingMonthLabel } from "@/lib/billing-utils";
import { formatKwhRate } from "@/lib/format";
import { AdminSidebar } from "@/components/admin/AdminSidebar";

async function AdminSidebarFooterContent() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/admin/login");
  }

  const [{ data: profile }, rateSchedule] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name, email, role, is_active")
      .eq("id", user.id)
      .maybeSingle(),
    getMonthlyRateSchedule(),
  ]);

  if (!profile || !profile.is_active) {
    redirect("/admin/login?error=account_disabled");
  }

  if (profile.role !== "admin") {
    redirect("/portal");
  }

  const monthLabel = formatBillingMonthLabel(rateSchedule.currentMonth);

  return (
    <div className="space-y-3">
      {/* Compact Monthly Power Rate Quick Status Pill */}
      <Link
        href="/admin/billing"
        className="block rounded-lg border border-[#F7F5F0]/12 bg-[#F7F5F0]/6 px-3 py-2.5 transition-colors hover:border-[#C6532D]/50 hover:bg-[#F7F5F0]/10"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-medium tracking-wider text-[#F7F5F0]/60 uppercase">
            <Zap className="h-3 w-3 text-[#C6532D]" aria-hidden="true" />
            Power Rate
          </span>
          {!rateSchedule.hasCurrentMonthRate ? (
            <span className="inline-flex items-center gap-1 rounded bg-[#FEF5E7]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#F7C97E] uppercase">
              <span
                className="h-1.5 w-1.5 rounded-full bg-[#F7C97E]"
                aria-hidden="true"
              />
              Pending
            </span>
          ) : (
            <span className="font-mono text-[10px] text-[#9EE2B8]">
              {monthLabel}
            </span>
          )}
        </div>
        <p className="mt-1 font-mono text-sm font-semibold text-[#F7F5F0] tabular-nums">
          {formatKwhRate(rateSchedule.activeRate)}
        </p>
      </Link>

      {/* Admin Profile + Sign Out */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-[#F7F5F0]">
            {profile.full_name}
          </p>
          <p className="truncate font-mono text-[10px] text-[#F7F5F0]/55">
            {profile.email}
          </p>
        </div>

        <form action={logoutAction} className="shrink-0">
          <button
            type="submit"
            title="Sign out"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#F7F5F0]/15 bg-[#F7F5F0]/8 px-2.5 text-xs font-medium text-[#F7F5F0] transition-colors hover:border-[#C6532D]/60 hover:bg-[#C6532D] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6532D]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Out</span>
          </button>
        </form>
      </div>
    </div>
  );
}

function AdminSidebarFooterFallback() {
  return (
    <div className="space-y-3">
      <div className="h-14 rounded-lg bg-[#F7F5F0]/8" />
      <div className="h-8 rounded-lg bg-[#F7F5F0]/8" />
    </div>
  );
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="bg-fintech-warm min-h-dvh text-[#16211E]">
      <AdminSidebar
        footerSlot={
          <Suspense fallback={<AdminSidebarFooterFallback />}>
            <AdminSidebarFooterContent />
          </Suspense>
        }
      />

      <div className="flex min-h-dvh flex-col lg:pl-64">
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
