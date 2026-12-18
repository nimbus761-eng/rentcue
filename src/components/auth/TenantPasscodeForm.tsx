"use client";

import { useState, useTransition } from "react";
import { AlertCircle, ArrowRight, Eye, EyeOff } from "lucide-react";
import { SubmitButton } from "@/components/ui/Spinner";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import { tenantPasscodeLoginAction } from "@/app/actions/auth";

interface TenantPasscodeFormProps {
  initialError?: string | null;
}

export function TenantPasscodeForm({
  initialError = null,
}: TenantPasscodeFormProps) {
  const [showPasscode, setShowPasscode] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      showLoading("Signing in…", "Opening your tenant billing portal");
      try {
        const result = await tenantPasscodeLoginAction(formData);
        if (result?.error) {
          setError(result.error);
        }
      } finally {
        hideLoading();
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-status-overdue-text/20 bg-status-overdue-bg px-3.5 py-3 text-sm break-words text-status-overdue-text"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1">{error}</span>
        </div>
      ) : null}

      <div className="space-y-2">
        <label
          htmlFor="tenant-access-password"
          className="block text-xs font-semibold text-ink"
        >
          Access Password
        </label>
        <div className="relative">
          <input
            id="tenant-access-password"
            name="passcode"
            type={showPasscode ? "text" : "password"}
            autoComplete="current-password"
            autoFocus
            required
            disabled={isPending}
            placeholder="Enter your access password"
            className="h-12 w-full rounded-xl border border-[#CBD5DC] bg-surface pr-12 pl-3.5 font-mono text-base text-ink placeholder:font-sans placeholder:text-muted/60 transition-all focus:border-[#158A82] focus:ring-2 focus:ring-[#158A82]/15 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
          />
          <button
            type="button"
            onClick={() => setShowPasscode((prev) => !prev)}
            disabled={isPending}
            aria-label={
              showPasscode ? "Hide access password" : "Show access password"
            }
            aria-pressed={showPasscode}
            className="absolute top-1/2 right-0.5 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-lg text-muted transition-colors hover:bg-canvas hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50"
          >
            {showPasscode ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <SubmitButton
        loading={isPending}
        loadingText="Signing in…"
        className="inline-flex h-12 min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#158A82] px-5 text-base font-semibold text-white shadow-sm transition-colors hover:bg-[#0F6D67] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-70 sm:text-sm"
      >
        Continue
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </SubmitButton>
    </form>
  );
}
