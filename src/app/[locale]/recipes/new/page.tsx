import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getUserIngredientCatalog } from "@/lib/catalog-data";
import { getRecipeById } from "@/lib/recipes-data";
import { FormulaEditor } from "@/components/FormulaEditor";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Nova fórmula",
  description: "Crie uma nova fórmula de panificação ou confeitaria no FornoLab.",
};

interface NewRecipePageProps {
  searchParams: Promise<{ forkFrom?: string; version?: string }>;
}

function formatDateDdMmYyyy(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export default async function NewRecipePage({
  searchParams,
}: NewRecipePageProps) {
  const [{ forkFrom, version }, user] = await Promise.all([
    searchParams,
    getCurrentUser(),
  ]);

  const cleanForkFrom = forkFrom?.trim() ?? "";

  if (!user) {
    const targetNext = cleanForkFrom
      ? `/recipes/new?forkFrom=${encodeURIComponent(cleanForkFrom)}${
          version ? `&version=${encodeURIComponent(version)}` : ""
        }`
      : "/recipes/new";
    redirect(`/login?next=${encodeURIComponent(targetNext)}`);
  }

  const catalogItems =
    user.plan === "PRO"
      ? (await getUserIngredientCatalog(user.id)).items.map((item) => ({
          name: item.name,
          pricePerKg: item.pricePerKg,
          ingredientType: item.ingredientType ?? null,
          hydrationContributionPct: item.hydrationContributionPct ?? null,
        }))
      : [];

  if (!cleanForkFrom) {
    return (
      <FormulaEditor
        mode="create"
        userId={user.id}
        currency={user.currency}
        userPlan={user.plan}
        catalogItems={catalogItems}
      />
    );
  }

  const { status, recipe } = await getRecipeById(cleanForkFrom, user.id);

  if (!status.ready) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-950">
        <p className="font-semibold">Banco de dados não conectado</p>
        <p className="mt-1">{status.message}</p>
        <Link
          href="/explorar"
          className="mt-4 inline-block font-medium underline hover:text-amber-800"
        >
          Voltar para Explorar
        </Link>
      </div>
    );
  }

  if (!recipe) {
    notFound();
  }

  const requestedVersionNum = version ? Number(version) : null;
  const sourceVersion =
    (requestedVersionNum && Number.isFinite(requestedVersionNum)
      ? recipe.versions.find((v) => v.versionNumber === requestedVersionNum)
      : undefined) ?? recipe.versions[0];

  if (!sourceVersion) {
    notFound();
  }

  const authorHandle = recipe.authorUsername
    ? `@${recipe.authorUsername}`
    : "comunidade";
  const formattedDate = formatDateDdMmYyyy(new Date());

  return (
    <FormulaEditor
      mode="create"
      userId={user.id}
      currency={user.currency}
      userPlan={user.plan}
      catalogItems={catalogItems}
      initialTitle={`Cópia de ${recipe.title}`}
      initialCategory={recipe.category}
      initialIsPublic={false}
      initialCommitMessage={`Fork de ${authorHandle} em ${formattedDate}`}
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
