import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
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
import { prisma } from "@/lib/prisma";
import { getRecipeVersionForEditor } from "@/lib/recipes-data";
import { FormulaEditor } from "@/components/FormulaEditor";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: AppLocale; id: string }>;
}): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: "editor" });
  return {
    title: t("editMetaTitle"),
    description: t("editMetaDescription"),
    alternates: buildHreflangAlternates(`/recipes/${id}/edit`),
  };
}

interface EditRecipePageProps {
  params: Promise<{ locale: AppLocale; id: string }>;
  searchParams: Promise<{ fromVersion?: string }>;
}

export default async function EditRecipePage({
  params,
  searchParams,
}: EditRecipePageProps) {
  const [{ locale, id }, { fromVersion }, user, t, tCommon] = await Promise.all([
    params,
    searchParams,
    getCurrentUser(),
    getTranslations("editor"),
    getTranslations("common"),
  ]);

  if (!user) {
    redirect(buildLocalizedPath(locale, `/login?next=/recipes/${id}/edit`));
  }

  const parsedFromVersion = fromVersion ? Number(fromVersion) : null;

  const isPro = isProPlan(user.plan);

  const [{ status, recipe }, catalogResult, privateRecipesCount] =
    await Promise.all([
      getRecipeVersionForEditor(
        id,
        user.id,
        parsedFromVersion && Number.isFinite(parsedFromVersion)
          ? parsedFromVersion
          : null
      ),
      isPro ? getUserIngredientCatalog(user.id) : Promise.resolve(null),
      !isPro
        ? prisma.recipe.count({
            where: { authorId: user.id, isPublic: false },
          })
        : Promise.resolve(null),
    ]);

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
          href="/"
          className="mt-4 inline-block font-medium underline hover:text-amber-800"
        >
          {tCommon("backHome")}
        </Link>
      </div>
    );
  }

  if (!recipe) {
    notFound();
  }

  if (recipe.authorId !== user.id) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-rose-950">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
          <div>
            <h1 className="text-base font-semibold">{t("noPermissionTitle")}</h1>
            <p className="mt-1 text-sm text-rose-900/90">
              {t("noPermissionDesc")} (@{recipe.authorUsername ?? "author"})
            </p>
            <Link
              href={{ pathname: "/recipes/[id]", params: { id: recipe.id } }}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 sm:min-h-0"
            >
              {tCommon("back")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const sourceVersion = recipe.version;

  const isForked =
    parsedFromVersion !== null &&
    sourceVersion.versionNumber !== recipe.currentVersionNumber;

  const catalogItems = catalogResult
    ? catalogResult.items.map((item) => ({
        name: item.name,
        pricePerKg: item.pricePerKg,
        ingredientType: item.ingredientType ?? null,
        hydrationContributionPct: item.hydrationContributionPct ?? null,
      }))
    : [];

  return (
    <FormulaEditor
      mode="edit"
      userId={user.id}
      currency={user.currency}
      userPlan={user.plan}
      privateRecipesCount={privateRecipesCount}
      catalogItems={catalogItems}
      recipeId={recipe.id}
      currentVersionNumber={recipe.currentVersionNumber}
      initialTitle={recipe.title}
      initialCategory={recipe.category}
      initialContentLocale={recipe.contentLocale}
      initialIsPublic={recipe.isPublic}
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
        pricePerKg: ing.pricePerKg ?? null,
        isPriceOverride: Boolean(ing.isPriceOverride),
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
      forkedFromVersion={isForked ? sourceVersion.versionNumber : null}
    />
  );
}
