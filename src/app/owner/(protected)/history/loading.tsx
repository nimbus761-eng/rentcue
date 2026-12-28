export default function OwnerHistoryLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading monthly history"
      className="space-y-8"
    >
      <div className="space-y-2 border-b border-[#DDE5E8] pb-6">
        <div className="skeleton-shimmer h-3 w-24 rounded-full" />
        <div className="skeleton-shimmer h-8 w-56 rounded-lg" />
        <div className="skeleton-shimmer h-4 w-96 max-w-full rounded" />
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="skeleton-shimmer h-10 w-32 rounded-xl" />
        <div className="skeleton-shimmer h-10 w-44 rounded-xl" />
        <div className="skeleton-shimmer h-10 w-64 rounded-xl" />
      </div>

      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-[#DDE5E8] bg-white p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="skeleton-shimmer h-5 w-40 rounded" />
                <div className="skeleton-shimmer h-3.5 w-32 rounded" />
              </div>
              <div className="flex gap-6">
                <div className="skeleton-shimmer h-9 w-20 rounded" />
                <div className="skeleton-shimmer h-9 w-20 rounded" />
                <div className="skeleton-shimmer h-9 w-20 rounded" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
