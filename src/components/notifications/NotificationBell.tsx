"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Bell, CheckCheck, X } from "lucide-react";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
  type UserNotificationItem,
} from "@/app/actions/notifications";
import { Spinner } from "@/components/ui/Spinner";

interface NotificationBellProps {
  initialNotifications: UserNotificationItem[];
  viewAllHref?: string;
}

const LEVEL_DOT: Record<UserNotificationItem["level"], string> = {
  info: "bg-[#0F6D67]",
  warning: "bg-[#B45309]",
  urgent: "bg-[#158A82]",
};

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60_000) return "Just now";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return isoDate.slice(0, 10);
}

export function NotificationBell({
  initialNotifications,
  viewAllHref,
}: NotificationBellProps) {
  const [optimisticReadIds, setOptimisticReadIds] = useState<Set<string>>(
    () => new Set()
  );
  const [open, setOpen] = useState(false);
  const [markingAll, startMarkAll] = useTransition();
  const containerRef = useRef<HTMLDivElement>(null);

  const items = initialNotifications.map((item) =>
    optimisticReadIds.has(item.id) ? { ...item, is_read: true } : item
  );

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  const unreadCount = items.filter((n) => !n.is_read).length;

  function handleMarkRead(id: string) {
    setOptimisticReadIds((prev) => new Set(prev).add(id));
    void markNotificationReadAction(id);
  }

  function handleMarkAllRead() {
    if (unreadCount === 0) return;
    setOptimisticReadIds(new Set(items.map((item) => item.id)));
    startMarkAll(async () => {
      await markAllNotificationsReadAction();
    });
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-canvas text-ink transition-all duration-200 hover:border-accent/40 hover:text-accent active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="absolute -top-1.5 -right-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#158A82] px-1 font-mono text-[10px] font-bold text-white tabular-nums shadow-sm">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>

      {/* Mobile backdrop (kept mounted for smooth fade) */}
      <div
        onClick={() => setOpen(false)}
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-[#1E2B3A]/35 backdrop-blur-[2px] transition-opacity duration-200 ease-out motion-reduce:transition-none sm:hidden ${
          open
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      />

      {/* Notification Popover / Mobile Sheet (kept mounted for smooth scale + fade + slide) */}
      <div
        role="dialog"
        aria-label="Notifications feed"
        aria-hidden={!open}
        inert={!open}
        className={`glass-card fixed inset-x-3 top-16 z-50 flex max-h-[75dvh] max-w-[calc(100vw-1.5rem)] origin-top-right flex-col overflow-hidden rounded-2xl border border-[#DDE5E8] shadow-[0_24px_60px_-15px_rgba(27,38,51,0.22)] transition-all duration-200 ease-out motion-reduce:transition-none sm:absolute sm:inset-x-auto sm:top-11 sm:right-0 sm:w-[380px] sm:max-w-[calc(100vw-2rem)] ${
          open
            ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
            : "pointer-events-none -translate-y-1.5 scale-95 opacity-0"
        }`}
      >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-border bg-white/80 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-ink">
                  Notifications
                </span>
                {unreadCount > 0 ? (
                  <span className="rounded-full bg-[#158A82]/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#158A82] tabular-nums">
                    {unreadCount} new
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-1.5">
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    disabled={markingAll}
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-[#0F6D67] transition-colors hover:bg-[#0F6D67]/10 disabled:opacity-60"
                  >
                    {markingAll ? (
                      <Spinner className="h-3 w-3" />
                    ) : (
                      <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Mark all read
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close notifications"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-canvas hover:text-ink sm:hidden"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Feed */}
            <div className="flex-1 divide-y divide-border overflow-y-auto scroll-smooth bg-white/75">
              {items.length === 0 ? (
                <div className="px-6 py-10 text-center">
                  <Bell
                    className="mx-auto h-7 w-7 text-muted/45"
                    aria-hidden="true"
                  />
                  <p className="mt-2.5 text-xs font-semibold text-ink">
                    You’re all caught up
                  </p>
                  <p className="mt-1 text-[11px] text-muted">
                    Announcements and notices will appear here.
                  </p>
                </div>
              ) : (
                items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (!item.is_read) handleMarkRead(item.id);
                    }}
                    className={`block w-full px-4 py-3.5 text-left transition-colors hover:bg-canvas/70 ${
                      item.is_read ? "bg-transparent" : "bg-[#158A82]/[0.05]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${LEVEL_DOT[item.level]}`}
                          aria-hidden="true"
                        />
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider uppercase ${
                            item.sender_role === "admin"
                              ? "bg-[#1E2B3A] text-[#FFFFFF]"
                              : "bg-[#0F6D67] text-white"
                          }`}
                        >
                          {item.sender_role === "admin"
                            ? "RentCue Admin"
                            : "Property Owner"}
                        </span>
                        {!item.is_read ? (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#158A82]" />
                        ) : null}
                      </div>

                      <span className="font-mono text-[10px] text-muted tabular-nums">
                        {formatRelativeTime(item.created_at)}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs font-semibold text-ink">
                      {item.title}
                    </p>
                    <p className="mt-0.5 line-clamp-3 text-xs leading-relaxed text-muted">
                      {item.body}
                    </p>
                  </button>
                ))
              )}
            </div>

            {viewAllHref ? (
              <div className="border-t border-border bg-white/90 px-4 py-2.5 text-center">
                <Link
                  href={viewAllHref}
                  onClick={() => setOpen(false)}
                  className="text-xs font-semibold text-[#158A82] hover:underline"
                >
                  View all notifications →
                </Link>
              </div>
            ) : null}
          </div>
    </div>
  );
}
