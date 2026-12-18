"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Info, Megaphone, X } from "lucide-react";
import {
  markNotificationReadAction,
  type UserNotificationItem,
} from "@/app/actions/notifications";

interface PinnedNotificationBannerProps {
  pinnedNotifications: UserNotificationItem[];
}

const LEVEL_STYLES: Record<
  UserNotificationItem["level"],
  { wrapper: string; icon: typeof Info; badge: string }
> = {
  info: {
    wrapper: "border-[#0F6D67]/25 bg-[#EDF7F6]/90 text-[#1B2633]",
    icon: Info,
    badge: "bg-[#0F6D67] text-white",
  },
  warning: {
    wrapper: "border-[#B45309]/30 bg-[#FFFBEB]/95 text-[#1B2633]",
    icon: AlertTriangle,
    badge: "bg-[#B45309] text-white",
  },
  urgent: {
    wrapper: "border-[#158A82]/35 bg-[#FEF2F2]/95 text-[#1B2633]",
    icon: Megaphone,
    badge: "bg-[#158A82] text-white",
  },
};

export function PinnedNotificationBanner({
  pinnedNotifications,
}: PinnedNotificationBannerProps) {
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [, startTransition] = useTransition();

  const visible = pinnedNotifications.filter(
    (n) => !n.is_read && !dismissedIds.has(n.id)
  );

  if (visible.length === 0) return null;

  const active = visible[0];
  const style = LEVEL_STYLES[active.level];
  const Icon = style.icon;

  function handleDismiss(id: string) {
    setDismissedIds((prev) => new Set(prev).add(id));
    startTransition(async () => {
      await markNotificationReadAction(id);
    });
  }

  return (
    <div
      role="status"
      className={`mb-5 flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs shadow-sm backdrop-blur-md print:hidden ${style.wrapper}`}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <span
          className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${style.badge}`}
        >
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-semibold tracking-wider uppercase opacity-75">
              {active.sender_role === "admin"
                ? "RentCue Announcement"
                : "Notice from Property Owner"}
            </span>
            <span className="font-semibold text-ink">{active.title}</span>
          </div>
          <p className="mt-0.5 leading-relaxed text-[#1B2633]/80">
            {active.body}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => handleDismiss(active.id)}
        aria-label="Dismiss announcement"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#1B2633]/60 transition-colors hover:bg-black/5 hover:text-[#1B2633]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
