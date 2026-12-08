import Link from "next/link";
import { Compass, Database, Plus } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDashboardRecipes } from "@/lib/recipes-data";
import { RecipeDashboard } from "@/components/RecipeDashboard";

export const dynamic = "force-dynamic";

interface ExplorarPageProps {
  searchParams: Promise<{ q?: string; categoria?: string }>;
}

export default async function ExplorarPage({
  searchParams,
}: ExplorarPageProps) {
  const [{ q, categoria }, user] = await Promise.all([
    searchParams,
    getCurrentUser(),
  ]);

  const query = q?.trim() ?? "";
  const category = categoria?.trim() ?? "Todas";

  const { status, recipes } = await getDashboardRecipes({
    query: query || undefined,
    category: category !== "Todas" ? category : undefined,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
            <Compass className="h-3.5 w-3.5" />
            <span>acervo da comunidade</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            {query
              ? `Resultados para "${query}"`
              : "Explorar Fórmulas de Outros Padeiros"}
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Pesquise por receita, categoria, ingrediente ou nome de usuário
            (@padeiro) para consultar fórmulas e diários de fornada.
          </p>
        </div>

        {user ? (
          <Link
            href="/recipes/new"
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-zinc-800"
          >
            <Plus className="h-4 w-4" />
            Nova Fórmula
          </Link>
        ) : (
          <Link
            href="/cadastro"
            className="inline-flex shrink-0 items-center justify-center rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-zinc-800"
          >
            Criar conta para publicar
          </Link>
        )}
      </div>

      {!status.ready && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-5 text-amber-950">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div className="text-sm">
              <p className="font-semibold">Banco de dados não conectado</p>
              <p className="mt-1">{status.message}</p>
            </div>
          </div>
        </div>
      )}

      <RecipeDashboard
        recipes={recipes}
        currentUserId={user?.id ?? null}
        showAuthor
        initialCategory={category}
        showCreateCta={Boolean(user)}
        emptyTitle={
          query
            ? `Nenhuma fórmula encontrada para "${query}"`
            : "Nenhuma fórmula publicada ainda"
        }
        emptyDescription={
          query
            ? "Tente buscar por outro termo, categoria ou limpe a pesquisa."
            : "Crie sua conta e publique a primeira receita no FornoLab."
        }
      />
    </div>
  );
}
