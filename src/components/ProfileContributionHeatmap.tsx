"use client";

import { useMemo, useState } from "react";
import { Activity, BookOpen, Flame, GitCommitHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import type {
  ContributionDay,
  ContributionHeatmapData,
} from "@/lib/profile-data";

interface ProfileContributionHeatmapProps {
  heatmap: ContributionHeatmapData;
  selectedDateKey: string | null;
  onSelectDateKey: (dateKey: string | null) => void;
}

const LEVEL_CLASSES: Record<ContributionDay["level"], string> = {
  0: "bg-stone-100 border-stone-200/80 hover:border-stone-400",
  1: "bg-emerald-200 border-emerald-300/80 hover:border-emerald-500",
  2: "bg-emerald-400 border-emerald-500/80 hover:border-emerald-700",
  3: "bg-emerald-600 border-emerald-700/80 hover:border-emerald-900",
  4: "bg-emerald-800 border-emerald-900/80 hover:border-zinc-900",
};

export function ProfileContributionHeatmap({
  heatmap,
  selectedDateKey,
  onSelectDateKey,
}: ProfileContributionHeatmapProps) {
  const t = useTranslations("profile");
  const tCommon = useTranslations("common");
  const [hoveredDay, setHoveredDay] = useState<ContributionDay | null>(null);

  const weekdayLabels: Array<{ row: number; label: string }> = [
    { row: 1, label: t("heatmapWeekdayMon") },
    { row: 3, label: t("heatmapWeekdayWed") },
    { row: 5, label: t("heatmapWeekdayFri") },
  ];

  const describeDaySummary = (day: ContributionDay): string => {
    if (day.total === 0) {
      return t("heatmapNoneOnDay", { date: day.label });
    }
    const parts: string[] = [];
    if (day.recipesCount > 0) {
      parts.push(t("heatmapRecipesCount", { count: day.recipesCount }));
    }
    if (day.versionsCount > 0) {
      parts.push(tCommon("versionsCount", { count: day.versionsCount }));
    }
    if (day.bakeLogsCount > 0) {
      parts.push(tCommon("bakesCount", { count: day.bakeLogsCount }));
    }
    return t("heatmapDaySummary", {
      total: t("heatmapContributionsCount", { count: day.total }),
      date: day.label,
      parts: parts.join(", "),
    });
  };

  const selectedDay = useMemo(() => {
    if (!selectedDateKey) return null;
    for (const week of heatmap.weeks) {
      for (const day of week) {
        if (day.dateKey === selectedDateKey) {
          return day;
        }
      }
    }
    return null;
  }, [heatmap.weeks, selectedDateKey]);

  const monthByWeekIndex = useMemo(() => {
    const map = new Map<number, string>();
    for (const item of heatmap.monthLabels) {
      map.set(item.weekIndex, item.label);
    }
    return map;
  }, [heatmap.monthLabels]);

  const activeDay = hoveredDay ?? selectedDay;

  return (
    <section
      aria-labelledby="contribuicoes-heading"
      className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm"
    >
      {/* Header & Breakdown */}
      <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-700" />
          <h2
            id="contribuicoes-heading"
            className="text-base font-semibold tracking-tight text-zinc-900 tabular-nums"
          >
            {t("heatmapHeading", {
              count: t("heatmapContributionsCount", {
                count: heatmap.totalContributions,
              }),
            })}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-600 tabular-nums">
          <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5">
            <BookOpen className="h-3 w-3 text-amber-700" />
            {t("heatmapRecipesCount", { count: heatmap.recipesCreatedCount })}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5">
            <GitCommitHorizontal className="h-3 w-3 text-emerald-700" />
            {tCommon("versionsCount", { count: heatmap.versionsCommittedCount })}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5">
            <Flame className="h-3 w-3 text-sky-700" />
            {tCommon("bakesCount", { count: heatmap.bakeLogsCount })}
          </span>
        </div>
      </div>

      {/* Heatmap Matrix */}
      <div className="mt-4 overflow-x-auto pb-1">
        <div className="inline-flex flex-col gap-1.5">
          {/* Month labels row */}
          <div className="flex items-center pl-8">
            <div className="flex gap-[3px]">
              {heatmap.weeks.map((_, weekIndex) => {
                const label = monthByWeekIndex.get(weekIndex);
                return (
                  <div
                    key={weekIndex}
                    className="relative h-4 w-[13px] text-[10px] font-medium text-zinc-500"
                  >
                    {label && (
                      <span className="absolute left-0 top-0 whitespace-nowrap">
                        {label}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Weekday labels + Week columns */}
          <div className="flex items-start gap-1.5">
            <div className="flex w-6 flex-col gap-[3px] text-right text-[10px] leading-[13px] text-zinc-400">
              {Array.from({ length: 7 }).map((_, rowIndex) => {
                const item = weekdayLabels.find((w) => w.row === rowIndex);
                return (
                  <span key={rowIndex} className="h-[13px]">
                    {item?.label ?? ""}
                  </span>
                );
              })}
            </div>

            <div
              role="grid"
              aria-label={t("heatmapAria")}
              className="flex gap-[3px]"
            >
              {heatmap.weeks.map((week, weekIndex) => (
                <div key={weekIndex} role="row" className="flex flex-col gap-[3px]">
                  {week.map((day) => {
                    if (day.isOutOfRange || day.isFuture) {
                      return (
                        <span
                          key={day.dateKey}
                          aria-hidden="true"
                          className="h-[13px] w-[13px]"
                        />
                      );
                    }

                    const isSelected = selectedDateKey === day.dateKey;
                    const tooltipText = describeDaySummary(day);

                    return (
                      <button
                        key={day.dateKey}
                        type="button"
                        role="gridcell"
                        title={tooltipText}
                        aria-label={tooltipText}
                        aria-pressed={isSelected}
                        onMouseEnter={() => setHoveredDay(day)}
                        onMouseLeave={() => setHoveredDay(null)}
                        onFocus={() => setHoveredDay(day)}
                        onBlur={() => setHoveredDay(null)}
                        onClick={() =>
                          onSelectDateKey(isSelected ? null : day.dateKey)
                        }
                        className={`h-[13px] w-[13px] rounded-[3px] border transition-colors ${
                          LEVEL_CLASSES[day.level]
                        } ${
                          isSelected
                            ? "ring-2 ring-zinc-900 ring-offset-1"
                            : ""
                        }`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Footer: Active Day Details & Intensity Legend */}
      <div className="mt-3 flex flex-col justify-between gap-2 border-t border-stone-100 pt-3 text-xs text-zinc-500 sm:flex-row sm:items-center">
        <p className="min-h-[1rem] text-zinc-600">
          {activeDay ? (
            describeDaySummary(activeDay)
          ) : (
            <span>
              {t("heatmapRange", {
                start: heatmap.rangeStartLabel,
                end: heatmap.rangeEndLabel,
              })}{" "}
              <strong className="font-medium text-zinc-700 tabular-nums">
                {t("heatmapActiveDaysCount", { count: heatmap.activeDaysCount })}
              </strong>
            </span>
          )}
        </p>

        <div className="flex shrink-0 items-center gap-1.5 text-[11px] text-zinc-500">
          <span>{t("heatmapLess")}</span>
          {([0, 1, 2, 3, 4] as const).map((level) => (
            <span
              key={level}
              aria-hidden="true"
              className={`h-3 w-3 rounded-[3px] border ${LEVEL_CLASSES[level]}`}
            />
          ))}
          <span>{t("heatmapMore")}</span>
        </div>
      </div>
    </section>
  );
}
