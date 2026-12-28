"use client";

import { useState, useTransition } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, Send } from "lucide-react";
import {
  replySupportTicketAction,
  updateSupportTicketPriorityAction,
  updateSupportTicketStatusAction,
} from "@/app/actions/support";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import { Spinner } from "@/components/ui/Spinner";
import type {
  SupportTicketPriority,
  SupportTicketStatus,
  UserRole,
} from "@/types/database";
import {
  CATEGORY_LABELS,
  STATUS_STYLES,
  formatManilaTimestamp,
  type SupportTicketView,
} from "./types";

interface TicketThreadProps {
  ticket: SupportTicketView;
  currentUserId: string;
  viewerRole: UserRole;
  canManageStatus: boolean;
  readOnly?: boolean;
  onBack?: () => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  tenant: "Tenant",
  owner: "Owner",
  admin: "Support",
};

export function TicketThread({
  ticket,
  currentUserId,
  viewerRole,
  canManageStatus,
  readOnly = false,
  onBack,
}: TicketThreadProps) {
  const [replyText, setReplyText] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isReplying, startReply] = useTransition();
  const [isUpdatingStatus, startStatus] = useTransition();
  const [isUpdatingPriority, startPriority] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  const statusStyle = STATUS_STYLES[ticket.status];
  const allowResponderControls = canManageStatus && !readOnly;
  const canManagePriority =
    allowResponderControls &&
    ((viewerRole === "admin" && ticket.targetRole === "admin") ||
      (viewerRole === "owner" &&
        ticket.targetRole === "owner" &&
        ticket.ownerId === currentUserId));

  function handleReply(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!replyText.trim() || readOnly) return;
    setFeedback(null);

    startReply(async () => {
      showLoading("Sending reply…", `Updating ${ticket.ticketNumber}`);
      try {
        const res = await replySupportTicketAction(ticket.id, replyText);
        if (!res.ok) {
          setFeedback({ type: "error", text: res.error });
        } else {
          setReplyText("");
        }
      } finally {
        hideLoading();
      }
    });
  }

  function handleStatusChange(nextStatus: SupportTicketStatus) {
    if (nextStatus === ticket.status) return;
    setFeedback(null);

    startStatus(async () => {
      showLoading("Updating status…", `Updating ${ticket.ticketNumber}`);
      try {
        const res = await updateSupportTicketStatusAction(
          ticket.id,
          nextStatus
        );
        if (!res.ok) {
          setFeedback({ type: "error", text: res.error });
        } else {
          setFeedback({
            type: "success",
            text: res.message ?? "Ticket status updated.",
          });
        }
      } finally {
        hideLoading();
      }
    });
  }

  function handlePriorityChange(nextPriority: SupportTicketPriority) {
    if (nextPriority === ticket.priority) return;
    setFeedback(null);

    startPriority(async () => {
      showLoading("Updating priority…", `Updating ${ticket.ticketNumber}`);
      try {
        const res = await updateSupportTicketPriorityAction(
          ticket.id,
          nextPriority
        );
        if (!res.ok) {
          setFeedback({ type: "error", text: res.error });
        } else {
          setFeedback({
            type: "success",
            text: res.message ?? "Ticket priority updated.",
          });
        }
      } finally {
        hideLoading();
      }
    });
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#DDE5E8] bg-white">
      {/* Header */}
      <div className="border-b border-[#DDE5E8] px-5 py-4">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5D6B] hover:text-[#1B2633] lg:hidden"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to tickets
          </button>
        ) : null}

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[#1B2633] tabular-nums">
                {ticket.ticketNumber}
              </span>
              <span
                className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${statusStyle.className}`}
              >
                {statusStyle.label}
              </span>
              {ticket.priority === "urgent" ? (
                <span className="rounded bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-medium text-[#B91C1C]">
                  Urgent
                </span>
              ) : null}
              <span className="text-xs text-[#6B7D8C]">
                · {CATEGORY_LABELS[ticket.category]}
              </span>
            </div>

            <h2 className="mt-1.5 text-base font-semibold text-[#1B2633]">
              {ticket.subject}
            </h2>
            <p className="mt-0.5 text-xs text-[#6B7D8C]">
              Opened by {ticket.creatorName}
              {ticket.creatorUnitCode ? ` (${ticket.creatorUnitCode})` : ""} ·{" "}
              {formatManilaTimestamp(ticket.createdAt)}
            </p>
          </div>

          {/* Triage & Status Controls (Responders Only) */}
          {allowResponderControls ? (
            <div className="flex flex-wrap items-center gap-2">
              {canManagePriority ? (
                <select
                  aria-label="Update ticket priority"
                  disabled={isUpdatingPriority}
                  value={ticket.priority}
                  onChange={(e) =>
                    handlePriorityChange(
                      e.target.value as SupportTicketPriority
                    )
                  }
                  className="h-9 rounded-lg border border-[#DDE5E8] bg-[#F4F7F8] px-2.5 text-xs font-medium text-[#1B2633] focus:border-[#158A82] focus:outline-none disabled:opacity-60"
                >
                  <option value="normal">Priority: Normal</option>
                  <option value="urgent">Priority: Urgent</option>
                </select>
              ) : null}

              <select
                aria-label="Update ticket status"
                disabled={isUpdatingStatus}
                value={ticket.status}
                onChange={(e) =>
                  handleStatusChange(e.target.value as SupportTicketStatus)
                }
                className="h-9 rounded-lg border border-[#DDE5E8] bg-[#F4F7F8] px-2.5 text-xs font-medium text-[#1B2633] focus:border-[#158A82] focus:outline-none disabled:opacity-60"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          ) : null}
        </div>
      </div>

      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-center gap-2 border-b px-5 py-2.5 text-xs ${
            feedback.type === "error"
              ? "border-status-overdue-text/20 bg-status-overdue-bg text-status-overdue-text"
              : "border-status-paid-text/20 bg-status-paid-bg text-status-paid-text"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      {/* Messages List */}
      <div className="flex-1 space-y-3 overflow-y-auto scroll-smooth bg-[#F4F7F8]/55 p-5">
        {ticket.messages.map((msg) => {
          const isOwn = msg.senderId === currentUserId;
          return (
            <article
              key={msg.id}
              className={`rounded-xl border p-4 text-xs ${
                isOwn
                  ? "border-[#158A82]/25 border-l-[3px] border-l-[#158A82] bg-[#EDF7F6]/60"
                  : "border-[#DDE5E8] bg-white"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#1B2633]">
                    {msg.senderName}
                  </span>
                  <span className="text-[11px] font-medium text-[#6B7D8C]">
                    {ROLE_LABELS[msg.senderRole]}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-[#6B7D8C] tabular-nums">
                  {formatManilaTimestamp(msg.createdAt)}
                </span>
              </div>

              <p className="mt-2 whitespace-pre-wrap leading-relaxed text-[#1B2633]">
                {msg.body}
              </p>
            </article>
          );
        })}
      </div>

      {/* Reply Composer */}
      {readOnly ? (
        <div className="border-t border-[#DDE5E8] bg-[#F4F7F8] px-5 py-3 text-xs text-[#6B7D8C]">
          Read-only view of an owner-managed tenant ticket.
        </div>
      ) : ticket.status === "closed" ? (
        <div className="border-t border-[#DDE5E8] bg-[#F4F7F8] px-5 py-3.5 text-xs text-[#4B5D6B]">
          This ticket is closed.{" "}
          {allowResponderControls ? (
            <button
              type="button"
              disabled={isUpdatingStatus}
              onClick={() => handleStatusChange("open")}
              className="font-semibold text-[#158A82] underline underline-offset-4 hover:text-[#0F6D67]"
            >
              Reopen ticket
            </button>
          ) : (
            "Open a new ticket if you need further assistance."
          )}
        </div>
      ) : (
        <form
          onSubmit={handleReply}
          className="border-t border-[#DDE5E8] bg-white p-4"
        >
          <textarea
            rows={3}
            required
            maxLength={2000}
            disabled={isReplying}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Write your reply…"
            className="w-full rounded-xl border border-[#DDE5E8] bg-[#F4F7F8]/50 p-3 text-xs text-[#1B2633] placeholder:text-[#6B7D8C] focus:border-[#158A82] focus:bg-white focus:outline-none disabled:opacity-60"
          />
          <div className="mt-2.5 flex items-center justify-end">
            <button
              type="submit"
              disabled={isReplying || !replyText.trim()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#158A82] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0F6D67] disabled:opacity-60"
            >
              {isReplying ? (
                <Spinner className="h-3.5 w-3.5" />
              ) : (
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isReplying ? "Sending…" : "Send Reply"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
