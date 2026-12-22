export default function PlannerLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-5 animate-pulse" aria-busy="true">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <div className="h-4 w-36 rounded bg-stone-200" />
          <div className="h-8 w-64 max-w-full rounded-lg bg-stone-200" />
          <div className="h-4 w-80 max-w-full rounded bg-stone-100" />
        </div>
        <div className="h-9 w-28 rounded-lg bg-stone-100" />
      </div>

      {/* Unified Plan Bar */}
      <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
          <div className="flex flex-wrap gap-2">
            <div className="h-8 w-32 rounded-lg bg-amber-100/70" />
            <div className="h-8 w-28 rounded-lg bg-stone-100" />
          </div>
          <div className="h-8 w-28 rounded-lg bg-stone-100" />
        </div>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-12">
            <div className="h-10 rounded-lg bg-stone-100 sm:col-span-7" />
            <div className="h-10 rounded-lg bg-stone-100 sm:col-span-5" />
          </div>
          <div className="flex gap-2">
            <div className="h-10 w-28 rounded-lg bg-stone-200" />
            <div className="h-10 w-24 rounded-lg bg-stone-100" />
            <div className="h-10 w-16 rounded-lg bg-stone-100" />
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="h-20 rounded-xl border border-stone-200 bg-white p-3.5 shadow-sm"
          >
            <div className="h-3 w-20 rounded bg-stone-100" />
            <div className="mt-2 h-6 w-24 rounded bg-stone-200" />
          </div>
        ))}
      </div>

      {/* 2-Column Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="h-5 w-40 rounded bg-stone-200" />
          <div className="h-24 rounded-xl bg-stone-100" />
          <div className="h-24 rounded-xl bg-stone-100" />
        </div>
        <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="h-5 w-48 rounded bg-stone-200" />
          <div className="h-10 rounded-lg bg-stone-100" />
          <div className="h-10 rounded-lg bg-stone-100" />
          <div className="h-10 rounded-lg bg-stone-100" />
        </div>
      </div>
    </div>
  );
}
