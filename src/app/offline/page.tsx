import type { Metadata } from "next";
import { WifiOff } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { OfflineReloadButton } from "@/components/pwa/OfflineReloadButton";

export const metadata: Metadata = {
  title: "Offline — RentCue",
  description: "You are currently offline.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function OfflinePage() {
  return (
    <main className="bg-app-canvas flex min-h-dvh flex-col items-center justify-center px-4 py-8 text-[#1B2633]">
      <section
        aria-label="Offline notice"
        className="w-full max-w-[400px] rounded-2xl border border-[#DDE5E8] bg-white p-7 text-center shadow-xs sm:p-8"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#DDE5E8] bg-white">
          <BrandLogo size="sm" />
        </div>

        <WifiOff
          className="mx-auto mt-5 h-5 w-5 text-[#6B7D8C]"
          strokeWidth={1.75}
          aria-hidden="true"
        />

        <h1 className="mt-3 text-xl font-semibold tracking-tight text-[#1B2633]">
          You’re currently offline
        </h1>

        <p className="mt-2 text-sm leading-relaxed text-[#4B5D6B]">
          Reconnect to view your latest rent statements and payment status.
        </p>

        <OfflineReloadButton />
      </section>
    </main>
  );
}
