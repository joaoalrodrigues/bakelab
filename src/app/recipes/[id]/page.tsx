import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getRecipeById } from "@/lib/recipes-data";
import { RecipeWorkspace } from "@/components/RecipeWorkspace";

export const dynamic = "force-dynamic";

interface RecipeDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function RecipeDetailPage({
  params,
}: RecipeDetailPageProps) {
  const [{ id }, user] = await Promise.all([params, getCurrentUser()]);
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

  return <RecipeWorkspace recipe={recipe} currentUser={user} />;
}
