import { Compass, FileQuestion, Home } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("errors");

  return (
    <div className="mx-auto my-8 max-w-lg rounded-2xl border border-stone-200 bg-white px-5 py-10 text-center shadow-sm sm:px-8 sm:py-12">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-amber-800">
        <FileQuestion className="h-6 w-6" />
      </div>
      <p className="mt-4 font-mono text-xs font-semibold tracking-wider text-amber-800 uppercase">
        {t("notFoundCode")}
      </p>
      <h1 className="mt-1.5 text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
        {t("notFoundTitle")}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-zinc-600">
        {t("notFoundDesc")}
      </p>
      <div className="mt-6 flex flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:items-center">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-zinc-800"
        >
          <Home className="h-4 w-4" />
          {t("homeButton")}
        </Link>
        <Link
          href="/explorar"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-stone-50"
        >
          <Compass className="h-4 w-4 text-amber-700" />
          {t("exploreButton")}
        </Link>
      </div>
    </div>
  );
}
