export default function ExploreLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <div className="h-3.5 w-32 rounded bg-stone-200" />
          <div className="h-8 w-64 max-w-full rounded-lg bg-stone-200" />
          <div className="h-4 w-80 max-w-full rounded bg-stone-100" />
        </div>
        <div className="h-10 w-36 rounded-lg bg-stone-200" />
      </div>

      {/* Tabs + Language Toggle Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-10 w-24 rounded-lg bg-stone-200" />
          <div className="h-10 w-28 rounded-lg bg-stone-100" />
          <div className="h-10 w-32 rounded-lg bg-stone-100" />
        </div>
        <div className="h-9 w-44 rounded-lg bg-stone-100" />
      </div>

      {/* Search & Category Pills Skeleton */}
      <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
        <div className="h-10 w-full rounded-lg bg-stone-100" />
        <div className="flex flex-wrap gap-2">
          <div className="h-7 w-16 rounded-full bg-stone-200" />
          <div className="h-7 w-24 rounded-full bg-stone-100" />
          <div className="h-7 w-28 rounded-full bg-stone-100" />
          <div className="h-7 w-20 rounded-full bg-stone-100" />
        </div>
      </div>

      {/* Recipe Cards Grid Skeleton */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="h-5 w-24 rounded bg-stone-100" />
              <div className="h-5 w-16 rounded bg-amber-100/70" />
            </div>
            <div className="h-5 w-3/4 rounded bg-stone-200" />
            <div className="h-3.5 w-28 rounded bg-stone-100" />
            <div className="h-8 w-full rounded bg-stone-100" />
            <div className="flex items-center justify-between border-t border-stone-100 pt-2.5">
              <div className="h-4 w-16 rounded bg-stone-100" />
              <div className="h-4 w-16 rounded bg-stone-100" />
              <div className="h-4 w-16 rounded bg-stone-100" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
