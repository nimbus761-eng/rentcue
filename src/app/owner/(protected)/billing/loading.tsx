export default function OwnerBillingLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading billing workspace"
      className="space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-3 w-28 rounded-full" />
          <div className="skeleton-shimmer h-8 w-52 rounded-lg" />
        </div>
        <div className="skeleton-shimmer h-10 w-40 rounded-xl" />
      </div>

      {/* Power Rate Bar Skeleton */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4">
        <div className="space-y-1.5">
          <div className="skeleton-shimmer h-3 w-32 rounded" />
          <div className="skeleton-shimmer h-6 w-44 rounded" />
        </div>
        <div className="skeleton-shimmer h-9 w-36 rounded-xl" />
      </div>

      {/* Statements Table Skeleton */}
      <div className="glass-card overflow-hidden rounded-2xl border-t-2 border-t-[#1E2B3A]/20">
        <div className="divide-y divide-border">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
            >
              <div className="space-y-1.5">
                <div className="skeleton-shimmer h-4 w-48 rounded" />
                <div className="skeleton-shimmer h-3 w-32 rounded" />
              </div>
              <div className="flex items-center gap-4">
                <div className="skeleton-shimmer h-5 w-24 rounded" />
                <div className="skeleton-shimmer h-7 w-20 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
