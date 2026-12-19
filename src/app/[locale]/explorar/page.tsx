import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowUpRight,
  Compass,
  Database,
  Globe,
  Plus,
  TrendingUp,
  User,
  Users,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDashboardRecipes } from "@/lib/recipes-data";
import { searchUsersByHandle } from "@/lib/profile-data";
import { RecipeDashboard } from "@/components/RecipeDashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Explorar fórmulas",
  description:
    "Descubra fórmulas públicas de panificação e confeitaria compartilhadas pela comunidade do FornoLab.",
};

type ExplorarTab = "geral" | "seguindo" | "em-alta";

interface ExplorarPageProps {
  searchParams: Promise<{ q?: string; categoria?: string; aba?: string }>;
}

function buildTabHref(
  tab: ExplorarTab,
  query: string,
  category: string
): string {
  const params = new URLSearchParams();
  if (tab !== "geral") {
    params.set("aba", tab);
  }
  if (query && tab === "geral") {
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
  const hasQuery = query.length > 0;
  const isHandleSearch = query.startsWith("@");

  const requestedTab: ExplorarTab =
    aba === "em-alta"
      ? "em-alta"
      : aba === "seguindo" && user
        ? "seguindo"
        : "geral";

  // Buscas pela barra de pesquisa sempre exibem resultados na aba "Geral",
  // abrangendo todo o acervo da comunidade sem a limitação de 1000 receitas.
  const activeTab: ExplorarTab = hasQuery ? "geral" : requestedTab;

  const [{ status, recipes }, matchedUsers] = await Promise.all([
    activeTab === "geral"
      ? getDashboardRecipes({
          currentUserId: user?.id ?? null,
          query: hasQuery ? query : undefined,
          sortBy: "recent",
          ...(hasQuery ? {} : { limit: 1000 }),
        })
      : activeTab === "seguindo"
        ? getDashboardRecipes({
            currentUserId: user?.id ?? null,
            onlyFollowed: true,
            followedByUserId: user?.id ?? null,
            sortBy: "recent",
          })
        : getDashboardRecipes({
            currentUserId: user?.id ?? null,
            sortBy: "trending7d",
            limit: 100,
          }),
    isHandleSearch ? searchUsersByHandle(query, 8) : Promise.resolve([]),
  ]);

  if (isHandleSearch) {
    const cleanHandle = query.replace(/^@+/, "").trim().toLowerCase();
    if (cleanHandle && !/\s/.test(cleanHandle)) {
      const exactUser = matchedUsers.find(
        (u) => u.username.toLowerCase() === cleanHandle
      );
      if (exactUser) {
        redirect(`/perfil/${encodeURIComponent(exactUser.username)}`);
      }
    }
  }

  const geralHref = buildTabHref("geral", query, category);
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
    ? "Tente buscar por outro termo, categoria ou limpe os filtros abaixo."
    : activeTab === "seguindo"
      ? user
        ? "Você ainda não segue outros padeiros ou eles ainda não publicaram receitas. Explore a aba Geral ou os destaques da semana!"
        : "Na aba Seguindo aparecem as receitas recentes dos padeiros que você acompanha. Entre na sua conta ou confira a aba Geral."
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
          href={geralHref}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50"
        >
          <Globe className="h-4 w-4 text-amber-700" />
          Ver receitas em Geral
        </Link>
        <Link
          href={emAltaHref}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50"
        >
          <TrendingUp className="h-4 w-4 text-amber-700" />
          Ver Em alta da semana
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

      {/* Feed Tabs: Geral (padrão) / Seguindo / Em alta (esta semana) */}
      <div
        role="tablist"
        aria-label="Filtro de feed do Explorar"
        className="flex flex-wrap items-center gap-2 border-b border-stone-200 pb-3"
      >
        <Link
          href={geralHref}
          role="tab"
          aria-selected={activeTab === "geral"}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
            activeTab === "geral"
              ? "bg-zinc-900 text-white shadow-sm"
              : "border border-stone-200 bg-white text-zinc-700 hover:bg-stone-50 hover:text-zinc-900"
          }`}
        >
          <Globe className="h-4 w-4" />
          <span>Geral</span>
        </Link>

        {user && (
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
        )}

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
            esta semana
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

      {matchedUsers.length > 0 && (
        <section
          aria-label="Perfis encontrados"
          className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm"
        >
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
            <Users className="h-3.5 w-3.5 text-amber-700" />
            <span>Padeiros encontrados</span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {matchedUsers.map((profile) => (
              <Link
                key={profile.id}
                href={`/perfil/${encodeURIComponent(profile.username)}`}
                className="group flex items-center justify-between gap-3 rounded-lg border border-stone-200 bg-stone-50/60 px-3 py-2.5 transition-colors hover:border-amber-400 hover:bg-amber-50/40"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {profile.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={profile.avatarUrl}
                      alt={profile.name}
                      className="h-9 w-9 shrink-0 rounded-full border border-stone-200 object-cover"
                    />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-stone-200 bg-white text-amber-700">
                      <User className="h-4 w-4" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-zinc-900 group-hover:text-amber-800">
                      {profile.name}
                    </p>
                    <p className="truncate font-mono text-xs text-zinc-500">
                      @{profile.username}
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-400 transition-colors group-hover:text-amber-700" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <RecipeDashboard
        recipes={recipes}
        currentUserId={user?.id ?? null}
        showAuthor
        showForkButton
        initialCategory={category}
        initialSearchQuery={query}
        pageSize={10}
        syncSearchToUrl
        showCreateCta={Boolean(user)}
        emptyTitle={emptyTitle}
        emptyDescription={emptyDescription}
        emptyAction={emptyAction}
      />
    </div>
  );
}
