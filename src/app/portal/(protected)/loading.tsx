import { LoadingOverlay } from "@/components/ui/LoadingOverlay";

export default function PortalLoading() {
  return (
    <>
      <LoadingOverlay
        open
        message="Loading portal…"
        submessage="Fetching your latest statement and balance"
      />
      <div
        aria-busy="true"
        aria-label="Loading tenant portal"
        className="grid gap-6 lg:grid-cols-12"
      >
      {/* Left Column: Deep Pine Account & Balance Hero Skeleton */}
      <aside className="space-y-5 lg:col-span-4">
        <div className="overflow-hidden rounded-3xl bg-[#1E2B3A] p-6 text-[#FFFFFF] shadow-[0_20px_48px_-14px_rgba(27,38,51,0.34)] ring-1 ring-white/10">
          <div className="skeleton-dark h-3 w-28 rounded-full" />
          <div className="skeleton-dark mt-3 h-7 w-44 rounded-lg" />
          <div className="skeleton-dark mt-2 h-4 w-32 rounded-md" />

          <div className="mt-6 border-t border-white/10 pt-5">
            <div className="skeleton-dark h-3 w-24 rounded-full" />
            <div className="skeleton-dark mt-2.5 h-10 w-40 rounded-lg" />
            <div className="skeleton-dark mt-3 h-6 w-28 rounded-full" />
          </div>

          <div className="mt-6 space-y-2.5 border-t border-white/10 pt-5">
            <div className="flex items-center justify-between">
              <div className="skeleton-dark h-3 w-24 rounded" />
              <div className="skeleton-dark h-3.5 w-20 rounded" />
            </div>
            <div className="flex items-center justify-between">
              <div className="skeleton-dark h-3 w-28 rounded" />
              <div className="skeleton-dark h-3.5 w-16 rounded" />
            </div>
          </div>
        </div>

        {/* Contact Card Skeleton */}
        <div className="glass-card rounded-2xl p-5">
          <div className="skeleton-shimmer h-3.5 w-32 rounded" />
          <div className="skeleton-shimmer mt-3 h-10 w-full rounded-xl" />
        </div>
      </aside>

      {/* Right Column: Statements & Payment History Skeletons */}
      <div className="space-y-6 lg:col-span-8">
        <section className="glass-card rounded-3xl p-6">
          <div className="flex items-center justify-between gap-4 border-b border-[#DDE5E8] pb-4">
            <div className="space-y-2">
              <div className="skeleton-shimmer h-3 w-24 rounded-full" />
              <div className="skeleton-shimmer h-6 w-48 rounded-lg" />
            </div>
            <div className="skeleton-shimmer h-8 w-24 rounded-full" />
          </div>

          <div className="mt-5 space-y-3.5">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-4 rounded-2xl border border-[#DDE5E8] bg-white/60 p-4"
              >
                <div className="space-y-2">
                  <div className="skeleton-shimmer h-4 w-40 rounded" />
                  <div className="skeleton-shimmer h-3 w-28 rounded" />
                </div>
                <div className="space-y-2 text-right">
                  <div className="skeleton-shimmer ml-auto h-5 w-24 rounded" />
                  <div className="skeleton-shimmer ml-auto h-3 w-16 rounded" />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="glass-card rounded-3xl p-6">
          <div className="skeleton-shimmer h-5 w-36 rounded-lg" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 2 }).map((_, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-4 border-t border-[#DDE5E8] pt-3"
              >
                <div className="space-y-1.5">
                  <div className="skeleton-shimmer h-4 w-36 rounded" />
                  <div className="skeleton-shimmer h-3 w-24 rounded" />
                </div>
                <div className="skeleton-shimmer h-5 w-20 rounded" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
    </>
  );
}
