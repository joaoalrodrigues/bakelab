export default function ProfileLoading() {
  return (
    <div className="grid animate-pulse grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-4">
        <div className="flex items-center gap-4 lg:flex-col lg:items-start">
          <div className="h-20 w-20 rounded-full bg-stone-200/80 lg:h-40 lg:w-40" />
          <div className="space-y-2">
            <div className="h-6 w-40 rounded bg-stone-200/80" />
            <div className="h-4 w-28 rounded bg-stone-100" />
          </div>
        </div>
        <div className="h-24 rounded-xl bg-stone-100" />
      </div>
      <div className="space-y-4 lg:col-span-8">
        <div className="h-36 rounded-xl border border-stone-200 bg-white" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-32 rounded-xl border border-stone-200 bg-white" />
          <div className="h-32 rounded-xl border border-stone-200 bg-white" />
        </div>
      </div>
    </div>
  );
}
