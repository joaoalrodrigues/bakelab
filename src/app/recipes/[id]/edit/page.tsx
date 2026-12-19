import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getUserIngredientCatalog } from "@/lib/catalog-data";
import { getRecipeById } from "@/lib/recipes-data";
import { FormulaEditor } from "@/components/FormulaEditor";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Editar fórmula",
  description: "Crie uma nova revisão da sua fórmula no FornoLab.",
};

interface EditRecipePageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ fromVersion?: string }>;
}

export default async function EditRecipePage({
  params,
  searchParams,
}: EditRecipePageProps) {
  const { id } = await params;
  const { fromVersion } = await searchParams;

  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=/recipes/${id}/edit`);
  }

  const { status, recipe } = await getRecipeById(id, user.id);

  if (!status.ready) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-950">
        <p className="font-semibold">Banco de dados não conectado</p>
        <p className="mt-1">{status.message}</p>
        <Link
          href="/"
          className="mt-4 inline-block font-medium underline hover:text-amber-800"
        >
          Voltar para o início
        </Link>
      </div>
    );
  }

  if (!recipe || recipe.versions.length === 0) {
    notFound();
  }

  if (recipe.authorId !== user.id) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-rose-950">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
          <div>
            <h1 className="text-base font-semibold">
              Acesso restrito ao autor da fórmula
            </h1>
            <p className="mt-1 text-sm text-rose-900/90">
              Apenas{" "}
              <span className="font-mono font-semibold">
                @{recipe.authorUsername ?? "autor"}
              </span>{" "}
              pode editar ou salvar novas revisões desta receita. Você pode
              visualizar os ingredientes, escalar os pesos na bancada e consultar
              o histórico normalmente.
            </p>
            <Link
              href={`/recipes/${recipe.id}`}
              className="mt-4 inline-flex items-center rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800"
            >
              Voltar para a receita
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const parsedFromVersion = fromVersion ? Number(fromVersion) : null;
  const sourceVersion =
    (parsedFromVersion
      ? recipe.versions.find((v) => v.versionNumber === parsedFromVersion)
      : null) ?? recipe.versions[0];

  const isForked =
    parsedFromVersion !== null &&
    sourceVersion.versionNumber !== recipe.currentVersionNumber;

  const catalogItems =
    user.plan === "PRO"
      ? (await getUserIngredientCatalog(user.id)).items.map((item) => ({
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
      catalogItems={catalogItems}
      recipeId={recipe.id}
      currentVersionNumber={recipe.currentVersionNumber}
      initialTitle={recipe.title}
      initialCategory={recipe.category}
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
