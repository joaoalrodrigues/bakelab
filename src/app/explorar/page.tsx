import Link from "next/link";
import { Compass, Database, Plus, TrendingUp, Users } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDashboardRecipes } from "@/lib/recipes-data";
import { RecipeDashboard } from "@/components/RecipeDashboard";

export const dynamic = "force-dynamic";

type ExplorarTab = "seguindo" | "em-alta";

interface ExplorarPageProps {
  searchParams: Promise<{ q?: string; categoria?: string; aba?: string }>;
}

function buildTabHref(
  tab: ExplorarTab,
  query: string,
  category: string
): string {
  const params = new URLSearchParams();
  if (tab === "em-alta") {
    params.set("aba", "em-alta");
  }
  if (query) {
    params.set("q", query);
  }
  if (category && category !== "Todas") {
    params.set("categoria", category);
  }
  const qs = params.toString();
  return qs ? `/explorar?${qs}` : "/explorar";
}

export default async function ExplorarPage({
  searchParams,
}: ExplorarPageProps) {
  const [{ q, categoria, aba }, user] = await Promise.all([
    searchParams,
    getCurrentUser(),
  ]);

  const query = q?.trim() ?? "";
  const category = categoria?.trim() ?? "Todas";
  const activeTab: ExplorarTab = aba === "em-alta" ? "em-alta" : "seguindo";

  const { status, recipes } = await getDashboardRecipes({
    query: query || undefined,
    category: category !== "Todas" ? category : undefined,
    currentUserId: user?.id ?? null,
    onlyFollowed: activeTab === "seguindo",
    followedByUserId: activeTab === "seguindo" ? (user?.id ?? null) : null,
    sortBy: activeTab === "em-alta" ? "trending30d" : "recent",
  });

  const seguindoHref = buildTabHref("seguindo", query, category);
  const emAltaHref = buildTabHref("em-alta", query, category);

  const emptyTitle = query
    ? `Nenhuma fórmula encontrada para "${query}"`
    : activeTab === "seguindo"
      ? user
        ? "Nenhuma fórmula recente de quem você segue"
        : "Entre para ver fórmulas de quem você segue"
      : "Nenhuma fórmula publicada ainda";

  const emptyDescription = query
    ? "Tente buscar por outro termo, categoria ou alterne entre as abas acima."
    : activeTab === "seguindo"
      ? user
        ? "Você ainda não segue outros padeiros ou eles ainda não publicaram receitas. Explore o que está em alta nos últimos 30 dias!"
        : "Na aba Seguindo aparecem as receitas recentes dos padeiros que você acompanha. Entre na sua conta ou confira os destaques em alta."
      : "Crie sua conta e publique a primeira receita no FornoLab.";

  const emptyAction =
    activeTab === "seguindo" && !query ? (
      <>
        {!user && (
          <Link
            href="/login?next=/explorar"
            className="inline-flex items-center rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            Entrar na conta
          </Link>
        )}
        <Link
          href={emAltaHref}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50"
        >
          <TrendingUp className="h-4 w-4 text-amber-700" />
          Ver receitas Em alta
        </Link>
      </>
    ) : undefined;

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

      {/* Feed Tabs: Seguindo (padrão) / Em alta (últimos 30 dias) */}
      <div
        role="tablist"
        aria-label="Filtro de feed do Explorar"
        className="flex flex-wrap items-center gap-2 border-b border-stone-200 pb-3"
      >
        <Link
          href={seguindoHref}
          role="tab"
          aria-selected={activeTab === "seguindo"}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
            activeTab === "seguindo"
              ? "bg-zinc-900 text-white shadow-sm"
              : "border border-stone-200 bg-white text-zinc-700 hover:bg-stone-50 hover:text-zinc-900"
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Seguindo</span>
        </Link>

        <Link
          href={emAltaHref}
          role="tab"
          aria-selected={activeTab === "em-alta"}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
            activeTab === "em-alta"
              ? "bg-zinc-900 text-white shadow-sm"
              : "border border-stone-200 bg-white text-zinc-700 hover:bg-stone-50 hover:text-zinc-900"
          }`}
        >
          <TrendingUp className="h-4 w-4" />
          <span>Em alta</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
              activeTab === "em-alta"
                ? "bg-white/20 text-white"
                : "bg-amber-50 text-amber-800"
            }`}
          >
            30 dias
          </span>
        </Link>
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
        emptyTitle={emptyTitle}
        emptyDescription={emptyDescription}
        emptyAction={emptyAction}
      />
    </div>
  );
}
