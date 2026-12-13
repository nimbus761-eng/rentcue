"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  Menu,
  Receipt,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

const NAV_ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutGrid, exact: true },
  {
    href: "/admin/billing",
    label: "Billing & Meters",
    icon: Receipt,
    exact: false,
  },
  {
    href: "/admin/rentees",
    label: "Units & Rentees",
    icon: Users,
    exact: false,
  },
] as const;

interface AdminSidebarProps {
  footerSlot: ReactNode;
}

export function AdminSidebar({ footerSlot }: AdminSidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navContent = (
    <div className="flex h-full flex-col bg-[#16211E] text-[#F7F5F0]">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-[#F7F5F0]/10 px-5 py-5">
        <Link
          href="/admin"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3"
        >
          <BrandLogo size="md" variant="dark" />
          <div className="leading-tight">
            <span className="font-display block text-xl leading-none text-[#F7F5F0]">
              RentCue
            </span>
            <span className="mt-1 inline-block text-[10px] font-medium tracking-[0.14em] text-[#F7F5F0]/55 uppercase">
              Admin console
            </span>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#F7F5F0]/15 text-[#F7F5F0]/75 hover:bg-[#F7F5F0]/10 hover:text-[#F7F5F0] lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav
        aria-label="Admin navigation"
        className="flex-1 space-y-1 overflow-y-auto scroll-smooth px-3 py-5"
      >
        <p className="px-3 pb-2 text-[10px] font-semibold tracking-[0.14em] text-[#F7F5F0]/40 uppercase">
          Workspace
        </p>

        {NAV_ITEMS.map(({ href, label, icon: Icon, exact }) => {
          const isActive = exact
            ? pathname === href
            : pathname === href || pathname.startsWith(`${href}/`);

          return (
            <Link
              key={href}
              href={href}
              onClick={() => setMobileOpen(false)}
              aria-current={isActive ? "page" : undefined}
              className={`group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-[#F7F5F0]/10 text-[#F7F5F0]"
                  : "text-[#F7F5F0]/70 hover:bg-[#F7F5F0]/6 hover:text-[#F7F5F0]"
              }`}
            >
              {isActive ? (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 bottom-1.5 left-0 w-1 rounded-r bg-[#C6532D]"
                />
              ) : null}
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive
                    ? "text-[#C6532D]"
                    : "text-[#F7F5F0]/55 group-hover:text-[#F7F5F0]/85"
                }`}
                aria-hidden="true"
              />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Sidebar Footer (Power Rate Pill + Sign Out) */}
      <div className="border-t border-[#F7F5F0]/10 p-4">{footerSlot}</div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-[#16211E]">
        {navContent}
      </aside>

      {/* Mobile Top Bar (Frosted Glass) */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#16211E]/10 bg-white/75 px-4 text-[#16211E] backdrop-blur-md lg:hidden">
        <Link href="/admin" className="flex items-center gap-2.5">
          <BrandLogo size="sm" />
          <span className="text-sm font-semibold tracking-tight">RentCue</span>
          <span className="rounded border border-[#16211E]/15 bg-white/70 px-1.5 py-0.5 font-mono text-[9px] tracking-wider text-muted uppercase">
            Admin
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={mobileOpen}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#16211E]/15 bg-white/70 px-3 text-xs font-medium text-[#16211E] hover:bg-white"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
          Menu
        </button>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#16211E]/60 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col shadow-2xl">
            {navContent}
          </div>
        </div>
      ) : null}
    </>
  );
}
