import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buildHreflangAlternates, type AppLocale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth";
import { getCategoryDisplayLabel } from "@/lib/categories";
import { isProPlan } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { getRecipeById } from "@/lib/recipes-data";
import { RecipeWorkspace } from "@/components/RecipeWorkspace";

export const dynamic = "force-dynamic";

interface RecipeDetailPageProps {
  params: Promise<{ locale: AppLocale; id: string }>;
  searchParams: Promise<{ v?: string | string[]; aba?: string | string[] }>;
}

export async function generateMetadata({
  params,
  searchParams,
}: RecipeDetailPageProps): Promise<Metadata> {
  const [{ locale, id }, { v }, user, t] = await Promise.all([
    params,
    searchParams,
    getCurrentUser(),
    getTranslations("recipe"),
  ]);
  const { recipe } = await getRecipeById(id, user?.id ?? null);

  if (!recipe) {
    return {
      title: t("notFoundTitle"),
    };
  }

  const rawVersionParam = Array.isArray(v) ? v[0] : v;
  const parsedVersion = rawVersionParam ? Number.parseInt(rawVersionParam, 10) : NaN;
  const matchedVersion = Number.isFinite(parsedVersion)
    ? recipe.versions.find((ver) => ver.versionNumber === parsedVersion)
    : undefined;
  const versionNumber =
    matchedVersion?.versionNumber ?? recipe.currentVersionNumber;
  const categoryLabel = getCategoryDisplayLabel(recipe.category, locale);

  return {
    title: `${recipe.title} (v${versionNumber})`,
    description: t("metaDescription", {
      category: categoryLabel,
      version: versionNumber,
    }),
    alternates: buildHreflangAlternates(`/recipes/${id}`),
  };
}

export default async function RecipeDetailPage({
  params,
  searchParams,
}: RecipeDetailPageProps) {
  const [{ id }, resolvedSearchParams, user, tCommon] = await Promise.all([
    params,
    searchParams,
    getCurrentUser(),
    getTranslations("common"),
  ]);
  const { status, recipe } = await getRecipeById(id, user?.id ?? null);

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

  const rawVersion = Array.isArray(resolvedSearchParams.v)
    ? resolvedSearchParams.v[0]
    : resolvedSearchParams.v;
  const rawTab = Array.isArray(resolvedSearchParams.aba)
    ? resolvedSearchParams.aba[0]
    : resolvedSearchParams.aba;

  const parsedVersion = rawVersion ? Number.parseInt(rawVersion, 10) : NaN;
  const matchedVersion =
    user && Number.isFinite(parsedVersion)
      ? recipe.versions.find((ver) => ver.versionNumber === parsedVersion)
      : undefined;
  const initialVersionNumber =
    matchedVersion?.versionNumber ?? recipe.currentVersionNumber;
  const initialTab = user && rawTab === "historico" ? "history" : "formula";

  let bakeryBranding: {
    bakeryName: string | null;
    bakeryLogoUrl: string | null;
  } | null = null;
  if (user && isProPlan(user.plan)) {
    const brandingRow = await prisma.user.findUnique({
      where: { id: user.id },
      select: { bakeryName: true, bakeryLogoUrl: true },
    });
    if (brandingRow) {
      bakeryBranding = {
        bakeryName: brandingRow.bakeryName ?? null,
        bakeryLogoUrl: brandingRow.bakeryLogoUrl ?? null,
      };
    }
  }

  return (
    <RecipeWorkspace
      recipe={recipe}
      currentUser={user}
      initialVersionNumber={initialVersionNumber}
      initialTab={initialTab}
      bakeryBranding={bakeryBranding}
    />
  );
}
