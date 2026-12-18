import { LoadingOverlay } from "@/components/ui/LoadingOverlay";

export default function AdminLoading() {
  return (
    <>
      <LoadingOverlay
        open
        message="Loading console…"
        submessage="Fetching platform metrics and approvals"
      />
      <div
        aria-busy="true"
        aria-label="Loading Super Admin overview"
        className="space-y-8"
      >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div className="space-y-2.5">
          <div className="skeleton-shimmer h-3 w-32 rounded-full" />
          <div className="skeleton-shimmer h-9 w-52 rounded-lg" />
          <div className="skeleton-shimmer h-4 w-80 max-w-full rounded" />
        </div>
        <div className="flex gap-2.5">
          <div className="skeleton-shimmer h-10 w-28 rounded-lg" />
          <div className="skeleton-shimmer h-10 w-36 rounded-lg" />
        </div>
      </div>

      {/* Pending Owner Approvals Card Skeleton */}
      <div className="glass-card overflow-hidden rounded-2xl border-l-[4px] border-l-[#158A82]/50 p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="skeleton-shimmer h-5 w-48 rounded" />
            <div className="skeleton-shimmer h-3 w-64 rounded" />
          </div>
          <div className="skeleton-shimmer h-4 w-28 rounded" />
        </div>
        <div className="mt-4 flex items-center justify-between gap-4 border-t border-border pt-4">
          <div className="space-y-1.5">
            <div className="skeleton-shimmer h-4 w-44 rounded" />
            <div className="skeleton-shimmer h-3 w-52 rounded" />
          </div>
          <div className="flex gap-2">
            <div className="skeleton-shimmer h-9 w-24 rounded-lg" />
            <div className="skeleton-shimmer h-9 w-20 rounded-lg" />
          </div>
        </div>
      </div>

      {/* 4-Column KPI Overview Skeleton */}
      <section className="glass-card grid overflow-hidden rounded-2xl border-t-2 border-t-[#1E2B3A]/20 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className={`px-5 py-5 ${
              idx > 0 ? "border-t border-border sm:border-t-0 lg:border-l" : ""
            }`}
          >
            <div className="skeleton-shimmer h-3 w-24 rounded" />
            <div className="skeleton-shimmer mt-3 h-7 w-28 rounded-md" />
            <div className="skeleton-shimmer mt-3 h-3 w-36 rounded" />
          </div>
        ))}
      </section>

      {/* Governance Quick Links Skeleton */}
      <div className="grid gap-6 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="glass-card rounded-2xl p-5 space-y-3">
            <div className="skeleton-shimmer h-4 w-40 rounded" />
            <div className="skeleton-shimmer h-3 w-full rounded" />
            <div className="skeleton-shimmer h-3 w-4/5 rounded" />
            <div className="skeleton-shimmer mt-4 h-3.5 w-32 rounded" />
          </div>
        ))}
      </div>
    </div>
    </>
  );
}
