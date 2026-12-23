import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowLeft, FileInput } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import {
  buildHreflangAlternates,
  buildLocalizedPath,
  type AppLocale,
} from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth";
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
  const [{ locale }, user, t] = await Promise.all([
    params,
    getCurrentUser(),
    getTranslations("import"),
  ]);

  if (!user) {
    redirect(buildLocalizedPath(locale, "/login?next=/importar"));
  }

  const quota = await getUserImportQuota(user.id, user.plan).catch(() => ({
    plan: user.plan,
    usedThisMonth: 0,
    monthlyLimit: user.plan === "PRO" ? null : 3,
    remaining: user.plan === "PRO" ? null : 3,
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
