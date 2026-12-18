"use client";

import { BrandLogo } from "@/components/BrandLogo";

export interface LoadingOverlayProps {
  open: boolean;
  message?: string;
  submessage?: string;
}

export function LoadingOverlay({
  open,
  message = "Loading…",
  submessage,
}: LoadingOverlayProps) {
  if (!open) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="pointer-events-auto fixed inset-0 z-[100] flex items-center justify-center bg-[#1E2B3A]/40 backdrop-blur-md transition-opacity duration-200 motion-reduce:transition-none print:hidden"
    >
      <div className="flex max-w-[300px] flex-col items-center gap-3 px-4 text-center">
        <div className="relative flex h-16 w-16 items-center justify-center">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#F07C24]/25 border-t-[#F07C24] motion-safe:animate-spin motion-reduce:border-[#F07C24]/60"
          />
          <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl bg-white shadow-[0_10px_28px_-8px_rgba(30,43,58,0.45)]">
            <BrandLogo size="sm" variant="light" />
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-sm font-semibold text-[#F4F7F8] drop-shadow-[0_1px_6px_rgba(30,43,58,0.45)]">
            {message}
          </p>
          {submessage ? (
            <p className="text-xs leading-relaxed text-[#E5ECF1] drop-shadow-[0_1px_4px_rgba(30,43,58,0.35)]">
              {submessage}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
