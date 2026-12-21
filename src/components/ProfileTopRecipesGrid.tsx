"use client";

import { useMemo, useState } from "react";
import {
  BookOpen,
  Calendar,
  Flame,
  GitCommitHorizontal,
  Plus,
  Scale,
  Sparkles,
  Wheat,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import { normalizeCategoryKey } from "@/lib/categories";
import { formatGrams } from "@/lib/formula";
import { formatShortMonthDate } from "@/lib/locale-format";
import type { DashboardRecipeItem } from "@/lib/recipes-data";
import { RecipeLikeButton } from "@/components/RecipeLikeButton";

interface ProfileTopRecipesGridProps {
  recipes: DashboardRecipeItem[];
  currentUserId: string | null;
  isOwner: boolean;
  profileName: string;
}

type RecipeSortMode = "top" | "recent";

const OUTCOME_CLASS: Record<string, string> = {
  excelente: "bg-emerald-50 text-emerald-800 border-emerald-200",
  sucesso: "bg-sky-50 text-sky-800 border-sky-200",
  ajuste: "bg-amber-50 text-amber-800 border-amber-200",
  falha: "bg-rose-50 text-rose-800 border-rose-200",
};

export function ProfileTopRecipesGrid({
  recipes,
  currentUserId,
  isOwner,
  profileName,
}: ProfileTopRecipesGridProps) {
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("profile");
  const tCommon = useTranslations("common");
  const tHome = useTranslations("home");
  const tExplore = useTranslations("explore");
  const tCat = useTranslations("categories");
  const tOutcomes = useTranslations("outcomes");

  const [sortMode, setSortMode] = useState<RecipeSortMode>("top");
  const [showAll, setShowAll] = useState(false);

  const orderedRecipes = useMemo(() => {
    const copy = [...recipes];
    if (sortMode === "recent") {
      copy.sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
    } else {
      copy.sort((a, b) => {
        const likesDiff = b.likesCount - a.likesCount;
        if (likesDiff !== 0) return likesDiff;
        return (
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      });
    }
    return copy;
  }, [recipes, sortMode]);

  const visibleRecipes = showAll ? orderedRecipes : orderedRecipes.slice(0, 6);
  const hasMore = orderedRecipes.length > 6;

  return (
    <section aria-labelledby="principais-receitas-heading" className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-700" />
          <h2
            id="principais-receitas-heading"
            className="text-base font-semibold tracking-tight text-zinc-900"
          >
            {t("topRecipesHeading")}
          </h2>
          <span className="rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 font-mono text-xs text-zinc-600 tabular-nums">
            {recipes.length}
          </span>
        </div>

        {recipes.length > 1 && (
          <div
            role="group"
            aria-label={t("topRecipesSortAria")}
            className="inline-flex rounded-lg border border-stone-200 bg-white p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => setSortMode("top")}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                sortMode === "top"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              {t("topRecipesSortTop")}
            </button>
            <button
              type="button"
              onClick={() => setSortMode("recent")}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                sortMode === "recent"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              {t("topRecipesSortRecent")}
            </button>
          </div>
        )}
      </div>

      {recipes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white/80 px-6 py-10 text-center">
          <Wheat className="mx-auto h-8 w-8 text-stone-400" />
          <h3 className="mt-3 text-sm font-semibold text-zinc-900">
            {isOwner
              ? t("topRecipesEmptyOwnerTitle")
              : t("topRecipesEmptyOtherTitle", { name: profileName })}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-zinc-500">
            {isOwner
              ? t("topRecipesEmptyOwnerDesc")
              : t("topRecipesEmptyOtherDesc")}
          </p>
          {isOwner && (
            <Link
              href="/recipes/new"
              className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white shadow-sm hover:bg-zinc-800 sm:min-h-0"
            >
              <Plus className="h-3.5 w-3.5" />
              {tExplore("dashboardCreateFirst")}
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-3.5 sm:grid-cols-2">
            {visibleRecipes.map((recipe) => {
              const outcomeClass = recipe.lastOutcome
                ? OUTCOME_CLASS[recipe.lastOutcome]
                : null;
              const catKey = normalizeCategoryKey(recipe.category);
              const catLabel = catKey ? tCat(catKey) : recipe.category;

              return (
                <article
                  key={recipe.id}
                  className="group flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-4 shadow-sm transition-all hover:border-amber-600/50"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                          {catLabel}
                        </span>
                        <span
                          title={tHome("landingVersionTooltip", {
                            version: recipe.currentVersionNumber,
                          })}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900"
                        >
                          <GitCommitHorizontal className="h-3 w-3 text-amber-700" />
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

                      <RecipeLikeButton
                        recipeId={recipe.id}
                        initialLiked={recipe.likedByCurrentUser}
                        initialCount={recipe.likesCount}
                        isAuthenticated={Boolean(currentUserId)}
                      />
                    </div>

                    <Link
                      href={{
                        pathname: "/recipes/[id]",
                        params: { id: recipe.id },
                      }}
                      className="block"
                    >
                      <h3 className="mt-2.5 text-base font-semibold tracking-tight text-zinc-900 group-hover:text-amber-800">
                        {recipe.title}
                      </h3>

                      {recipe.latestCommitMessage && (
                        <p className="mt-2 line-clamp-2 rounded-lg border border-stone-100 bg-stone-50/80 px-2.5 py-1.5 text-xs text-zinc-600">
                          <span className="font-mono font-semibold text-zinc-500">
                            v{recipe.currentVersionNumber}:
                          </span>{" "}
                          {recipe.latestCommitMessage}
                        </p>
                      )}
                    </Link>
                  </div>

                  <Link
                    href={{
                      pathname: "/recipes/[id]",
                      params: { id: recipe.id },
                    }}
                    className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5 text-[11px] text-zinc-500 tabular-nums hover:text-zinc-700"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1 font-medium text-zinc-700">
                        <Scale className="h-3 w-3 text-zinc-400" />
                        {formatGrams(recipe.totalWeightGrams, {
                          locale: intlLocale,
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="h-3 w-3 text-zinc-400" />
                        {tHome("landingItemsCount", {
                          count: recipe.ingredientCount,
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Flame className="h-3 w-3 text-zinc-400" />
                        {tCommon("bakesCount", { count: recipe.bakeLogsCount })}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-zinc-400">
                      <Calendar className="h-3 w-3" />
                      {formatShortMonthDate(recipe.updatedAt, intlLocale, "UTC")}
                    </span>
                  </Link>
                </article>
              );
            })}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setShowAll((prev) => !prev)}
                className="min-h-[44px] rounded-lg border border-stone-200 bg-white px-4 py-1.5 text-xs font-medium text-zinc-700 shadow-sm transition-colors hover:bg-stone-50 sm:min-h-0"
              >
                {showAll
                  ? t("topRecipesShowLess")
                  : t("topRecipesShowAll", { count: orderedRecipes.length })}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
