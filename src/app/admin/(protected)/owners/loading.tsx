export default function AdminOwnersLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading property owners directory"
      className="space-y-8"
    >
      <div className="border-b border-border pb-6 space-y-2">
        <div className="skeleton-shimmer h-3 w-28 rounded-full" />
        <div className="skeleton-shimmer h-8 w-64 rounded-lg" />
        <div className="skeleton-shimmer h-4 w-96 max-w-full rounded" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="skeleton-shimmer h-10 w-80 rounded-xl" />
        <div className="skeleton-shimmer h-10 w-64 rounded-xl" />
      </div>

      <div className="glass-card overflow-hidden rounded-2xl border-t-2 border-t-[#1E2B3A]/20">
        <div className="divide-y divide-border">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
            >
              <div className="space-y-1.5">
                <div className="skeleton-shimmer h-4 w-44 rounded" />
                <div className="skeleton-shimmer h-3 w-56 rounded" />
              </div>
              <div className="skeleton-shimmer h-6 w-20 rounded-full" />
              <div className="flex gap-2">
                <div className="skeleton-shimmer h-8 w-20 rounded-lg" />
                <div className="skeleton-shimmer h-8 w-24 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
