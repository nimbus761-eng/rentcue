"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";

interface SpinnerProps {
  className?: string;
}

export function Spinner({ className = "h-4 w-4" }: SpinnerProps) {
  return (
    <Loader2
      className={`shrink-0 animate-spin ${className}`}
      aria-hidden="true"
    />
  );
}

interface SubmitButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingText?: string;
  children: ReactNode;
}

export function SubmitButton({
  loading,
  loadingText,
  disabled,
  children,
  className = "",
  type = "submit",
  ...rest
}: SubmitButtonProps) {
  const { pending } = useFormStatus();
  const isBusy = loading ?? pending;

  return (
    <button
      type={type}
      disabled={disabled || isBusy}
      aria-busy={isBusy || undefined}
      className={className}
      {...rest}
    >
      {isBusy ? (
        <>
          <Spinner className="h-4 w-4" />
          <span>{loadingText ?? children}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
