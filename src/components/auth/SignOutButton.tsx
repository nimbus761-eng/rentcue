"use client";

import { useState, useTransition, type ReactNode } from "react";
import { LogOut } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";

interface SignOutButtonProps {
  className?: string;
  children?: ReactNode;
  redirectTo?: "/portal/login" | "/owner/login" | "/admin/login";
  title?: string;
  onBeforeSignOut?: () => void;
}

function isNextRedirectError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "digest" in err &&
    typeof (err as { digest?: unknown }).digest === "string" &&
    (err as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}

export function SignOutButton({
  className = "",
  children,
  redirectTo,
  title = "Sign out",
  onBeforeSignOut,
}: SignOutButtonProps) {
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  const disabled = isSigningOut || isPending;

  function handleSignOut() {
    if (disabled) return;
    setError(null);
    setIsSigningOut(true);
    onBeforeSignOut?.();
    showLoading("Signing out…", "Ending your session securely");

    startTransition(async () => {
      try {
        await logoutAction(redirectTo);
      } catch (err) {
        if (isNextRedirectError(err)) {
          throw err;
        }
        console.error("[auth] Sign out failed:", err);
        hideLoading();
        setIsSigningOut(false);
        setError("Unable to sign out right now. Please try again.");
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={handleSignOut}
        disabled={disabled}
        aria-busy={disabled || undefined}
        title={title}
        className={className}
      >
        {children ?? (
          <>
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </>
        )}
      </button>

      {error ? (
        <div
          role="alert"
          className="fixed right-4 bottom-4 z-[110] rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg px-4 py-2.5 text-xs font-medium text-status-overdue-text shadow-sm"
        >
          {error}
        </div>
      ) : null}
    </>
  );
}
