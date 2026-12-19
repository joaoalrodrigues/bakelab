import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getRecipeById } from "@/lib/recipes-data";
import { RecipeWorkspace } from "@/components/RecipeWorkspace";

export const dynamic = "force-dynamic";

interface RecipeDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ v?: string | string[]; aba?: string | string[] }>;
}

export async function generateMetadata({
  params,
  searchParams,
}: RecipeDetailPageProps): Promise<Metadata> {
  const [{ id }, { v }, user] = await Promise.all([
    params,
    searchParams,
    getCurrentUser(),
  ]);
  const { recipe } = await getRecipeById(id, user?.id ?? null);

  if (!recipe) {
    return {
      title: "Fórmula não encontrada",
    };
  }

  const rawVersionParam = Array.isArray(v) ? v[0] : v;
  const parsedVersion = rawVersionParam ? Number.parseInt(rawVersionParam, 10) : NaN;
  const matchedVersion = Number.isFinite(parsedVersion)
    ? recipe.versions.find((ver) => ver.versionNumber === parsedVersion)
    : undefined;
  const versionNumber =
    matchedVersion?.versionNumber ?? recipe.currentVersionNumber;

  return {
    title: `${recipe.title} (v${versionNumber})`,
    description: `${recipe.category} — fórmula v${versionNumber} no FornoLab com porcentagem do padeiro, escala de bancada e diário de fornada.`,
  };
}

export default async function RecipeDetailPage({
  params,
  searchParams,
}: RecipeDetailPageProps) {
  const [{ id }, resolvedSearchParams, user] = await Promise.all([
    params,
    searchParams,
    getCurrentUser(),
  ]);
  const { status, recipe } = await getRecipeById(id, user?.id ?? null);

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

  return (
    <RecipeWorkspace
      recipe={recipe}
      currentUser={user}
      initialVersionNumber={initialVersionNumber}
      initialTab={initialTab}
    />
  );
}
