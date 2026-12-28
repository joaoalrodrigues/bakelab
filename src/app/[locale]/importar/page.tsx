import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowLeft, FileInput, Lock, PenLine, Sparkles } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import {
  buildHreflangAlternates,
  buildLocalizedPath,
  type AppLocale,
} from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth";
import { isProPlan } from "@/lib/constants";
import { getUserImportQuota } from "@/lib/recipe-import/quota";
import { ImportWorkspace } from "@/components/import/ImportWorkspace";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "import" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: buildHreflangAlternates("/importar"),
  };
}

export default async function ImportRecipePage({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}) {
  const [{ locale }, user, t, tCommon] = await Promise.all([
    params,
    getCurrentUser(),
    getTranslations("import"),
    getTranslations("common"),
  ]);

  if (!user) {
    redirect(buildLocalizedPath(locale, "/login?next=/importar"));
  }

  if (!isProPlan(user.plan)) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 sm:min-h-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("backToRecipes")}
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2 sm:mt-3">
            <FileInput className="h-5 w-5 text-amber-700" />
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              {t("title")}
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
              <Sparkles className="h-3 w-3" />
              {tCommon("pro")}
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-600">{t("subtitle")}</p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-6 text-sm text-amber-950 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-300 bg-white text-amber-800">
              <Lock className="h-4 w-4" />
            </div>
            <div className="space-y-2.5">
              <h2 className="text-base font-semibold text-zinc-900">
                {t("lockedTitle")}
              </h2>
              <p className="text-xs leading-relaxed text-zinc-700 sm:text-sm">
                {t("lockedDesc")}
              </p>
              <ul className="list-disc space-y-1 pl-4 text-xs text-zinc-700 sm:text-sm">
                <li>{t("lockedFeature1")}</li>
                <li>{t("lockedFeature2")}</li>
                <li>{t("lockedFeature3")}</li>
              </ul>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/planos"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-zinc-800 sm:min-h-0 sm:text-sm"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  {t("upgradeCta")}
                </Link>
                <Link
                  href="/recipes/new"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-0 sm:text-sm"
                >
                  <PenLine className="h-3.5 w-3.5" />
                  {t("createManuallyCta")}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const quota = await getUserImportQuota(user.id, user.plan).catch(() => ({
    plan: user.plan,
    usedThisMonth: 0,
    monthlyLimit: null,
    remaining: null,
    canImport: true,
  }));

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 sm:min-h-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t("backToRecipes")}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2 sm:mt-2">
          <FileInput className="h-5 w-5 text-amber-700" />
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            {t("title")}
          </h1>
        </div>
        <p className="mt-1 text-sm text-zinc-600">{t("subtitle")}</p>
      </div>

      <ImportWorkspace initialQuota={quota} userPlan={user.plan} />
    </div>
  );
}
