"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  ClipboardList,
  LayoutGrid,
  LifeBuoy,
  Megaphone,
  Menu,
  Settings,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { BetaTag } from "@/components/ui/BetaTag";

const NAV_ITEMS = [
  { href: "/admin", label: "System Overview", icon: LayoutGrid, exact: true },
  {
    href: "/admin/owners",
    label: "Owners & Approvals",
    icon: Building2,
    exact: false,
  },
  {
    href: "/admin/tenants",
    label: "Tenant Oversight",
    icon: Users,
    exact: false,
  },
  {
    href: "/admin/announcements",
    label: "Announcements",
    icon: Megaphone,
    exact: false,
  },
  {
    href: "/admin/support",
    label: "Support",
    icon: LifeBuoy,
    exact: false,
  },
  {
    href: "/admin/settings",
    label: "Platform Controls",
    icon: Settings,
    exact: false,
  },
  {
    href: "/admin/audit",
    label: "Audit Log",
    icon: ClipboardList,
    exact: false,
  },
] as const;

interface AdminSidebarProps {
  footerSlot: ReactNode;
  pendingOwnersCount?: number;
  openSupportCount?: number;
}

export function AdminSidebar({
  footerSlot,
  pendingOwnersCount = 0,
  openSupportCount = 0,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const [openedAtPath, setOpenedAtPath] = useState<string | null>(null);
  const mobileOpen = openedAtPath === pathname;

  function openDrawer() {
    setOpenedAtPath(pathname);
  }

  function closeDrawer() {
    setOpenedAtPath(null);
  }

  // Lock background scroll and bind Escape key while drawer is open
  useEffect(() => {
    if (!mobileOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenedAtPath(null);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen]);

  const navContent = (
    <div className="flex h-full flex-col bg-[#1E2B3A] text-[#FFFFFF]">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-[#2D3E52] px-5 py-5">
        <Link
          href="/admin"
          onClick={closeDrawer}
          className="flex items-center gap-3"
        >
          <BrandLogo size="md" variant="dark" />
          <div className="leading-tight">
            <span className="font-display inline-flex items-center text-xl leading-none text-[#FFFFFF]">
              RentCue
              <BetaTag variant="dark" />
            </span>
            <span className="mt-1 inline-block text-[11px] font-medium tracking-[0.12em] text-[#9EB0C0] uppercase">
              Admin Console
            </span>
          </div>
        </Link>

        <button
          type="button"
          onClick={closeDrawer}
          aria-label="Close navigation menu"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#FFFFFF]/15 text-[#FFFFFF]/75 transition-transform duration-200 hover:bg-[#FFFFFF]/10 hover:text-[#FFFFFF] active:scale-95 motion-reduce:transition-none lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav
        aria-label="Super Admin navigation"
        className="flex-1 space-y-1 overflow-y-auto scroll-smooth px-3 py-5"
      >
        <p className="px-3 pb-2 text-[10px] font-semibold tracking-[0.14em] text-[#FFFFFF]/40 uppercase">
          Platform Governance
        </p>

        {NAV_ITEMS.map(({ href, label, icon: Icon, exact }) => {
          const isActive = exact
            ? pathname === href
            : pathname === href || pathname.startsWith(`${href}/`);

          return (
            <Link
              key={href}
              href={href}
              onClick={closeDrawer}
              aria-current={isActive ? "page" : undefined}
              className={`group relative flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-[#273749] text-[#FFFFFF]"
                  : "text-[#9EB0C0] hover:bg-[#273749]/60 hover:text-[#FFFFFF]"
              }`}
            >
              {isActive ? (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 bottom-1.5 left-0 w-1 rounded-r bg-[#158A82]"
                />
              ) : null}
              <span className="flex min-w-0 items-center gap-3">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive
                      ? "text-[#158A82]"
                      : "text-[#FFFFFF]/55 group-hover:text-[#FFFFFF]/85"
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{label}</span>
              </span>
              {href === "/admin/owners" && pendingOwnersCount > 0 ? (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-[#158A82] px-1.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                  {pendingOwnersCount}
                </span>
              ) : null}
              {href === "/admin/support" && openSupportCount > 0 ? (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-[#F07C24] px-1.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                  {openSupportCount}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {/* Sidebar Footer */}
      <div className="border-t border-[#2D3E52] p-4">{footerSlot}</div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-[#2D3E52]">
        {navContent}
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#2D3E52]/10 bg-white/75 px-4 text-[#1B2633] backdrop-blur-md lg:hidden">
        <Link href="/admin" className="flex items-center gap-2.5">
          <BrandLogo size="sm" />
          <span className="inline-flex items-center text-sm font-semibold tracking-tight">
            RentCue
            <BetaTag variant="light" />
          </span>
          <span className="text-[11px] font-medium tracking-[0.1em] text-muted uppercase">
            Admin
          </span>
        </Link>

        <button
          type="button"
          onClick={openDrawer}
          aria-label="Open navigation menu"
          aria-expanded={mobileOpen}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#2D3E52]/15 bg-white/70 px-3 text-xs font-medium text-[#1B2633] transition-transform duration-200 hover:bg-white active:scale-95 motion-reduce:transition-none"
        >
          <Menu
            className={`h-4 w-4 transition-transform duration-200 motion-reduce:transition-none ${
              mobileOpen ? "rotate-90" : "rotate-0"
            }`}
            aria-hidden="true"
          />
          Menu
        </button>
      </header>

      {/* Mobile Slide-Over Drawer (kept mounted for smooth open & close) */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Super Admin navigation menu"
        aria-hidden={!mobileOpen}
        inert={!mobileOpen}
        className={`fixed inset-0 z-50 flex lg:hidden ${
          mobileOpen ? "pointer-events-auto" : "pointer-events-none"
        }`}
      >
        <div
          onClick={closeDrawer}
          aria-hidden="true"
          className={`fixed inset-0 bg-[#1E2B3A]/45 backdrop-blur-sm transition-opacity duration-300 ease-out motion-reduce:transition-none ${
            mobileOpen
              ? "pointer-events-auto opacity-100"
              : "pointer-events-none opacity-0"
          }`}
        />
        <aside
          className={`relative z-10 flex w-72 max-w-[85vw] flex-col shadow-2xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            mobileOpen
              ? "pointer-events-auto translate-x-0"
              : "pointer-events-none -translate-x-full"
          }`}
        >
          {navContent}
        </aside>
      </div>
    </>
  );
}
