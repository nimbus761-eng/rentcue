"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Send, X } from "lucide-react";
import { createSupportTicketAction } from "@/app/actions/support";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import { Spinner } from "@/components/ui/Spinner";
import type { SupportTicketCategory } from "@/types/database";
import { CATEGORY_LABELS } from "./types";

interface NewTicketModalProps {
  open: boolean;
  onClose: () => void;
  creatorRole: "tenant" | "owner";
  hasOwner: boolean;
  onCreated?: (ticketId: string) => void;
}

export function NewTicketModal({
  open,
  onClose,
  creatorRole,
  hasOwner,
  onCreated,
}: NewTicketModalProps) {
  const [targetRole, setTargetRole] = useState<"owner" | "admin">(
    creatorRole === "tenant" && hasOwner ? "owner" : "admin"
  );
  const [category, setCategory] = useState<SupportTicketCategory>(
    creatorRole === "tenant" ? "billing" : "account"
  );
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  if (!open) return null;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      showLoading("Submitting ticket…", "Creating your support request");
      try {
        const res = await createSupportTicketAction({
          targetRole: creatorRole === "owner" ? "admin" : targetRole,
          category,
          subject,
          message,
        });

        if (!res.ok) {
          setError(res.error);
          return;
        }

        setSubject("");
        setMessage("");
        onClose();
        if (res.data?.id) {
          onCreated?.(res.data.id);
        }
      } finally {
        hideLoading();
      }
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-ticket-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E2B3A]/45 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto scroll-smooth rounded-2xl border border-[#DDE5E8] bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-[#DDE5E8] px-5 py-4">
          <div>
            <p className="text-[11px] font-medium tracking-[0.12em] text-[#6B7D8C] uppercase">
              Help &amp; Support
            </p>
            <h2
              id="new-ticket-title"
              className="mt-0.5 text-base font-semibold text-[#1B2633]"
            >
              Open a Support Ticket
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7D8C] hover:bg-[#F4F7F8] hover:text-[#1B2633]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-status-overdue-text/20 bg-status-overdue-bg px-3.5 py-2.5 text-xs text-status-overdue-text"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {/* Target Selector */}
          {creatorRole === "tenant" ? (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#1B2633]">
                Who should help?
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!hasOwner}
                  onClick={() => setTargetRole("owner")}
                  className={`rounded-xl border p-3 text-left transition-colors disabled:opacity-50 ${
                    targetRole === "owner"
                      ? "border-[#158A82] bg-[#EDF7F6]"
                      : "border-[#DDE5E8] bg-white hover:bg-[#F4F7F8]"
                  }`}
                >
                  <p className="text-xs font-semibold text-[#1B2633]">
                    Property Owner
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6B7D8C]">
                    Rent, unit, electricity meter, payments
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setTargetRole("admin")}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    targetRole === "admin"
                      ? "border-[#158A82] bg-[#EDF7F6]"
                      : "border-[#DDE5E8] bg-white hover:bg-[#F4F7F8]"
                  }`}
                >
                  <p className="text-xs font-semibold text-[#1B2633]">
                    Platform Support
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6B7D8C]">
                    Account, bugs, app issues
                  </p>
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#DDE5E8] bg-[#F4F7F8] px-3.5 py-2.5 text-xs">
              <span className="text-[#6B7D8C]">Directed to: </span>
              <span className="font-semibold text-[#1B2633]">
                Platform Support (RentCue Admin)
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="support-category"
              className="block text-xs font-semibold text-[#1B2633]"
            >
              Category
            </label>
            <select
              id="support-category"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as SupportTicketCategory)
              }
              className="h-10 w-full rounded-xl border border-[#DDE5E8] bg-white px-3 text-xs font-medium text-[#1B2633] focus:border-[#158A82] focus:outline-none"
            >
              {(Object.keys(CATEGORY_LABELS) as SupportTicketCategory[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {CATEGORY_LABELS[key]}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="support-subject"
              className="block text-xs font-semibold text-[#1B2633]"
            >
              Subject
            </label>
            <input
              id="support-subject"
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of your question or issue"
              className="h-10 w-full rounded-xl border border-[#DDE5E8] bg-white px-3.5 text-sm text-[#1B2633] placeholder:text-[#6B7D8C] focus:border-[#158A82] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="support-message"
              className="block text-xs font-semibold text-[#1B2633]"
            >
              Message
            </label>
            <textarea
              id="support-message"
              rows={4}
              required
              minLength={5}
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe the details so we can help quickly…"
              className="w-full rounded-xl border border-[#DDE5E8] bg-white p-3 text-sm text-[#1B2633] placeholder:text-[#6B7D8C] focus:border-[#158A82] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-xl border border-[#DDE5E8] px-4 text-xs font-semibold text-[#4B5D6B] hover:bg-[#F4F7F8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#158A82] px-4 text-xs font-semibold text-white hover:bg-[#0F6D67] disabled:opacity-60"
            >
              {isPending ? (
                <Spinner className="h-3.5 w-3.5" />
              ) : (
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isPending ? "Submitting…" : "Submit Ticket"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
