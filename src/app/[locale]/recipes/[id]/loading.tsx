export default function RecipeDetailLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true">
      {/* Recipe Header Card */}
      <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="h-4 w-36 rounded bg-stone-200" />
          <div className="flex flex-wrap gap-2">
            <div className="h-9 w-24 rounded-lg bg-stone-100" />
            <div className="h-9 w-28 rounded-lg bg-stone-200" />
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <div className="h-5 w-24 rounded bg-stone-100" />
            <div className="h-5 w-16 rounded bg-amber-100/70" />
            <div className="h-5 w-20 rounded bg-emerald-100/60" />
          </div>
          <div className="h-8 w-72 max-w-full rounded-lg bg-stone-200" />
          <div className="h-4 w-56 max-w-full rounded bg-stone-100" />
        </div>
        <div className="flex gap-2 border-t border-stone-100 pt-3">
          <div className="h-9 w-36 rounded-lg bg-stone-200" />
          <div className="h-9 w-28 rounded-lg bg-stone-100" />
        </div>
      </div>

      {/* Formula Bench Card */}
      <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-16 rounded-lg border border-stone-100 bg-stone-50"
            />
          ))}
        </div>
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="h-10 w-full rounded bg-stone-100/80" />
          ))}
        </div>
      </div>
    </div>
  );
}
