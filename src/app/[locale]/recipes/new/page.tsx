import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { FileInput } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import {
  buildHreflangAlternates,
  buildLocalizedPath,
  type AppLocale,
} from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth";
import { getUserIngredientCatalog } from "@/lib/catalog-data";
import { isProPlan } from "@/lib/constants";
import { formatShortDate } from "@/lib/locale-format";
import { prisma } from "@/lib/prisma";
import { getRecipeVersionForEditor } from "@/lib/recipes-data";
import { FormulaEditor } from "@/components/FormulaEditor";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "editor" });
  return {
    title: t("newMetaTitle"),
    description: t("newMetaDescription"),
    alternates: buildHreflangAlternates("/recipes/new"),
  };
}

interface NewRecipePageProps {
  params: Promise<{ locale: AppLocale }>;
  searchParams: Promise<{ forkFrom?: string; version?: string }>;
}

export default async function NewRecipePage({
  params,
  searchParams,
}: NewRecipePageProps) {
  const [{ locale }, { forkFrom, version }, user, t, tCommon] = await Promise.all(
    [
      params,
      searchParams,
      getCurrentUser(),
      getTranslations("editor"),
      getTranslations("common"),
    ]
  );

  const cleanForkFrom = forkFrom?.trim() ?? "";

  if (!user) {
    const targetNext = cleanForkFrom
      ? `/recipes/new?forkFrom=${encodeURIComponent(cleanForkFrom)}${
          version ? `&version=${encodeURIComponent(version)}` : ""
        }`
      : "/recipes/new";
    redirect(
      buildLocalizedPath(locale, `/login?next=${encodeURIComponent(targetNext)}`)
    );
  }

  const requestedVersionNum = version ? Number(version) : null;

  const isPro = isProPlan(user.plan);

  const [catalogResult, forkResult, privateRecipesCount] = await Promise.all([
    isPro ? getUserIngredientCatalog(user.id) : Promise.resolve(null),
    cleanForkFrom
      ? getRecipeVersionForEditor(
          cleanForkFrom,
          user.id,
          requestedVersionNum && Number.isFinite(requestedVersionNum)
            ? requestedVersionNum
            : null
        )
      : Promise.resolve(null),
    !isPro
      ? prisma.recipe.count({
          where: { authorId: user.id, isPublic: false },
        })
      : Promise.resolve(null),
  ]);

  const catalogItems = catalogResult
    ? catalogResult.items.map((item) => ({
        name: item.name,
        pricePerKg: item.pricePerKg,
        ingredientType: item.ingredientType ?? null,
        hydrationContributionPct: item.hydrationContributionPct ?? null,
      }))
    : [];

  if (!cleanForkFrom) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/50 px-4 py-2.5 text-xs text-amber-950">
          <span>{t("importShortcutHint")}</span>
          <Link
            href="/importar"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-950 shadow-sm hover:bg-amber-50 sm:min-h-[32px]"
          >
            <FileInput className="h-3.5 w-3.5 text-amber-700" />
            <span>{t("importShortcutButton")}</span>
            {!isPro && (
              <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-900">
                {tCommon("pro")}
              </span>
            )}
          </Link>
        </div>
        <FormulaEditor
          mode="create"
          userId={user.id}
          currency={user.currency}
          userPlan={user.plan}
          privateRecipesCount={privateRecipesCount}
          catalogItems={catalogItems}
          initialContentLocale={locale}
        />
      </div>
    );
  }

  const { status, recipe } = forkResult ?? {
    status: { ready: true as const },
    recipe: null,
  };

  if (!status.ready) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-950">
        <p className="font-semibold">{tCommon("dbNotConnectedTitle")}</p>
        <p className="mt-1">
          {status.reason === "schema"
            ? tCommon("dbSchemaMissing")
            : tCommon("dbConnectionFailed")}
        </p>
        <Link
          href="/explorar"
          className="mt-4 inline-block font-medium underline hover:text-amber-800"
        >
          {tCommon("backExplore")}
        </Link>
      </div>
    );
  }

  if (!recipe) {
    notFound();
  }

  const sourceVersion = recipe.version;

  const authorHandle = recipe.authorUsername
    ? `@${recipe.authorUsername}`
    : t("forkCommunity");
  const formattedDate = formatShortDate(new Date(), locale);

  return (
    <FormulaEditor
      mode="create"
      userId={user.id}
      currency={user.currency}
      userPlan={user.plan}
      privateRecipesCount={privateRecipesCount}
      catalogItems={catalogItems}
      initialTitle={t("forkCopyTitle", { title: recipe.title })}
      initialCategory={recipe.category}
      initialContentLocale={recipe.contentLocale}
      initialIsPublic={false}
      initialCommitMessage={t("forkCommitMessage", {
        author: authorHandle,
        date: formattedDate,
      })}
      initialInstructions={sourceVersion.instructions}
      initialPercentageBaseMode={sourceVersion.percentageBaseMode}
      initialShowHydration={sourceVersion.showHydration}
      initialPrefermentGroups={sourceVersion.prefermentGroups}
      initialYieldUnits={sourceVersion.yieldUnits}
      initialYieldUnitWeightGrams={sourceVersion.yieldUnitWeightGrams}
      initialYieldPanSize={sourceVersion.yieldPanSize}
      initialIngredients={sourceVersion.ingredients.map((ing) => ({
        name: ing.name,
        weightGrams: ing.weightGrams,
        pricePerKg:
          recipe.authorId && recipe.authorId === user.id
            ? (ing.pricePerKg ?? null)
            : null,
        isPriceOverride: false,
        groupName: ing.groupName ?? null,
        ingredientType: ing.ingredientType ?? null,
        isBaseFlour: ing.isBaseFlour,
        isPreferment: Boolean(ing.isPreferment),
        prefermentType: ing.prefermentType ?? null,
        prefermentHydrationPct: ing.prefermentHydrationPct ?? null,
        prefermentFlourGrams: ing.prefermentFlourGrams ?? null,
        prefermentWaterGrams: ing.prefermentWaterGrams ?? null,
        hydrationContributionPct: ing.hydrationContributionPct ?? null,
        isSalt: ing.isSalt ?? null,
      }))}
      forkSource={{
        id: recipe.id,
        title: recipe.title,
        authorUsername: recipe.authorUsername,
      }}
    />
  );
}
