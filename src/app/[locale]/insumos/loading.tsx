export default function IngredientsCatalogLoading() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 animate-pulse" aria-busy="true">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <div className="h-4 w-36 rounded bg-stone-200" />
          <div className="h-8 w-52 rounded-lg bg-stone-200" />
          <div className="h-4 w-72 max-w-full rounded bg-stone-100" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-24 rounded-lg bg-stone-100" />
          <div className="h-9 w-28 rounded-lg bg-stone-100" />
        </div>
      </div>

      {/* Add Ingredient Card */}
      <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="h-4 w-44 rounded bg-stone-200" />
        <div className="grid gap-3 sm:grid-cols-12">
          <div className="h-10 rounded-lg bg-stone-100 sm:col-span-4" />
          <div className="h-10 rounded-lg bg-stone-100 sm:col-span-3" />
          <div className="h-10 rounded-lg bg-stone-100 sm:col-span-3" />
          <div className="h-10 rounded-lg bg-stone-200 sm:col-span-2" />
        </div>
      </div>

      {/* Catalog List Card */}
      <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="h-10 w-full rounded-lg bg-stone-100" />
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="h-12 w-full rounded-lg bg-stone-50" />
        ))}
      </div>
    </div>
  );
}
