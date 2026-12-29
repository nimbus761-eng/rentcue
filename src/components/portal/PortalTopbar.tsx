"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarRange,
  Home,
  KeyRound,
  LifeBuoy,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import type { UserNotificationItem } from "@/app/actions/notifications";
import { BrandLogo } from "@/components/BrandLogo";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { ChangePasswordModal } from "@/components/portal/ChangePasswordModal";
import { BetaTag } from "@/components/ui/BetaTag";

interface PortalTopbarProps {
  notifications: UserNotificationItem[];
}

const PORTAL_NAV_ITEMS = [
  { href: "/portal", label: "Overview", icon: Home },
  { href: "/portal/history", label: "History", icon: CalendarRange },
  { href: "/portal/support", label: "Help & Support", icon: LifeBuoy },
] as const;

export function PortalTopbar({ notifications }: PortalTopbarProps) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  // Lock body scroll while mobile drawer is open
  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [drawerOpen]);

  // Close drawer on Escape
  useEffect(() => {
    if (!drawerOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDrawerOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  function isActivePath(href: string): boolean {
    if (href === "/portal") return pathname === "/portal";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-[#DDE5E8] bg-white/90 backdrop-blur-md print:hidden">
        {/* Desktop Topbar (md and up) */}
        <div className="mx-auto hidden h-15 w-full max-w-7xl items-center justify-between gap-4 px-6 md:flex lg:px-8">
          <Link
            href="/portal"
            className="flex shrink-0 items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158A82]"
          >
            <BrandLogo size="sm" />
            <span className="inline-flex items-center text-base font-semibold tracking-tight text-[#1B2633]">
              RentCue
              <BetaTag variant="light" />
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2 lg:gap-3">
            <nav
              aria-label="Portal navigation"
              className="mr-1 flex items-center gap-1"
            >
              <Link
                href="/portal/history"
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors ${
                  isActivePath("/portal/history")
                    ? "bg-[#EDF7F6] text-[#0F6D67]"
                    : "text-[#4B5D6B] hover:bg-[#F4F7F8] hover:text-[#1B2633]"
                }`}
              >
                <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
                <span>History</span>
              </Link>

              <Link
                href="/portal/support"
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors ${
                  isActivePath("/portal/support")
                    ? "bg-[#EDF7F6] text-[#0F6D67]"
                    : "text-[#4B5D6B] hover:bg-[#F4F7F8] hover:text-[#1B2633]"
                }`}
              >
                <LifeBuoy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Help</span>
              </Link>
            </nav>

            <NotificationBell initialNotifications={notifications} />

            <button
              type="button"
              onClick={() => setPasswordModalOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DDE5E8] bg-[#F4F7F8] px-3 text-xs font-medium text-[#1B2633] transition-colors hover:border-[#1E2B3A]/35 hover:text-[#158A82] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158A82]"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Change Password</span>
            </button>

            <SignOutButton
              redirectTo="/portal/login"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DDE5E8] bg-[#F4F7F8] px-3 text-xs font-medium text-[#1B2633] transition-colors hover:border-[#1E2B3A]/35 hover:text-[#158A82] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158A82] disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </SignOutButton>
          </div>
        </div>

        {/* Mobile Topbar (< md) */}
        <div className="flex h-14 w-full items-center justify-between px-4 md:hidden">
          <Link
            href="/portal"
            className="flex shrink-0 items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158A82]"
          >
            <BrandLogo size="sm" />
            <span className="inline-flex items-center text-base font-semibold tracking-tight text-[#1B2633]">
              RentCue
              <BetaTag variant="light" />
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <NotificationBell initialNotifications={notifications} />

            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-label={drawerOpen ? "Close menu" : "Open menu"}
              aria-expanded={drawerOpen}
              aria-controls="portal-mobile-drawer"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DDE5E8] bg-[#F4F7F8] text-[#1B2633] transition-transform duration-200 hover:border-[#1E2B3A]/35 hover:text-[#158A82] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158A82] motion-reduce:transition-none"
            >
              {drawerOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Backdrop (kept mounted for smooth fade in/out) */}
      <div
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-[#1E2B3A]/40 backdrop-blur-sm transition-opacity duration-300 ease-out motion-reduce:transition-none md:hidden ${
          drawerOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      />

      {/* Mobile Right-Side Slide-Out Drawer (kept mounted for smooth slide in/out) */}
      <aside
        id="portal-mobile-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Portal menu"
        aria-hidden={!drawerOpen}
        inert={!drawerOpen}
        className={`fixed inset-y-0 right-0 z-50 flex w-72 max-w-[85vw] flex-col border-l border-[#DDE5E8] bg-[#FFFFFF] shadow-xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none md:hidden print:hidden ${
          drawerOpen
            ? "pointer-events-auto translate-x-0"
            : "pointer-events-none translate-x-full"
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-[#DDE5E8] px-4">
          <div className="flex items-center gap-2">
            <BrandLogo size="sm" />
            <span className="inline-flex items-center text-base font-semibold tracking-tight text-[#1B2633]">
              RentCue
              <BetaTag variant="light" />
            </span>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close menu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DDE5E8] bg-[#F4F7F8] text-[#4B5D6B] transition-colors hover:text-[#1B2633]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav
          aria-label="Mobile portal navigation"
          className="flex-1 space-y-1 overflow-y-auto scroll-smooth p-3"
        >
          {PORTAL_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActivePath(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setDrawerOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#EDF7F6] text-[#0F6D67]"
                    : "text-[#4B5D6B] hover:bg-[#F4F7F8] hover:text-[#1B2633]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-[#158A82]" : "text-[#6B7D8C]"
                  }`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-[#DDE5E8] p-3">
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              setPasswordModalOpen(true);
            }}
            className="flex h-10 w-full items-center gap-2.5 rounded-xl border border-[#DDE5E8] bg-[#F4F7F8] px-3.5 text-xs font-medium text-[#1B2633] transition-colors hover:border-[#1E2B3A]/35 hover:text-[#158A82]"
          >
            <KeyRound className="h-4 w-4 text-[#4B5D6B]" aria-hidden="true" />
            <span>Change Password</span>
          </button>

          <SignOutButton
            redirectTo="/portal/login"
            onBeforeSignOut={() => setDrawerOpen(false)}
            className="flex h-10 w-full items-center gap-2.5 rounded-xl border border-[#DDE5E8] bg-white px-3.5 text-xs font-medium text-[#1B2633] transition-colors hover:bg-[#F4F7F8] hover:text-[#158A82] disabled:opacity-60"
          >
            <LogOut className="h-4 w-4 text-[#4B5D6B]" aria-hidden="true" />
            <span>Sign Out</span>
          </SignOutButton>
        </div>
      </aside>

      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
      />
    </>
  );
}
