import { Compass, Home, UserX } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function ProfileNotFound() {
  const [t, tCommon] = await Promise.all([
    getTranslations("profile"),
    getTranslations("common"),
  ]);

  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-stone-200 bg-white px-6 py-12 text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-stone-200 bg-stone-50 text-zinc-500">
        <UserX className="h-6 w-6" />
      </div>
      <h1 className="mt-4 text-xl font-bold tracking-tight text-zinc-900">
        {t("notFoundTitle")}
      </h1>
      <p className="mt-2 text-sm text-zinc-600">{t("notFoundDesc")}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <Link
          href="/explorar"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 sm:min-h-0"
        >
          <Compass className="h-4 w-4" />
          {t("exploreCommunity")}
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-stone-50 sm:min-h-0"
        >
          <Home className="h-4 w-4" />
          {tCommon("backHome")}
        </Link>
      </div>
    </div>
  );
}
