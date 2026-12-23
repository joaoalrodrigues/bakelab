export default function ImportLoading() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 animate-pulse" aria-busy="true">
      <div className="space-y-2">
        <div className="h-4 w-36 rounded bg-stone-200" />
        <div className="h-8 w-64 max-w-full rounded-lg bg-stone-200" />
        <div className="h-4 w-80 max-w-full rounded bg-stone-100" />
      </div>
      <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="h-10 w-64 max-w-full rounded-lg bg-stone-100" />
        <div className="h-56 w-full rounded-xl bg-stone-100" />
        <div className="flex justify-end gap-2">
          <div className="h-10 w-32 rounded-lg bg-stone-200" />
        </div>
      </div>
    </div>
  );
}
