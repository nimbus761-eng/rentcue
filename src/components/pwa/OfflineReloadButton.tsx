"use client";

import { RefreshCw } from "lucide-react";

export function OfflineReloadButton() {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#158A82] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0F6D67]"
    >
      <RefreshCw className="h-4 w-4" aria-hidden="true" />
      Try Again
    </button>
  );
}
