"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Eye,
  Megaphone,
  Pin,
  Send,
  Trash2,
} from "lucide-react";
import {
  createOwnerNotificationAction,
  deleteNotificationAction,
  markNotificationReadAction,
  type UserNotificationItem,
} from "@/app/actions/notifications";
import { Spinner, SubmitButton } from "@/components/ui/Spinner";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import type {
  NotificationAudienceType,
  NotificationLevel,
} from "@/types/database";

export interface OwnerSentNotificationRow {
  id: string;
  title: string;
  body: string;
  audience_type: NotificationAudienceType;
  recipient_label: string | null;
  level: NotificationLevel;
  is_pinned: boolean;
  read_count: number;
  created_at: string;
}

export interface OwnerTenantOption {
  id: string;
  label: string;
}

interface OwnerNotificationsManagerProps {
  sentNotifications: OwnerSentNotificationRow[];
  adminAnnouncements: UserNotificationItem[];
  tenants: OwnerTenantOption[];
}

const LEVEL_BADGE: Record<NotificationLevel, string> = {
  info: "bg-[#EDF7F6] text-[#0F6D67]",
  warning: "bg-[#FFFBEB] text-[#B45309]",
  urgent: "bg-[#FEF2F2] text-[#B91C1C]",
};

export function OwnerNotificationsManager({
  sentNotifications,
  adminAnnouncements,
  tenants,
}: OwnerNotificationsManagerProps) {
  const [activeTab, setActiveTab] = useState<"sent" | "admin">("sent");
  const [audienceType, setAudienceType] = useState<"owner_tenants" | "user">(
    "owner_tenants"
  );
  const [recipientUserId, setRecipientUserId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [level, setLevel] = useState<NotificationLevel>("info");
  const [isPinned, setIsPinned] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isSubmitting, startSubmit] = useTransition();
  const [isDeleting, startDelete] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  const unreadAdminCount = adminAnnouncements.filter((a) => !a.is_read).length;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    startSubmit(async () => {
      showLoading("Sending notification…", "Delivering notice to your tenant(s)");
      try {
        const result = await createOwnerNotificationAction({
          title,
          body,
          audienceType,
          recipientUserId: audienceType === "user" ? recipientUserId : null,
          level,
          isPinned,
        });

        if (result.ok) {
          setFeedback({
            type: "success",
            text: result.message ?? "Notification sent.",
          });
          setTitle("");
          setBody("");
          setRecipientUserId("");
          setIsPinned(false);
          setActiveTab("sent");
        } else {
          setFeedback({ type: "error", text: result.error });
        }
      } finally {
        hideLoading();
      }
    });
  }

  function handleDelete(id: string) {
    setFeedback(null);
    setDeletingId(id);
    startDelete(async () => {
      const result = await deleteNotificationAction(id);
      if (result.ok) {
        setFeedback({ type: "success", text: "Notification deleted." });
      } else {
        setFeedback({ type: "error", text: result.error });
      }
      setDeletingId(null);
    });
  }

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      {/* Composer Card */}
      <section className="lg:col-span-5">
        <form
          onSubmit={handleSubmit}
          className="glass-card space-y-5 rounded-2xl border-t-2 border-t-ink p-6"
        >
          <div className="flex items-start gap-2.5">
            <Bell
              className="mt-0.5 h-4 w-4 shrink-0 text-[#4B5D6B]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div>
              <h2 className="text-base font-semibold text-ink">
                Notify Your Tenants
              </h2>
              <p className="text-xs text-muted">
                Send a notice to all of your tenants or a specific unit.
              </p>
            </div>
          </div>

          {feedback ? (
            <div
              role={feedback.type === "error" ? "alert" : "status"}
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                feedback.type === "error"
                  ? "border-status-overdue-text/25 bg-status-overdue-bg text-status-overdue-text"
                  : "border-status-paid-text/25 bg-status-paid-bg text-status-paid-text"
              }`}
            >
              {feedback.type === "error" ? (
                <AlertCircle className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="owner-notif-audience"
              className="block text-xs font-semibold text-ink"
            >
              Recipients
            </label>
            <select
              id="owner-notif-audience"
              value={audienceType}
              onChange={(e) =>
                setAudienceType(e.target.value as "owner_tenants" | "user")
              }
              className="h-11 w-full rounded-xl border border-[#CBD5DC] bg-surface px-3 text-sm text-ink focus:border-[#158A82] focus:outline-none"
            >
              <option value="owner_tenants">All My Tenants</option>
              <option value="user">Specific Tenant / Unit</option>
            </select>
          </div>

          {audienceType === "user" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="owner-notif-tenant"
                className="block text-xs font-semibold text-ink"
              >
                Select Tenant / Unit
              </label>
              <select
                id="owner-notif-tenant"
                required
                value={recipientUserId}
                onChange={(e) => setRecipientUserId(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#CBD5DC] bg-surface px-3 text-sm text-ink focus:border-[#158A82] focus:outline-none"
              >
                <option value="">Choose a tenant…</option>
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="owner-notif-title"
              className="block text-xs font-semibold text-ink"
            >
              Title
            </label>
            <input
              id="owner-notif-title"
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Water Interruption Tomorrow 9AM–12PM"
              className="h-11 w-full rounded-xl border border-[#CBD5DC] bg-surface px-3.5 text-sm text-ink placeholder:text-muted/70 focus:border-[#158A82] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="owner-notif-body"
              className="block text-xs font-semibold text-ink"
            >
              Message
            </label>
            <textarea
              id="owner-notif-body"
              required
              rows={4}
              maxLength={2000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share details with your tenant(s)…"
              className="w-full rounded-xl border border-[#CBD5DC] bg-surface p-3 text-sm text-ink placeholder:text-muted/70 focus:border-[#158A82] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="owner-notif-level"
                className="block text-xs font-semibold text-ink"
              >
                Priority Level
              </label>
              <select
                id="owner-notif-level"
                value={level}
                onChange={(e) => setLevel(e.target.value as NotificationLevel)}
                className="h-10 w-full rounded-xl border border-[#CBD5DC] bg-surface px-3 text-xs font-medium text-ink focus:border-[#158A82] focus:outline-none"
              >
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div className="flex items-end">
              <label className="flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#CBD5DC] bg-surface px-3 text-xs font-medium text-ink">
                <span className="inline-flex items-center gap-1.5">
                  <Pin className="h-3.5 w-3.5 text-[#158A82]" />
                  Pin banner
                </span>
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="h-4 w-4 accent-[#158A82]"
                />
              </label>
            </div>
          </div>

          <SubmitButton
            loading={isSubmitting}
            loadingText="Sending…"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#158A82] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0F6D67] disabled:opacity-60"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            Send Notification
          </SubmitButton>
        </form>
      </section>

      {/* Sent History + From RentCue Admin Tabs */}
      <section className="lg:col-span-7">
        <div className="glass-card overflow-hidden rounded-2xl border-t-2 border-t-ink">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
            <div
              role="tablist"
              aria-label="Notification history tabs"
              className="inline-flex gap-1.5 rounded-xl border border-border bg-white/80 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "sent"}
                onClick={() => setActiveTab("sent")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === "sent"
                    ? "bg-[#1E2B3A] text-[#FFFFFF]"
                    : "text-muted hover:bg-canvas hover:text-ink"
                }`}
              >
                Sent to Tenants
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                    activeTab === "sent"
                      ? "bg-white/15 text-[#FFFFFF]"
                      : "bg-border/60 text-ink"
                  }`}
                >
                  {sentNotifications.length}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "admin"}
                onClick={() => setActiveTab("admin")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === "admin"
                    ? "bg-[#1E2B3A] text-[#FFFFFF]"
                    : "text-muted hover:bg-canvas hover:text-ink"
                }`}
              >
                From RentCue Admin
                {unreadAdminCount > 0 ? (
                  <span className="rounded-full bg-[#158A82] px-1.5 py-0.5 font-mono text-[10px] text-white tabular-nums">
                    {unreadAdminCount}
                  </span>
                ) : (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                      activeTab === "admin"
                        ? "bg-white/15 text-[#FFFFFF]"
                        : "bg-border/60 text-ink"
                    }`}
                  >
                    {adminAnnouncements.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {activeTab === "sent" ? (
            sentNotifications.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Bell
                  className="mx-auto h-8 w-8 text-muted/50"
                  aria-hidden="true"
                />
                <p className="mt-3 text-sm font-semibold text-ink">
                  No tenant notifications sent yet
                </p>
                <p className="mt-1 text-xs text-muted">
                  Send your first notice to keep tenants updated on billing or
                  building schedules.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {sentNotifications.map((item) => {
                  const rowDeleting = isDeleting && deletingId === item.id;
                  return (
                    <div key={item.id} className="p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${LEVEL_BADGE[item.level]}`}
                            >
                              {item.level}
                            </span>
                            <span className="rounded-full bg-[#0F6D67] px-2 py-0.5 font-mono text-[10px] font-medium text-white">
                              {item.audience_type === "user" &&
                              item.recipient_label
                                ? item.recipient_label
                                : "All My Tenants"}
                            </span>
                            {item.is_pinned ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#158A82]/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#158A82]">
                                <Pin className="h-2.5 w-2.5" />
                                Pinned
                              </span>
                            ) : null}
                          </div>

                          <h3 className="mt-2 text-sm font-semibold text-ink">
                            {item.title}
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-muted">
                            {item.body}
                          </p>

                          <div className="mt-3 flex flex-wrap items-center gap-4 font-mono text-[11px] text-muted tabular-nums">
                            <span>
                              {new Date(item.created_at).toLocaleString("en-PH")}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              {item.read_count} read
                              {item.read_count === 1 ? "" : "s"}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={rowDeleting}
                          aria-busy={rowDeleting || undefined}
                          onClick={() => handleDelete(item.id)}
                          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-status-overdue-text/25 bg-status-overdue-bg px-2.5 text-[11px] font-semibold text-status-overdue-text transition-colors hover:bg-status-overdue-text hover:text-white disabled:opacity-60"
                        >
                          {rowDeleting ? (
                            <Spinner className="h-3.5 w-3.5" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          {rowDeleting ? "Deleting…" : "Delete"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : adminAnnouncements.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <Megaphone
                className="mx-auto h-8 w-8 text-muted/50"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-semibold text-ink">
                No platform announcements yet
              </p>
              <p className="mt-1 text-xs text-muted">
                Notices from RentCue platform administrators will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {adminAnnouncements.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    if (!item.is_read) {
                      void markNotificationReadAction(item.id);
                    }
                  }}
                  className={`p-5 transition-colors ${
                    item.is_read ? "" : "bg-[#158A82]/[0.04]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${LEVEL_BADGE[item.level]}`}
                      >
                        {item.level}
                      </span>
                      <span className="rounded-full bg-[#1E2B3A] px-2 py-0.5 font-mono text-[10px] font-medium text-[#FFFFFF]">
                        RentCue Admin
                      </span>
                      {!item.is_read ? (
                        <span className="rounded-full bg-[#158A82] px-2 py-0.5 font-mono text-[9px] font-semibold text-white uppercase">
                          New
                        </span>
                      ) : null}
                    </div>
                    <span className="font-mono text-[11px] text-muted tabular-nums">
                      {new Date(item.created_at).toLocaleString("en-PH")}
                    </span>
                  </div>

                  <h3 className="mt-2 text-sm font-semibold text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
