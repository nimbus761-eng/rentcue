import { BrandLogo } from "@/components/BrandLogo";

interface RentCueLoaderProps {
  label?: string;
  compact?: boolean;
}

export function RentCueLoader({
  label = "Loading…",
  compact = false,
}: RentCueLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center text-center ${
        compact ? "py-8" : "min-h-[240px] py-14"
      }`}
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#DDE5E8] bg-white shadow-sm motion-safe:animate-pulse">
        <BrandLogo size="md" />
      </div>
      {label ? (
        <p className="mt-3.5 text-xs font-medium tracking-wide text-[#4B5D6B]">
          {label}
        </p>
      ) : null}
    </div>
  );
}
