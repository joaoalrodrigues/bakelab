"use client";

import { AlertTriangle, ChevronDown, ChevronUp, Layers, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import {
  computeYieldConsistency,
  formatDelta,
  formatGrams,
  formatYieldSummary,
} from "@/lib/formula";
import {
  formatEditableNumber,
  formatPerUnitSuffix,
  parseLocaleNumber,
} from "@/lib/locale-format";

interface YieldSectionProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  yieldUnits: string;
  yieldUnitWeightGrams: string;
  yieldPanSize: string;
  totalWeightGrams: number;
  onChangeUnits: (value: string) => void;
  onChangeUnitWeight: (value: string) => void;
  onChangePanSize: (value: string) => void;
  onClearYield: () => void;
}

export function YieldSection({
  isOpen,
  onToggleOpen,
  yieldUnits,
  yieldUnitWeightGrams,
  yieldPanSize,
  totalWeightGrams,
  onChangeUnits,
  onChangeUnitWeight,
  onChangePanSize,
  onClearYield,
}: YieldSectionProps) {
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("editor");
  const tCommon = useTranslations("common");

  const parsedUnits = parseInt(yieldUnits.trim(), 10);
  const parsedUnitWeight = parseLocaleNumber(yieldUnitWeightGrams, intlLocale);
  const validUnits =
    Number.isFinite(parsedUnits) && parsedUnits > 0 ? parsedUnits : null;
  const validUnitWeight =
    parsedUnitWeight !== null && parsedUnitWeight > 0
      ? parsedUnitWeight
      : null;
  const yieldConsistency = computeYieldConsistency(
    {
      yieldUnits: validUnits,
      yieldUnitWeightGrams: validUnitWeight,
    },
    totalWeightGrams
  );
  const summaryText = formatYieldSummary(
    {
      yieldUnits: validUnits,
      yieldUnitWeightGrams: validUnitWeight,
      yieldPanSize: yieldPanSize.trim() || null,
    },
    1,
    intlLocale
  );
  const suggestedWeightLabel =
    yieldConsistency.suggestedUnitWeightGrams !== null
      ? formatGrams(yieldConsistency.suggestedUnitWeightGrams, {
          preferKg: false,
          locale: intlLocale,
        })
      : null;
  const handleApplySuggestedWeight = () => {
    if (yieldConsistency.suggestedUnitWeightGrams === null) return;
    onChangeUnitWeight(
      formatEditableNumber(
        yieldConsistency.suggestedUnitWeightGrams,
        intlLocale,
        1
      )
    );
  };

  const hasAnyValue =
    yieldUnits.trim() !== "" ||
    yieldUnitWeightGrams.trim() !== "" ||
    yieldPanSize.trim() !== "";

  if (!isOpen) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50/60 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Layers className="h-3.5 w-3.5 text-amber-700" />
          <span className="font-semibold text-zinc-700">{t("yieldTitle")}</span>
          {summaryText ? (
            <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-900">
              {summaryText}
            </span>
          ) : (
            <span className="text-zinc-500">{tCommon("optional")}</span>
          )}
          {yieldConsistency.isDivergent &&
            yieldConsistency.deltaGrams !== null && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-950">
                <AlertTriangle className="h-3 w-3 shrink-0 text-amber-700" />
                {formatDelta(yieldConsistency.deltaGrams, "g", intlLocale)}
              </span>
            )}
        </div>

        <button
          type="button"
          onClick={onToggleOpen}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-stone-100 sm:min-h-0"
        >
          <span>{summaryText ? tCommon("edit") : `+ ${t("yieldTitle")}`}</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-stone-200 bg-stone-50/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-amber-700" />
          <span className="text-xs font-semibold text-zinc-800">
            {t("yieldTitle")}
          </span>
          <span className="rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-500">
            {tCommon("optional")}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {Number.isFinite(parsedUnits) &&
            parsedUnits > 0 &&
            totalWeightGrams > 0 &&
            yieldUnitWeightGrams.trim() === "" && (
              <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                ~{" "}
                <strong className="text-zinc-700">
                  {formatGrams(totalWeightGrams / parsedUnits, {
                    locale: intlLocale,
                  })}
                </strong>
                {formatPerUnitSuffix(intlLocale)}
              </span>
            )}

          {hasAnyValue && (
            <button
              type="button"
              onClick={onClearYield}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-500 hover:bg-stone-200/70 hover:text-zinc-800 sm:min-h-0"
            >
              <X className="h-3 w-3" />
              {tCommon("clearFilters")}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleOpen}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-stone-100 sm:min-h-0"
          >
            <span>{tCommon("close")}</span>
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-3">
          <label
            htmlFor="yield-units"
            className="block text-xs font-medium text-zinc-700"
          >
            {t("yieldUnitsLabel")}
          </label>
          <input
            id="yield-units"
            type="text"
            inputMode="numeric"
            value={yieldUnits}
            onChange={(e) => onChangeUnits(e.target.value)}
            placeholder="12"
            className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-mono text-base text-zinc-900 tabular-nums placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none sm:text-sm"
          />
        </div>

        <div className="lg:col-span-3">
          <label
            htmlFor="yield-unit-weight"
            className="block text-xs font-medium text-zinc-700"
          >
            {t("yieldUnitWeightLabel")}
          </label>
          <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
            <input
              id="yield-unit-weight"
              type="text"
              inputMode="decimal"
              value={yieldUnitWeightGrams}
              onChange={(e) => onChangeUnitWeight(e.target.value)}
              placeholder="80"
              className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-3 font-mono text-base text-zinc-900 tabular-nums placeholder:text-zinc-400 focus:outline-none sm:text-sm"
            />
            <span className="shrink-0 pr-3 font-mono text-xs text-zinc-400 select-none">
              g
            </span>
          </div>
        </div>

        <div className="sm:col-span-2 lg:col-span-6">
          <label
            htmlFor="yield-pan-size"
            className="block text-xs font-medium text-zinc-700"
          >
            {t("yieldPanLabel")}
          </label>
          <input
            id="yield-pan-size"
            type="text"
            maxLength={120}
            value={yieldPanSize}
            onChange={(e) => onChangePanSize(e.target.value)}
            placeholder={t("yieldPanPlaceholder")}
            className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none sm:text-sm"
          />
        </div>
      </div>

      {yieldConsistency.isDivergent &&
        yieldConsistency.expectedTotalGrams !== null &&
        yieldConsistency.deltaGrams !== null &&
        suggestedWeightLabel && (
          <div
            role="status"
            className="mt-3 flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <p>
                {t("yieldDivergenceWarning", {
                  expected: formatGrams(yieldConsistency.expectedTotalGrams, {
                    preferKg: false,
                    locale: intlLocale,
                  }),
                  actual: formatGrams(yieldConsistency.actualTotalGrams, {
                    preferKg: false,
                    locale: intlLocale,
                  }),
                  delta: formatDelta(
                    yieldConsistency.deltaGrams,
                    "g",
                    intlLocale
                  ),
                })}
              </p>
            </div>
            <button
              type="button"
              onClick={handleApplySuggestedWeight}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-md border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 sm:min-h-0"
            >
              {t("yieldUpdateUnitWeightCta", { weight: suggestedWeightLabel })}
            </button>
          </div>
        )}
    </div>
  );
}
