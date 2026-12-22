export default function NewRecipeLoading() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 animate-pulse" aria-busy="true">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-4 w-36 rounded bg-stone-200" />
          <div className="h-8 w-56 max-w-full rounded-lg bg-stone-200" />
        </div>
        <div className="h-10 w-32 rounded-lg bg-stone-200" />
      </div>

      {/* Metadata Card */}
      <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="grid gap-4 sm:grid-cols-12">
          <div className="space-y-2 sm:col-span-7">
            <div className="h-3.5 w-28 rounded bg-stone-200" />
            <div className="h-11 w-full rounded-lg bg-stone-100" />
          </div>
          <div className="space-y-2 sm:col-span-5">
            <div className="h-3.5 w-24 rounded bg-stone-200" />
            <div className="h-11 w-full rounded-lg bg-stone-100" />
          </div>
        </div>
      </div>

      {/* Ingredients Card */}
      <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div className="h-5 w-40 rounded bg-stone-200" />
          <div className="h-9 w-28 rounded-lg bg-stone-100" />
        </div>
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-12 w-full rounded-lg border border-stone-100 bg-stone-50"
            />
          ))}
        </div>
      </div>

      {/* Instructions Card */}
      <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="h-5 w-36 rounded bg-stone-200" />
        <div className="h-36 w-full rounded-lg bg-stone-100" />
      </div>
    </div>
  );
}
