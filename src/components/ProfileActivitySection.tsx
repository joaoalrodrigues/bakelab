"use client";

import { useMemo, useState } from "react";
import {
  BookPlus,
  Clock,
  Flame,
  GitCommitHorizontal,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import { normalizeCategoryKey } from "@/lib/categories";
import { formatShortMonthDate } from "@/lib/locale-format";
import type {
  ContributionHeatmapData,
  ProfileActivityItem,
  ProfileActivityType,
} from "@/lib/profile-data";
import { ProfileContributionHeatmap } from "@/components/ProfileContributionHeatmap";

interface ProfileActivitySectionProps {
  heatmap: ContributionHeatmapData;
  recentActivities: ProfileActivityItem[];
}

type ActivityFilter = "all" | ProfileActivityType;

const OUTCOME_CLASS: Record<string, string> = {
  excelente: "bg-emerald-50 text-emerald-800 border-emerald-200",
  sucesso: "bg-sky-50 text-sky-800 border-sky-200",
  ajuste: "bg-amber-50 text-amber-800 border-amber-200",
  falha: "bg-rose-50 text-rose-800 border-rose-200",
};

function formatDateKeyLabel(dateKey: string, intlLocale: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, (month || 1) - 1, day || 1));
  return formatShortMonthDate(date, intlLocale, "UTC");
}

export function ProfileActivitySection({
  heatmap,
  recentActivities,
}: ProfileActivitySectionProps) {
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("profile");
  const tCat = useTranslations("categories");
  const tOutcomes = useTranslations("outcomes");

  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<ActivityFilter>("all");
  const [showAll, setShowAll] = useState(false);

  const filteredActivities = useMemo(() => {
    return recentActivities.filter((item) => {
      if (selectedDateKey && item.dateKey !== selectedDateKey) {
        return false;
      }
      if (typeFilter !== "all" && item.type !== typeFilter) {
        return false;
      }
      return true;
    });
  }, [recentActivities, selectedDateKey, typeFilter]);

  const visibleActivities = showAll
    ? filteredActivities
    : filteredActivities.slice(0, 8);
  const hasMore = filteredActivities.length > 8;

  const filterButtons: Array<{ value: ActivityFilter; label: string }> = [
    { value: "all", label: t("activityFilterAll") },
    { value: "recipe_created", label: t("activityFilterRecipes") },
    { value: "version_commit", label: t("activityFilterVersions") },
    { value: "bake_log", label: t("activityFilterBakes") },
  ];

  return (
    <div className="space-y-6">
      <ProfileContributionHeatmap
        heatmap={heatmap}
        selectedDateKey={selectedDateKey}
        onSelectDateKey={(key) => {
          setSelectedDateKey(key);
          setShowAll(false);
        }}
      />

      {/* Recent Activities Timeline */}
      <section aria-labelledby="atividades-recentes-heading" className="space-y-3.5">
        <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <Clock className="h-4 w-4 text-zinc-500" />
            <h2
              id="atividades-recentes-heading"
              className="text-base font-semibold tracking-tight text-zinc-900"
            >
              {t("activityTitle")}
            </h2>
            {selectedDateKey && (
              <button
                type="button"
                onClick={() => setSelectedDateKey(null)}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
              >
                <span>
                  {t("activitySelectedDay", {
                    date: formatDateKeyLabel(selectedDateKey, intlLocale),
                  })}
                </span>
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label={t("activityFilterAria")}
            className="inline-flex flex-wrap gap-1"
          >
            {filterButtons.map((btn) => {
              const isActive = typeFilter === btn.value;
              return (
                <button
                  key={btn.value}
                  type="button"
                  onClick={() => {
                    setTypeFilter(btn.value);
                    setShowAll(false);
                  }}
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                    isActive
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-50 hover:text-zinc-900"
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        </div>

        {filteredActivities.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 bg-white/75 px-5 py-8 text-center text-sm text-zinc-500">
            {selectedDateKey ? (
              <div className="space-y-2">
                <p>
                  {t("activityEmptyDay", {
                    date: formatDateKeyLabel(selectedDateKey, intlLocale),
                  })}
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(null)}
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-0"
                >
                  {t("activityShowAllRecent")}
                </button>
              </div>
            ) : (
              <p>{t("activityEmptyFiltered")}</p>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
            <ol className="relative space-y-5 border-l border-stone-200 pl-6">
              {visibleActivities.map((activity) => {
                const outcomeClass = activity.outcome
                  ? OUTCOME_CLASS[activity.outcome]
                  : null;
                const catKey = normalizeCategoryKey(activity.recipeCategory);
                const catLabel = catKey
                  ? tCat(catKey)
                  : activity.recipeCategory;

                return (
                  <li key={activity.id} className="relative">
                    {/* Timeline Node Icon */}
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[35px] top-0.5 flex h-6 w-6 items-center justify-center rounded-full border ${
                        activity.type === "recipe_created"
                          ? "border-amber-200 bg-amber-50 text-amber-700"
                          : activity.type === "version_commit"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-sky-200 bg-sky-50 text-sky-700"
                      }`}
                    >
                      {activity.type === "recipe_created" && (
                        <BookPlus className="h-3.5 w-3.5" />
                      )}
                      {activity.type === "version_commit" && (
                        <GitCommitHorizontal className="h-3.5 w-3.5" />
                      )}
                      {activity.type === "bake_log" && (
                        <Flame className="h-3.5 w-3.5" />
                      )}
                    </span>

                    <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-baseline">
                      <div className="text-sm text-zinc-700">
                        {activity.type === "recipe_created" && (
                          <>
                            {t("activityCreated")}{" "}
                            <Link
                              href={{
                                pathname: "/recipes/[id]",
                                params: { id: activity.recipeId },
                              }}
                              className="font-semibold text-zinc-900 hover:text-amber-800 hover:underline"
                            >
                              {activity.recipeTitle}
                            </Link>
                            <span className="ml-2 inline-block rounded-md border border-stone-200 bg-stone-50 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600">
                              {catLabel}
                            </span>
                          </>
                        )}

                        {activity.type === "version_commit" && (
                          <>
                            {t("activityCommittedPrefix")}{" "}
                            <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-amber-900">
                              v{activity.versionNumber}
                            </span>{" "}
                            {t("activityCommittedIn")}{" "}
                            <Link
                              href={{
                                pathname: "/recipes/[id]",
                                params: { id: activity.recipeId },
                              }}
                              className="font-semibold text-zinc-900 hover:text-amber-800 hover:underline"
                            >
                              {activity.recipeTitle}
                            </Link>
                          </>
                        )}

                        {activity.type === "bake_log" && (
                          <>
                            {t("activityBaked")}{" "}
                            <Link
                              href={{
                                pathname: "/recipes/[id]",
                                params: { id: activity.recipeId },
                              }}
                              className="font-semibold text-zinc-900 hover:text-amber-800 hover:underline"
                            >
                              {activity.recipeTitle}
                            </Link>
                            {activity.versionNumber !== undefined && (
                              <span className="ml-1.5 font-mono text-xs text-zinc-500">
                                (v{activity.versionNumber})
                              </span>
                            )}
                            {outcomeClass && activity.outcome && (
                              <span
                                className={`ml-2 inline-block rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${outcomeClass}`}
                              >
                                {tOutcomes(
                                  activity.outcome as
                                    | "excelente"
                                    | "sucesso"
                                    | "ajuste"
                                    | "falha"
                                )}
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      <time
                        dateTime={activity.date}
                        className="shrink-0 text-xs text-zinc-400 tabular-nums"
                      >
                        {formatShortMonthDate(activity.date, intlLocale, "UTC")}
                      </time>
                    </div>

                    {activity.type === "version_commit" &&
                      activity.commitMessage && (
                        <p className="mt-1.5 rounded-lg border border-stone-100 bg-stone-50/80 px-3 py-1.5 text-xs text-zinc-600">
                          {activity.commitMessage}
                        </p>
                      )}

                    {activity.type === "bake_log" && activity.notes && (
                      <p className="mt-1.5 line-clamp-2 rounded-lg border border-stone-100 bg-stone-50/80 px-3 py-1.5 text-xs text-zinc-600">
                        “{activity.notes}”
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>

            {hasMore && (
              <div className="mt-5 flex justify-center border-t border-stone-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAll((prev) => !prev)}
                  className="min-h-[44px] rounded-lg border border-stone-200 bg-stone-50 px-4 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-stone-100 sm:min-h-0"
                >
                  {showAll
                    ? t("activityShowLess")
                    : t("activityShowMore", {
                        count: filteredActivities.length - 8,
                      })}
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
