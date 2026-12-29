"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  X,
} from "lucide-react";
import { updateOwnPasswordAction } from "@/app/actions/auth";

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
}

export function ChangePasswordModal({
  open,
  onClose,
}: ChangePasswordModalProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isPending, startTransition] = useTransition();

  function closeModal() {
    if (isPending) return;
    setNewPassword("");
    setConfirmPassword("");
    setShowNew(false);
    setShowConfirm(false);
    setError(null);
    setSuccess(false);
    onClose();
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    const formData = new FormData();
    formData.set("newPassword", newPassword);
    formData.set("confirmPassword", confirmPassword);

    startTransition(async () => {
      const result = await updateOwnPasswordAction(formData);
      if ("error" in result) {
        setError(result.error);
        return;
      }

      setSuccess(true);
      setNewPassword("");
      setConfirmPassword("");
    });
  }

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
    >
          <div className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto scroll-smooth rounded-xl border border-border bg-surface shadow-lg">
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-border bg-surface px-4 py-4 sm:px-6">
              <div>
                <p className="eyebrow">
                  Account Security
                </p>
                <h2
                  id="change-password-title"
                  className="mt-0.5 text-base font-semibold text-ink"
                >
                  Change Password
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  Replace your temporary or current password with a personal
                  password (minimum 8 characters).
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={isPending}
                aria-label="Close change password modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-canvas text-muted hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 px-4 py-4 sm:px-6 sm:py-5">
              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-status-overdue-text/20 bg-status-overdue-bg px-3.5 py-2.5 text-xs text-status-overdue-text"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{error}</span>
                </div>
              ) : null}

              {success ? (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-status-paid-text/25 bg-status-paid-bg px-3.5 py-2.5 text-xs text-status-paid-text"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Your password has been updated. Use your new password the
                    next time you sign in.
                  </span>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label
                  htmlFor="portal-new-password"
                  className="block text-xs font-medium text-ink"
                >
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="portal-new-password"
                    name="newPassword"
                    type={showNew ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    disabled={isPending}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="h-10 w-full rounded-lg border border-border bg-canvas/40 pr-10 pl-3 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:bg-surface focus:ring-1 focus:ring-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((prev) => !prev)}
                    aria-label={showNew ? "Hide new password" : "Show new password"}
                    className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-canvas hover:text-ink"
                  >
                    {showNew ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="portal-confirm-password"
                  className="block text-xs font-medium text-ink"
                >
                  Confirm New Password
                </label>
                <div className="relative">
                  <input
                    id="portal-confirm-password"
                    name="confirmPassword"
                    type={showConfirm ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    disabled={isPending}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="h-10 w-full rounded-lg border border-border bg-canvas/40 pr-10 pl-3 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:bg-surface focus:ring-1 focus:ring-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    aria-label={
                      showConfirm
                        ? "Hide confirm password"
                        : "Show confirm password"
                    }
                    className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-canvas hover:text-ink"
                  >
                    {showConfirm ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={isPending}
                  className="h-9 rounded-lg border border-border bg-canvas px-4 text-xs font-medium text-ink hover:border-ink/30"
                >
                  {success ? "Done" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-4 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
                >
                  {isPending ? (
                    <>
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                      Updating...
                    </>
                  ) : (
                    "Update Password"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
  );
}

export function ChangePasswordButton() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DDE5E8] bg-[#F4F7F8] px-3 text-xs font-medium text-[#1B2633] transition-colors hover:border-[#1E2B3A]/35 hover:text-[#158A82] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158A82]"
      >
        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Change Password</span>
      </button>

      <ChangePasswordModal open={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}
