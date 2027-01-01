export default function AccountLoading() {
  return (
    <div className="mx-auto max-w-3xl animate-pulse space-y-6">
      <div className="h-8 w-48 rounded-lg bg-stone-200/80" />
      <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-6">
        <div className="h-5 w-40 rounded bg-stone-200/70" />
        <div className="h-10 w-full rounded bg-stone-100" />
        <div className="h-10 w-full rounded bg-stone-100" />
        <div className="h-10 w-2/3 rounded bg-stone-100" />
      </div>
    </div>
  );
}
