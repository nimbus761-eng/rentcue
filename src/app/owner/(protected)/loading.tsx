import { LoadingOverlay } from "@/components/ui/LoadingOverlay";

export default function OwnerLoading() {
  return (
    <>
      <LoadingOverlay
        open
        message="Loading workspace…"
        submessage="Preparing your portfolio overview"
      />
      <div
        aria-busy="true"
        aria-label="Loading owner overview"
        className="space-y-10"
      >
      {/* Header Skeleton */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div className="space-y-2.5">
          <div className="skeleton-shimmer h-3 w-28 rounded-full" />
          <div className="skeleton-shimmer h-9 w-56 rounded-lg" />
          <div className="skeleton-shimmer h-4 w-80 max-w-full rounded" />
        </div>
        <div className="flex gap-2.5">
          <div className="skeleton-shimmer h-10 w-32 rounded-lg" />
          <div className="skeleton-shimmer h-10 w-36 rounded-lg" />
        </div>
      </div>

      {/* KPI Strip Skeleton */}
      <section className="glass-card grid overflow-hidden rounded-2xl border-t-2 border-t-[#1E2B3A]/20 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className={`px-5 py-5 ${
              idx > 0 ? "border-t border-border sm:border-t-0 lg:border-l" : ""
            }`}
          >
            <div className="skeleton-shimmer h-3 w-24 rounded" />
            <div className="skeleton-shimmer mt-3 h-7 w-32 rounded-md" />
            <div className="skeleton-shimmer mt-3 h-3 w-28 rounded" />
          </div>
        ))}
      </section>

      {/* Ledger Table + Next Steps Skeleton */}
      <div className="grid gap-10 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">
          <div className="skeleton-shimmer h-6 w-36 rounded-md" />
          <div className="glass-card overflow-hidden rounded-2xl border-t-2 border-t-[#1E2B3A]/20">
            <div className="divide-y divide-border">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-4 px-4 py-4"
                >
                  <div className="space-y-1.5">
                    <div className="skeleton-shimmer h-4 w-44 rounded" />
                    <div className="skeleton-shimmer h-3 w-28 rounded" />
                  </div>
                  <div className="skeleton-shimmer h-4 w-24 rounded" />
                  <div className="skeleton-shimmer h-5 w-20 rounded-full" />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-3 lg:col-span-4">
          <div className="skeleton-shimmer h-6 w-28 rounded-md" />
          <div className="glass-card space-y-4 rounded-2xl p-5">
            <div className="space-y-2">
              <div className="skeleton-shimmer h-4 w-40 rounded" />
              <div className="skeleton-shimmer h-3 w-full rounded" />
            </div>
            <div className="border-t border-border pt-4 space-y-2">
              <div className="skeleton-shimmer h-4 w-36 rounded" />
              <div className="skeleton-shimmer h-3 w-full rounded" />
            </div>
          </div>
        </div>
      </div>
    </div>
    </>
  );
}
