"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname as useRawPathname, useRouter as useRawRouter } from "next/navigation";
import {
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Flame,
  GitCommitHorizontal,
  GitFork,
  Globe,
  Lock,
  Plus,
  Scale,
  Search,
  Tag,
  User,
  Wheat,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import {
  findMatchingCategoryValues,
  normalizeCategoryKey,
} from "@/lib/categories";
import { RECIPE_CATEGORIES } from "@/lib/constants";
import { formatGrams } from "@/lib/formula";
import {
  getIngredientSearchSpec,
  matchesIngredientSearchSpec,
} from "@/lib/ingredient-defaults";
import { formatShortMonthDate } from "@/lib/locale-format";
import type { DashboardRecipeItem } from "@/lib/recipes-data";
import { RecipeMetadataForm } from "@/components/RecipeMetadataForm";
import { RecipeLikeButton } from "@/components/RecipeLikeButton";

interface RecipeDashboardProps {
  recipes: DashboardRecipeItem[];
  allRecipesForSearch?: DashboardRecipeItem[];
  currentUserId?: string | null;
  showAuthor?: boolean;
  showForkButton?: boolean;
  initialCategory?: string;
  initialSearchQuery?: string;
  pageSize?: number;
  syncSearchToUrl?: boolean;
  showCreateCta?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
}

const OUTCOME_CLASS: Record<string, string> = {
  excelente: "bg-emerald-50 text-emerald-800 border-emerald-200",
  sucesso: "bg-sky-50 text-sky-800 border-sky-200",
  ajuste: "bg-amber-50 text-amber-800 border-amber-200",
  falha: "bg-rose-50 text-rose-800 border-rose-200",
};

function getVisiblePageNumbers(
  current: number,
  total: number
): Array<number | "..."> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }

  const pages: Array<number | "..."> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) {
    pages.push("...");
  }
  for (let p = start; p <= end; p++) {
    pages.push(p);
  }
  if (end < total - 1) {
    pages.push("...");
  }
  pages.push(total);

  return pages;
}

function normalizeSelectedCategory(raw?: string | null): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || trimmed === "all" || trimmed === "Todas" || trimmed === "All") {
    return "all";
  }
  return normalizeCategoryKey(trimmed) ?? trimmed;
}

export function RecipeDashboard({
  recipes,
  allRecipesForSearch,
  currentUserId = null,
  showAuthor = false,
  showForkButton = false,
  initialCategory = "all",
  initialSearchQuery = "",
  pageSize,
  syncSearchToUrl = false,
  showCreateCta = true,
  emptyTitle,
  emptyDescription,
  emptyAction,
}: RecipeDashboardProps) {
  const rawRouter = useRawRouter();
  const rawPathname = useRawPathname();
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("explore");
  const tCommon = useTranslations("common");
  const tCat = useTranslations("categories");
  const tHome = useTranslations("home");
  const tOutcomes = useTranslations("outcomes");

  const [selectedCategory, setSelectedCategory] = useState<string>(
    normalizeSelectedCategory(initialCategory)
  );
  const [searchQuery, setSearchQuery] = useState<string>(initialSearchQuery);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const lastUrlQueryRef = useRef<string>(initialSearchQuery);

  const getCategoryLabel = (rawCat: string): string => {
    if (rawCat === "all") return tCommon("all");
    const key = normalizeCategoryKey(rawCat);
    return key ? tCat(key) : rawCat;
  };

  useEffect(() => {
    if (initialSearchQuery !== lastUrlQueryRef.current) {
      lastUrlQueryRef.current = initialSearchQuery;
      setSearchQuery(initialSearchQuery);
    }
  }, [initialSearchQuery]);

  useEffect(() => {
    setSelectedCategory(normalizeSelectedCategory(initialCategory));
  }, [initialCategory]);

  const trimmedSearch = searchQuery.trim();

  useEffect(() => {
    if (!syncSearchToUrl) return;
    if (trimmedSearch === lastUrlQueryRef.current.trim()) return;

    const timer = window.setTimeout(() => {
      lastUrlQueryRef.current = trimmedSearch;
      if (typeof window === "undefined") return;
      const params = new URLSearchParams(window.location.search);
      if (trimmedSearch.length > 0) {
        params.set("q", trimmedSearch);
        params.delete("aba");
      } else {
        params.delete("q");
      }
      const qs = params.toString();
      rawRouter.replace(qs ? `${rawPathname}?${qs}` : rawPathname, {
        scroll: false,
      });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [trimmedSearch, syncSearchToUrl, rawPathname, rawRouter]);

  const isSearchingAllCommunity = Boolean(
    trimmedSearch.length > 0 && allRecipesForSearch
  );
  const activePool = isSearchingAllCommunity
    ? (allRecipesForSearch ?? recipes)
    : recipes;
  const hasActiveFilters =
    trimmedSearch.length > 0 || selectedCategory !== "all";

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, trimmedSearch, recipes]);

  const handleClearFilters = () => {
    lastUrlQueryRef.current = "";
    setSelectedCategory("all");
    setSearchQuery("");
    setCurrentPage(1);
    if (typeof window !== "undefined") {
      const currentParams = new URLSearchParams(window.location.search);
      if (currentParams.has("q") || currentParams.has("categoria")) {
        currentParams.delete("q");
        currentParams.delete("categoria");
        const qs = currentParams.toString();
        rawRouter.replace(qs ? `${rawPathname}?${qs}` : rawPathname, {
          scroll: false,
        });
      }
    }
  };

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    counts.set("all", activePool.length);
    for (const r of activePool) {
      const normalized = normalizeCategoryKey(r.category) ?? r.category;
      counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
    }
    return counts;
  }, [activePool]);

  const categories = useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();

    for (const std of RECIPE_CATEGORIES) {
      if ((categoryCounts.get(std) ?? 0) > 0 || selectedCategory === std) {
        ordered.push(std);
        seen.add(std);
      }
    }

    for (const r of activePool) {
      const normalized = normalizeCategoryKey(r.category) ?? r.category;
      if (normalized && !seen.has(normalized)) {
        ordered.push(normalized);
        seen.add(normalized);
      }
    }

    if (
      selectedCategory !== "all" &&
      selectedCategory.trim().length > 0 &&
      !seen.has(selectedCategory)
    ) {
      ordered.push(selectedCategory);
    }

    return ["all", ...ordered];
  }, [activePool, categoryCounts, selectedCategory]);

  const filteredRecipes = useMemo(() => {
    const q = trimmedSearch.toLowerCase();
    const searchSpec = q
      ? getIngredientSearchSpec(trimmedSearch)
      : { terms: [], excludeTerms: [] };
    const matchedCatValues = q
      ? new Set(findMatchingCategoryValues(trimmedSearch).map((v) => v.toLowerCase()))
      : new Set<string>();

    return activePool.filter((recipe) => {
      const recipeCat = normalizeCategoryKey(recipe.category) ?? recipe.category;
      const matchesCategory =
        selectedCategory === "all" || recipeCat === selectedCategory;
      const matchesQuery =
        q.length === 0 ||
        (searchSpec.excludeTerms.length > 0
          ? matchesIngredientSearchSpec(recipe.title, searchSpec)
          : recipe.title.toLowerCase().includes(q)) ||
        recipe.category.toLowerCase().includes(q) ||
        recipeCat.toLowerCase().includes(q) ||
        matchedCatValues.has(recipe.category.toLowerCase()) ||
        matchedCatValues.has(recipeCat.toLowerCase()) ||
        (recipe.authorUsername?.toLowerCase().includes(q.replace(/^@/, "")) ??
          false) ||
        (recipe.authorName?.toLowerCase().includes(q) ?? false) ||
        (recipe.latestCommitMessage
          ? searchSpec.excludeTerms.length > 0
            ? matchesIngredientSearchSpec(recipe.latestCommitMessage, searchSpec)
            : recipe.latestCommitMessage.toLowerCase().includes(q)
          : false) ||
        recipe.ingredientNames.some((name) =>
          searchSpec.excludeTerms.length > 0
            ? matchesIngredientSearchSpec(name, searchSpec)
            : name.toLowerCase().includes(q) ||
              matchesIngredientSearchSpec(name, searchSpec)
        );
      return matchesCategory && matchesQuery;
    });
  }, [activePool, selectedCategory, trimmedSearch]);

  const totalPages = pageSize
    ? Math.max(1, Math.ceil(filteredRecipes.length / pageSize))
    : 1;
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRecipes = useMemo(() => {
    if (!pageSize) return filteredRecipes;
    const start = (safePage - 1) * pageSize;
    return filteredRecipes.slice(start, start + pageSize);
  }, [filteredRecipes, pageSize, safePage]);

  const rangeStart = pageSize ? (safePage - 1) * pageSize + 1 : 1;
  const rangeEnd = pageSize
    ? Math.min(safePage * pageSize, filteredRecipes.length)
    : filteredRecipes.length;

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
              placeholder={t("dashboardSearchPlaceholder")}
              aria-label={t("dashboardSearchAria")}
              className="w-full rounded-lg border border-stone-200 bg-stone-50/70 py-2 pr-3 pl-9 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none sm:text-sm"
            />
          </div>
          <div className="text-xs font-medium text-zinc-500 tabular-nums">
            {t("dashboardCountOf", {
              filtered: filteredRecipes.length,
              total: tCommon("formulasCount", { count: activePool.length }),
            })}
            {isSearchingAllCommunity && activePool !== recipes && (
              <span className="ml-1.5 text-amber-700">
                {t("dashboardAllPublic")}
              </span>
            )}
          </div>
        </div>

        {categories.length > 1 && (
          <div
            role="group"
            aria-label={t("dashboardCategoryAria")}
            className="mt-3 flex flex-wrap gap-1.5"
          >
            {categories.map((cat) => {
              const count = categoryCounts.get(cat) ?? 0;
              const isActive = selectedCategory === cat;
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
                  <span>{getCategoryLabel(cat)}</span>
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
        )}
      </div>

      {/* Recipes List */}
      {filteredRecipes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white/70 px-6 py-12 text-center">
          <Wheat className="mx-auto h-9 w-9 text-stone-400" />
          <h3 className="mt-3 text-base font-semibold text-zinc-900">
            {activePool.length === 0 && !hasActiveFilters
              ? (emptyTitle ?? t("dashboardEmptyOwnTitle"))
              : t("dashboardEmptyFilteredTitle")}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-zinc-600">
            {activePool.length === 0 && !hasActiveFilters
              ? (emptyDescription ?? t("dashboardEmptyOwnDesc"))
              : t("dashboardEmptyFilteredDesc")}
          </p>
          {activePool.length === 0 && !hasActiveFilters ? (
            emptyAction ? (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {emptyAction}
              </div>
            ) : showCreateCta ? (
              <Link
                href="/recipes/new"
                className="mt-5 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 sm:min-h-0"
              >
                <Plus className="h-4 w-4" />
                {t("dashboardCreateFirst")}
              </Link>
            ) : null
          ) : (
            <button
              type="button"
              onClick={handleClearFilters}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-sm font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-0"
            >
              {tCommon("clearFilters")}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-3.5 sm:grid-cols-2">
            {paginatedRecipes.map((recipe) => {
              const outcomeClass = recipe.lastOutcome
                ? OUTCOME_CLASS[recipe.lastOutcome]
                : null;
              const isEditingThis = editingRecipeId === recipe.id;
              const isOwner = Boolean(
                currentUserId &&
                  recipe.authorId &&
                  recipe.authorId === currentUserId
              );
              const catLabel = getCategoryLabel(recipe.category);

              return (
                <div
                  key={recipe.id}
                  className="group flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-5 shadow-sm transition-all hover:border-amber-600/50 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-xs font-medium text-zinc-700">
                          {catLabel}
                        </span>
                        <span
                          title={
                            recipe.contentLocale === "en"
                              ? t("cardLangTooltipEn")
                              : t("cardLangTooltipPt")
                          }
                          className="rounded-md border border-stone-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-500 uppercase"
                        >
                          {recipe.contentLocale === "en"
                            ? t("cardLangEn")
                            : t("cardLangPt")}
                        </span>
                        {isOwner && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                              recipe.isPublic
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : "border-stone-300 bg-stone-100 text-zinc-700"
                            }`}
                          >
                            {recipe.isPublic ? (
                              <>
                                <Globe className="h-3 w-3 text-emerald-700" />
                                {t("cardPublicBadge")}
                              </>
                            ) : (
                              <>
                                <Lock className="h-3 w-3 text-zinc-600" />
                                {t("cardPrivateBadge")}
                              </>
                            )}
                          </span>
                        )}
                        <span
                          title={tHome("landingVersionTooltip", {
                            version: recipe.currentVersionNumber,
                          })}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900"
                        >
                          <GitCommitHorizontal className="h-3.5 w-3.5 text-amber-700" />
                          <span>
                            {tHome("landingVersionBadge")}{" "}
                            <span className="font-mono">
                              v{recipe.currentVersionNumber}
                            </span>
                          </span>
                        </span>
                        {outcomeClass && recipe.lastOutcome && (
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${outcomeClass}`}
                          >
                            {tOutcomes(
                              recipe.lastOutcome as
                                | "excelente"
                                | "sucesso"
                                | "ajuste"
                                | "falha"
                            )}
                          </span>
                        )}
                      </div>

                      {isOwner && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingRecipeId(isEditingThis ? null : recipe.id)
                          }
                          title={t("cardRenameTooltip")}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-500 transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900"
                        >
                          <Tag className="h-3 w-3" />
                          <span className="hidden sm:inline">
                            {t("cardRename")}
                          </span>
                        </button>
                      )}
                    </div>

                    {isEditingThis && isOwner ? (
                      <div className="mt-3">
                        <RecipeMetadataForm
                          recipeId={recipe.id}
                          initialTitle={recipe.title}
                          initialCategory={recipe.category}
                          initialContentLocale={recipe.contentLocale}
                          compact
                          onClose={() => setEditingRecipeId(null)}
                        />
                      </div>
                    ) : (
                      <div>
                        <Link
                          href={{
                            pathname: "/recipes/[id]",
                            params: { id: recipe.id },
                          }}
                          className="block"
                        >
                          <h2 className="pt-2 text-lg font-semibold tracking-tight text-zinc-900 group-hover:text-amber-800">
                            {recipe.title}
                          </h2>
                        </Link>

                        {(showAuthor || !isOwner) && recipe.authorUsername && (
                          <div className="mt-1 inline-flex items-center gap-1 text-xs text-zinc-500">
                            <User className="h-3 w-3 text-zinc-400" />
                            <span>{t("cardBy")}</span>
                            <Link
                              href={{
                                pathname: "/perfil/[username]",
                                params: { username: recipe.authorUsername },
                              }}
                              className="font-mono font-medium text-zinc-600 transition-colors hover:text-amber-800 hover:underline"
                            >
                              @{recipe.authorUsername}
                            </Link>
                          </div>
                        )}

                        {recipe.latestCommitMessage && (
                          <Link
                            href={{
                              pathname: "/recipes/[id]",
                              params: { id: recipe.id },
                            }}
                            className="block"
                          >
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
                      href={{
                        pathname: "/recipes/[id]",
                        params: { id: recipe.id },
                      }}
                      className="flex flex-wrap items-center gap-3 tabular-nums hover:text-zinc-700"
                    >
                      <span className="inline-flex items-center gap-1 font-medium text-zinc-700">
                        <Scale className="h-3.5 w-3.5 text-zinc-400" />
                        {formatGrams(recipe.totalWeightGrams, {
                          locale: intlLocale,
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="h-3.5 w-3.5 text-zinc-400" />
                        {tHome("landingItemsCount", {
                          count: recipe.ingredientCount,
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Flame className="h-3.5 w-3.5 text-zinc-400" />
                        {tCommon("bakesCount", { count: recipe.bakeLogsCount })}
                      </span>
                    </Link>
                    <div className="flex items-center gap-2.5">
                      <RecipeLikeButton
                        recipeId={recipe.id}
                        initialLiked={recipe.likedByCurrentUser}
                        initialCount={recipe.likesCount}
                        isAuthenticated={Boolean(currentUserId)}
                      />
                      {showForkButton && Boolean(currentUserId) && !isOwner ? (
                        <Link
                          href={{
                            pathname: "/recipes/new",
                            query: { forkFrom: recipe.id },
                          }}
                          title={t("cardForkTooltip")}
                          className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50/80 px-2 py-0.5 text-xs font-medium text-zinc-600 tabular-nums transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900"
                        >
                          <GitFork className="h-3.5 w-3.5" />
                          <span>Fork</span>
                          {recipe.forksCount > 0 && (
                            <span className="font-mono text-[11px] text-zinc-500">
                              {recipe.forksCount}
                            </span>
                          )}
                        </Link>
                      ) : (
                        recipe.forksCount > 0 && (
                          <span
                            title={tCommon("forksCount", {
                              count: recipe.forksCount,
                            })}
                            className="inline-flex items-center gap-1 text-xs text-zinc-500 tabular-nums"
                          >
                            <GitFork className="h-3.5 w-3.5 text-zinc-400" />
                            {recipe.forksCount}
                          </span>
                        )
                      )}
                      <Link
                        href={{
                          pathname: "/recipes/[id]",
                          params: { id: recipe.id },
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-600"
                      >
                        <Calendar className="h-3 w-3" />
                        {formatShortMonthDate(recipe.updatedAt, intlLocale)}
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {pageSize && totalPages > 1 && (
            <nav
              aria-label={t("paginationAria")}
              className="flex flex-col items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm sm:flex-row"
            >
              <p className="text-xs text-zinc-500 tabular-nums">
                {t("paginationShowing", {
                  start: rangeStart,
                  end: rangeEnd,
                  total: tCommon("formulasCount", {
                    count: filteredRecipes.length,
                  }),
                })}
              </p>

              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  {t("paginationPrev")}
                </button>

                {getVisiblePageNumbers(safePage, totalPages).map((item, idx) =>
                  item === "..." ? (
                    <span
                      key={`ellipsis-${idx}`}
                      className="px-2 text-xs text-zinc-400"
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setCurrentPage(item)}
                      aria-current={item === safePage ? "page" : undefined}
                      className={`min-h-[44px] min-w-[2.5rem] rounded-lg px-2.5 py-1.5 text-xs font-medium tabular-nums transition-colors sm:min-h-0 sm:min-w-[2rem] ${
                        item === safePage
                          ? "bg-zinc-900 text-white"
                          : "border border-stone-200 bg-white text-zinc-700 hover:bg-stone-50"
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}

                <button
                  type="button"
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={safePage >= totalPages}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0"
                >
                  {t("paginationNext")}
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
