import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { logoutAction } from "@/app/actions/auth";
import { BrandLogo } from "@/components/BrandLogo";
import { ChangePasswordButton } from "@/components/portal/ChangePasswordModal";

async function PortalAuthHeaderContent() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    redirect("/?error=account_disabled");
  }

  return (
    <div className="flex items-center gap-2">
      <ChangePasswordButton />

      <form action={logoutAction}>
        <button
          type="submit"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-canvas px-3 text-xs font-medium text-ink transition-colors hover:border-accent/40 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          Sign Out
        </button>
      </form>
    </div>
  );
}

function PortalAuthHeaderFallback() {
  return <div className="h-9 w-36 rounded-lg bg-border/50" />;
}

export default function PortalLayout({ children }: LayoutProps<"/portal">) {
  return (
    <div className="bg-fintech-warm flex min-h-dvh flex-col text-ink print:bg-white">
      <header className="sticky top-0 z-20 border-b border-[#16211E]/10 bg-white/75 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:h-15 sm:px-6 lg:px-8">
          <Link href="/portal" className="flex shrink-0 items-center gap-2">
            <BrandLogo size="sm" />
            <span className="text-base font-semibold tracking-tight text-ink">
              RentCue
            </span>
          </Link>

          <Suspense fallback={<PortalAuthHeaderFallback />}>
            <PortalAuthHeaderContent />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:p-0">
        {children}
      </main>
    </div>
  );
}
