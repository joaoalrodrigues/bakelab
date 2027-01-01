export default function EditRecipeLoading() {
  return (
    <div className="animate-pulse space-y-5">
      <div className="h-8 w-64 rounded-lg bg-stone-200/80" />
      <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-5">
        <div className="h-11 w-full rounded-lg bg-stone-100" />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="h-11 rounded-lg bg-stone-100" />
          <div className="h-11 rounded-lg bg-stone-100" />
        </div>
      </div>
      <div className="h-64 rounded-xl border border-stone-200 bg-white" />
    </div>
  );
}
