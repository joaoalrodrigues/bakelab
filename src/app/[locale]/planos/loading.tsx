export default function PricingLoading() {
  return (
    <div className="space-y-10 py-2">
      <div className="mx-auto max-w-2xl space-y-4 text-center">
        <div className="mx-auto h-6 w-40 animate-pulse rounded-full bg-stone-200" />
        <div className="mx-auto h-10 w-3/4 animate-pulse rounded-lg bg-stone-200" />
        <div className="mx-auto h-5 w-2/3 animate-pulse rounded-lg bg-stone-100" />
        <div className="mx-auto h-10 w-56 animate-pulse rounded-xl bg-stone-200" />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="h-[420px] animate-pulse rounded-2xl border border-stone-200 bg-white lg:col-span-5" />
        <div className="h-[420px] animate-pulse rounded-2xl border border-amber-200 bg-amber-50/40 lg:col-span-7" />
      </div>
    </div>
  );
}
