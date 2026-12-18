export default function OwnerRenteesLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading units and tenants"
      className="space-y-8"
    >
      <div className="space-y-2">
        <div className="skeleton-shimmer h-3 w-28 rounded-full" />
        <div className="skeleton-shimmer h-8 w-48 rounded-lg" />
        <div className="skeleton-shimmer h-4 w-80 max-w-full rounded" />
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="glass-card rounded-xl p-4">
            <div className="skeleton-shimmer h-3 w-20 rounded" />
            <div className="skeleton-shimmer mt-3 h-6 w-16 rounded" />
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="glass-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="skeleton-shimmer h-5 w-28 rounded" />
              <div className="skeleton-shimmer h-6 w-20 rounded-full" />
            </div>
            <div className="skeleton-shimmer h-4 w-44 rounded" />
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="skeleton-shimmer h-12 rounded-xl" />
              <div className="skeleton-shimmer h-12 rounded-xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
