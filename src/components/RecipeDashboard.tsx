"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  Calendar,
  Flame,
  GitCommitHorizontal,
  Plus,
  Scale,
  Search,
  Tag,
  User,
  Wheat,
} from "lucide-react";
import { RECIPE_CATEGORIES } from "@/lib/constants";
import { formatGrams } from "@/lib/formula";
import type { DashboardRecipeItem } from "@/lib/recipes-data";
import { RecipeMetadataForm } from "@/components/RecipeMetadataForm";
import { RecipeLikeButton } from "@/components/RecipeLikeButton";

interface RecipeDashboardProps {
  recipes: DashboardRecipeItem[];
  allRecipesForSearch?: DashboardRecipeItem[];
  currentUserId?: string | null;
  showAuthor?: boolean;
  initialCategory?: string;
  initialSearchQuery?: string;
  showCreateCta?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
}

const OUTCOME_BADGE: Record<string, { label: string; className: string }> = {
  excelente: {
    label: "Excelente",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  sucesso: {
    label: "Bom resultado",
    className: "bg-sky-50 text-sky-800 border-sky-200",
  },
  ajuste: {
    label: "Precisa ajuste",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  falha: {
    label: "Não deu certo",
    className: "bg-rose-50 text-rose-800 border-rose-200",
  },
};

function formatDatePt(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function RecipeDashboard({
  recipes,
  allRecipesForSearch,
  currentUserId = null,
  showAuthor = false,
  initialCategory = "Todas",
  initialSearchQuery = "",
  showCreateCta = true,
  emptyTitle,
  emptyDescription,
  emptyAction,
}: RecipeDashboardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [selectedCategory, setSelectedCategory] = useState<string>(
    initialCategory || "Todas"
  );
  const [searchQuery, setSearchQuery] = useState<string>(initialSearchQuery);
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);

  useEffect(() => {
    setSearchQuery(initialSearchQuery);
  }, [initialSearchQuery]);

  useEffect(() => {
    setSelectedCategory(initialCategory || "Todas");
  }, [initialCategory]);

  const trimmedSearch = searchQuery.trim();
  const isSearchingAllCommunity = Boolean(
    trimmedSearch.length > 0 && allRecipesForSearch
  );
  const activePool = isSearchingAllCommunity
    ? (allRecipesForSearch ?? recipes)
    : recipes;
  const hasActiveFilters =
    trimmedSearch.length > 0 || selectedCategory !== "Todas";

  const handleClearFilters = () => {
    setSelectedCategory("Todas");
    setSearchQuery("");
    if (typeof window !== "undefined") {
      const currentParams = new URLSearchParams(window.location.search);
      if (currentParams.has("q") || currentParams.has("categoria")) {
        currentParams.delete("q");
        currentParams.delete("categoria");
        const qs = currentParams.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname);
      }
    }
  };

  const categories = useMemo(() => {
    const set = new Set<string>(RECIPE_CATEGORIES);
    for (const r of activePool) {
      if (r.category) set.add(r.category);
    }
    // Keep categories that exist in recipes first, or show standard ones with counts
    return ["Todas", ...Array.from(set)];
  }, [activePool]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    counts.set("Todas", activePool.length);
    for (const r of activePool) {
      counts.set(r.category, (counts.get(r.category) ?? 0) + 1);
    }
    return counts;
  }, [activePool]);

  const filteredRecipes = useMemo(() => {
    const q = trimmedSearch.toLowerCase();
    return activePool.filter((recipe) => {
      const matchesCategory =
        selectedCategory === "Todas" || recipe.category === selectedCategory;
      const matchesQuery =
        q.length === 0 ||
        recipe.title.toLowerCase().includes(q) ||
        recipe.category.toLowerCase().includes(q) ||
        (recipe.authorUsername?.toLowerCase().includes(q.replace(/^@/, "")) ??
          false) ||
        (recipe.authorName?.toLowerCase().includes(q) ?? false) ||
        (recipe.latestCommitMessage?.toLowerCase().includes(q) ?? false) ||
        recipe.ingredientNames.some((name) => name.toLowerCase().includes(q));
      return matchesCategory && matchesQuery;
    });
  }, [activePool, selectedCategory, trimmedSearch]);

  return (
    <div className="space-y-6">
      {/* Search & Category Filter Bar */}
      <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar fórmula por nome, ingrediente, categoria ou @padeiro..."
              className="w-full rounded-lg border border-stone-200 bg-stone-50/70 py-2 pr-3 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
            />
          </div>
          <div className="text-xs font-medium text-zinc-500 tabular-nums">
            {filteredRecipes.length} de {activePool.length}{" "}
            {activePool.length === 1 ? "fórmula" : "fórmulas"}
            {isSearchingAllCommunity && activePool !== recipes && (
              <span className="ml-1.5 text-amber-700">
                (todas as públicas)
              </span>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {categories.map((cat) => {
            const count = categoryCounts.get(cat) ?? 0;
            const isActive = selectedCategory === cat;
            if (cat !== "Todas" && count === 0 && !RECIPE_CATEGORIES.includes(cat as never)) {
              return null;
            }
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  isActive
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-stone-200 bg-stone-50 text-zinc-700 hover:border-stone-300 hover:bg-stone-100"
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-stone-200/70 text-zinc-600"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Recipes List */}
      {filteredRecipes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white/70 px-6 py-12 text-center">
          <Wheat className="mx-auto h-9 w-9 text-stone-400" />
          <h3 className="mt-3 text-base font-semibold text-zinc-900">
            {activePool.length === 0 && !hasActiveFilters
              ? (emptyTitle ?? "Nenhuma fórmula cadastrada ainda")
              : "Nenhuma receita encontrada com esse filtro"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-zinc-600">
            {activePool.length === 0 && !hasActiveFilters
              ? (emptyDescription ??
                "Crie sua primeira fórmula de pão ou confeitaria para começar a acompanhar ingredientes, porcentagens e fornadas.")
              : "Tente limpar a busca ou selecionar outra categoria acima."}
          </p>
          {activePool.length === 0 && !hasActiveFilters ? (
            emptyAction ? (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {emptyAction}
              </div>
            ) : showCreateCta ? (
              <Link
                href="/recipes/new"
                className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
              >
                <Plus className="h-4 w-4" />
                Criar primeira fórmula
              </Link>
            ) : null
          ) : (
            <button
              type="button"
              onClick={handleClearFilters}
              className="mt-4 inline-flex items-center rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-sm font-medium text-zinc-700 hover:bg-stone-50"
            >
              Limpar filtros
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {filteredRecipes.map((recipe) => {
            const outcomeInfo = recipe.lastOutcome
              ? OUTCOME_BADGE[recipe.lastOutcome]
              : null;
            const isEditingThis = editingRecipeId === recipe.id;
            const isOwner = Boolean(
              currentUserId && recipe.authorId && recipe.authorId === currentUserId
            );

            return (
              <div
                key={recipe.id}
                className="group flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-5 shadow-sm transition-all hover:border-amber-600/50 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-xs font-medium text-zinc-700">
                        {recipe.category}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-xs font-semibold text-amber-900">
                        <GitCommitHorizontal className="h-3.5 w-3.5 text-amber-700" />
                        v{recipe.currentVersionNumber}
                      </span>
                      {outcomeInfo && (
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${outcomeInfo.className}`}
                        >
                          {outcomeInfo.label}
                        </span>
                      )}
                    </div>

                    {isOwner && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingRecipeId(isEditingThis ? null : recipe.id)
                        }
                        title="Renomear ou alterar categoria"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-500 transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900"
                      >
                        <Tag className="h-3 w-3" />
                        <span className="hidden sm:inline">Renomear</span>
                      </button>
                    )}
                  </div>

                  {isEditingThis && isOwner ? (
                    <div className="mt-3">
                      <RecipeMetadataForm
                        recipeId={recipe.id}
                        initialTitle={recipe.title}
                        initialCategory={recipe.category}
                        compact
                        onClose={() => setEditingRecipeId(null)}
                      />
                    </div>
                  ) : (
                    <div>
                      <Link href={`/recipes/${recipe.id}`} className="block">
                        <h2 className="pt-2 text-lg font-semibold tracking-tight text-zinc-900 group-hover:text-amber-800">
                          {recipe.title}
                        </h2>
                      </Link>

                      {(showAuthor || !isOwner) && recipe.authorUsername && (
                        <div className="mt-1 inline-flex items-center gap-1 text-xs text-zinc-500">
                          <User className="h-3 w-3 text-zinc-400" />
                          <span>por</span>
                          <Link
                            href={`/perfil/${encodeURIComponent(recipe.authorUsername)}`}
                            className="font-mono font-medium text-zinc-600 transition-colors hover:text-amber-800 hover:underline"
                          >
                            @{recipe.authorUsername}
                          </Link>
                        </div>
                      )}

                      {recipe.latestCommitMessage && (
                        <Link href={`/recipes/${recipe.id}`} className="block">
                          <p className="mt-2 line-clamp-2 rounded-lg border border-stone-100 bg-stone-50/80 px-3 py-2 text-xs text-zinc-600">
                            <span className="font-mono font-semibold text-zinc-500">
                              v{recipe.currentVersionNumber}:
                            </span>{" "}
                            {recipe.latestCommitMessage}
                          </p>
                        </Link>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-stone-100 pt-3 text-xs text-zinc-500">
                  <Link
                    href={`/recipes/${recipe.id}`}
                    className="flex flex-wrap items-center gap-3 tabular-nums hover:text-zinc-700"
                  >
                    <span className="inline-flex items-center gap-1 font-medium text-zinc-700">
                      <Scale className="h-3.5 w-3.5 text-zinc-400" />
                      {formatGrams(recipe.totalWeightGrams)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5 text-zinc-400" />
                      {recipe.ingredientCount} itens
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Flame className="h-3.5 w-3.5 text-zinc-400" />
                      {recipe.bakeLogsCount}{" "}
                      {recipe.bakeLogsCount === 1 ? "fornada" : "fornadas"}
                    </span>
                  </Link>
                  <div className="flex items-center gap-2.5">
                    <RecipeLikeButton
                      recipeId={recipe.id}
                      initialLiked={recipe.likedByCurrentUser}
                      initialCount={recipe.likesCount}
                      isAuthenticated={Boolean(currentUserId)}
                    />
                    <Link
                      href={`/recipes/${recipe.id}`}
                      className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-600"
                    >
                      <Calendar className="h-3 w-3" />
                      {formatDatePt(recipe.updatedAt)}
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
