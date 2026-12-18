"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  Building2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { SubmitButton } from "@/components/ui/Spinner";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import { registerOwnerAction } from "@/app/actions/auth";

interface OwnerRegisterFormProps {
  registrationsOpen: boolean;
}

export function OwnerRegisterForm({
  registrationsOpen,
}: OwnerRegisterFormProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      showLoading("Creating account…", "Submitting your owner registration");
      try {
        const result = await registerOwnerAction(formData);
        if (result?.error) {
          setError(result.error);
        }
      } finally {
        hideLoading();
      }
    });
  }

  if (!registrationsOpen) {
    return (
      <div
        role="alert"
        className="flex items-start gap-2.5 rounded-xl border border-status-pending-text/25 bg-status-pending-bg px-4 py-3.5 text-sm text-status-pending-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="leading-relaxed">
          New property owner registrations are temporarily paused. Please check
          back later or contact the RentCue administrator.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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
          htmlFor="register-full-name"
          className="block text-xs font-semibold text-ink"
        >
          Full Name
        </label>
        <div className="relative">
          <User
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            id="register-full-name"
            name="fullName"
            type="text"
            autoComplete="name"
            autoFocus
            required
            disabled={isPending}
            placeholder="Juan Dela Cruz"
            className="h-11 w-full rounded-xl border border-[#CBD5DC] bg-surface pr-3.5 pl-10 text-base text-ink placeholder:text-muted/70 transition-all focus:border-[#158A82] focus:ring-2 focus:ring-[#158A82]/15 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="register-business-name"
          className="block text-xs font-semibold text-ink"
        >
          Property / Business Name{" "}
          <span className="font-normal text-muted">(optional)</span>
        </label>
        <div className="relative">
          <Building2
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            id="register-business-name"
            name="businessName"
            type="text"
            autoComplete="organization"
            disabled={isPending}
            placeholder="Pinewood Apartments"
            className="h-11 w-full rounded-xl border border-[#CBD5DC] bg-surface pr-3.5 pl-10 text-base text-ink placeholder:text-muted/70 transition-all focus:border-[#158A82] focus:ring-2 focus:ring-[#158A82]/15 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="register-email"
          className="block text-xs font-semibold text-ink"
        >
          Email Address
        </label>
        <div className="relative">
          <Mail
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            id="register-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            disabled={isPending}
            placeholder="owner@property.com"
            className="h-11 w-full rounded-xl border border-[#CBD5DC] bg-surface pr-3.5 pl-10 text-base text-ink placeholder:text-muted/70 transition-all focus:border-[#158A82] focus:ring-2 focus:ring-[#158A82]/15 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="register-password"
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
            id="register-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            minLength={8}
            disabled={isPending}
            placeholder="At least 8 characters"
            className="h-11 w-full rounded-xl border border-[#CBD5DC] bg-surface pr-12 pl-10 text-base text-ink placeholder:text-muted/70 transition-all focus:border-[#158A82] focus:ring-2 focus:ring-[#158A82]/15 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            disabled={isPending}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute top-1/2 right-0.5 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-lg text-muted transition-colors hover:bg-canvas hover:text-ink"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="register-confirm-password"
          className="block text-xs font-semibold text-ink"
        >
          Confirm Password
        </label>
        <div className="relative">
          <Lock
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            id="register-confirm-password"
            name="confirmPassword"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            minLength={8}
            disabled={isPending}
            placeholder="Re-enter your password"
            className="h-11 w-full rounded-xl border border-[#CBD5DC] bg-surface pr-3.5 pl-10 text-base text-ink placeholder:text-muted/70 transition-all focus:border-[#158A82] focus:ring-2 focus:ring-[#158A82]/15 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
          />
        </div>
      </div>

      <SubmitButton
        loading={isPending}
        loadingText="Creating account…"
        className="mt-1 inline-flex h-12 min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#158A82] px-4 text-base font-semibold text-white shadow-sm transition-colors hover:bg-[#0F6D67] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-70 sm:text-sm"
      >
        Create Owner Account
      </SubmitButton>
    </form>
  );
}
