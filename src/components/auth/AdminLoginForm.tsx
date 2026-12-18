"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { SubmitButton } from "@/components/ui/Spinner";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import { adminLoginAction } from "@/app/actions/auth";

interface AdminLoginFormProps {
  initialError?: string | null;
}

export function AdminLoginForm({ initialError = null }: AdminLoginFormProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      showLoading("Signing in…", "Verifying administrator credentials");
      try {
        const result = await adminLoginAction(formData);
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

      <div className="space-y-1.5">
        <label
          htmlFor="admin-email"
          className="block text-xs font-semibold text-ink"
        >
          Admin Email
        </label>
        <div className="relative">
          <Mail
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            id="admin-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoFocus
            required
            disabled={isPending}
            placeholder="admin@property.com"
            className="h-12 w-full rounded-xl border border-[#CBD5DC] bg-surface pr-3.5 pl-10 text-base text-ink placeholder:text-muted/70 transition-all focus:border-[#158A82] focus:ring-2 focus:ring-[#158A82]/15 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="admin-password"
          className="block text-xs font-semibold text-ink"
        >
          Password
        </label>
        <div className="relative">
          <Lock
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            id="admin-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            disabled={isPending}
            placeholder="Enter your admin password"
            className="h-12 w-full rounded-xl border border-[#CBD5DC] bg-surface pr-12 pl-10 text-base text-ink placeholder:text-muted/70 transition-all focus:border-[#158A82] focus:ring-2 focus:ring-[#158A82]/15 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            disabled={isPending}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute top-1/2 right-0.5 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-lg text-muted transition-colors hover:bg-canvas hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50"
          >
            {showPassword ? (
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
        className="inline-flex h-12 min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#158A82] px-4 text-base font-semibold text-white shadow-sm transition-colors hover:bg-[#0F6D67] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-70 sm:text-sm"
      >
        Sign In to Admin
      </SubmitButton>
    </form>
  );
}
