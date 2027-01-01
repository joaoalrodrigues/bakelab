"use client";

import { Fragment, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { buildLocalizedPath, LOCALE_META, type AppLocale } from "@/i18n/routing";
import { formatEditableNumber, parseLocaleNumber } from "@/lib/locale-format";
import {
  AlertCircle,
  Coins,
  ChevronDown,
  ChevronUp,
  Droplets,
  FlaskConical,
  Layers,
  Lock,
  RotateCcw,
  Scale,
  Wheat,
  X,
} from "lucide-react";
import {
  DEFAULT_CURRENCY,
  type CurrencyCode,
} from "@/lib/constants";
import {
  computeCostPerUnit,
  computeFormulaSummary,
  computeYieldConsistency,
  formatCurrency,
  formatDelta,
  formatGrams,
  formatMultiplier,
  formatPct,
  formatYieldUnits,
  hasYieldInfo,
  scaleFactorFromTargetUnits,
  scaleFactorFromTargetWeight,
  type ComputedIngredient,
} from "@/lib/formula";
import type { VersionSnapshot } from "@/lib/diff";
import { MarkdownPreview } from "@/components/MarkdownPreview";

interface FormulaBenchViewProps {
  recipeId?: string;
  version: VersionSnapshot;
  currency?: CurrencyCode;
  showCosts?: boolean;
  canScale?: boolean;
  scaleFactor?: number;
  onScaleFactorChange?: (factor: number) => void;
  canEditYield?: boolean;
  onEditYield?: () => void;
}

const MULTIPLIER_PRESETS = [0.5, 1, 1.5, 2, 3];

export function FormulaBenchView({
  recipeId,
  version,
  currency = DEFAULT_CURRENCY,
  showCosts = false,
  canScale = true,
  scaleFactor: controlledScaleFactor,
  onScaleFactorChange,
  canEditYield = false,
  onEditYield,
}: FormulaBenchViewProps) {
  const locale = useLocale() as AppLocale;
  const intlLocale = LOCALE_META[locale].intlLocale;
  const t = useTranslations("bench");
  const tBaseModes = useTranslations("baseModes");
  const tIngTypes = useTranslations("ingredientTypes");
  const tPrefTypes = useTranslations("prefermentTypes");

  const fmtPct = (pct: number | null) => formatPct(pct, intlLocale);
  const fmtCurrency = (amount: number | null | undefined) =>
    formatCurrency(amount, currency, intlLocale);
  const fmtYieldUnits = (units: number) => formatYieldUnits(units, intlLocale);
  const fmtMultiplier = (factor: number) => formatMultiplier(factor, intlLocale);

  const formulaOptions = useMemo(
    () => ({
      percentageBaseMode: version.percentageBaseMode,
      showHydration: version.showHydration,
      prefermentGroups: version.prefermentGroups,
    }),
    [
      version.percentageBaseMode,
      version.prefermentGroups,
      version.showHydration,
    ]
  );

  const baseSummary = useMemo(
    () => computeFormulaSummary(version.ingredients, 1, formulaOptions),
    [formulaOptions, version.ingredients]
  );

  const [internalScaleFactor, setInternalScaleFactor] = useState<number>(1);
  const rawScaleFactor =
    typeof controlledScaleFactor === "number" &&
    Number.isFinite(controlledScaleFactor) &&
    controlledScaleFactor > 0
      ? controlledScaleFactor
      : internalScaleFactor;
  const scaleFactor = canScale ? rawScaleFactor : 1;

  const setScaleFactor = (nextFactor: number) => {
    setInternalScaleFactor(nextFactor);
    onScaleFactorChange?.(nextFactor);
  };
  const [multiplierInput, setMultiplierInput] = useState<string>("1");
  const [targetWeightInput, setTargetWeightInput] = useState<string>("");
  const [targetUnitsInput, setTargetUnitsInput] = useState<string>("");
  const [scaleError, setScaleError] = useState<{
    field: "multiplier" | "weight" | "units";
    message: string;
  } | null>(null);
  const [showMassPct, setShowMassPct] = useState<boolean>(
    () => baseSummary.percentageBaseMode === "custom_base"
  );
  const [preferKg, setPreferKg] = useState<boolean>(true);
  const [activeAuditCard, setActiveAuditCard] = useState<
    "totalHydration" | "finalHydration" | "flour" | "salt" | null
  >(null);

  const baseYieldUnits =
    typeof version.yieldUnits === "number" &&
    Number.isFinite(version.yieldUnits) &&
    version.yieldUnits > 0
      ? version.yieldUnits
      : null;

  const showYieldCard = hasYieldInfo(version);

  const yieldConsistency = useMemo(
    () => computeYieldConsistency(version, baseSummary.totalWeightGrams),
    [baseSummary.totalWeightGrams, version]
  );

  const scaledSummary = useMemo(
    () =>
      computeFormulaSummary(version.ingredients, scaleFactor, formulaOptions),
    [formulaOptions, scaleFactor, version.ingredients]
  );

  const percentageBaseMode = scaledSummary.percentageBaseMode;
  const showDualMassColumn =
    showMassPct && percentageBaseMode !== "total_weight";
  const primaryPctLabel =
    percentageBaseMode === "total_weight"
      ? t("colMassPct")
      : percentageBaseMode === "custom_base"
        ? t("colBasePct")
        : t("colBakersPct");
  const baseModeLabel = tBaseModes(`${percentageBaseMode}.shortLabel`);
  const footerBaseLabel =
    percentageBaseMode === "custom_base"
      ? t("footerSelectedBase")
      : scaledSummary.hasPreferment
        ? t("footerTotalFlour")
        : t("footerBaseFlour");

  const formatW = (grams: number) =>
    formatGrams(grams, { preferKg, locale: intlLocale });
  const hasOver1000g =
    baseSummary.totalWeightGrams >= 1000 ||
    scaledSummary.scaledTotalWeightGrams >= 1000;

  const hasVisiblePricing = showCosts && scaledSummary.hasPricing;
  const tableColSpan =
    3 + (showDualMassColumn ? 1 : 0) + (hasVisiblePricing ? 1 : 0);

  const renderIngredientPriceMeta = (ing: ComputedIngredient) => {
    if (!showCosts) return null;
    if (ing.isPreferment && ing.prefermentCostDetails) {
      const d = ing.prefermentCostDetails;
      if (d.flourPricePerKg === null && d.waterPricePerKg === null) {
        return null;
      }
      return (
        <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-[11px] text-zinc-500 tabular-nums">
          <span className="rounded border border-sky-200 bg-sky-50 px-1 py-0 text-[9px] font-semibold text-sky-800">
            {t("priceCompositionBadge")}
          </span>
          <span>
            {t("priceCompositionFlour", { flour: formatW(d.scaledFlourGrams) })}
            {d.flourPricePerKg !== null
              ? ` × ${fmtCurrency(d.flourPricePerKg)}/kg`
              : ""}
            {d.waterWithoutPrice
              ? t("priceCompositionWaterMissing")
              : d.waterPricePerKg !== null
                ? t("priceCompositionWater", {
                    water: formatW(d.scaledWaterGrams),
                    price: fmtCurrency(d.waterPricePerKg),
                  })
                : ""}
          </span>
        </div>
      );
    }
    if (ing.pricePerKg === null) return null;
    return (
      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-zinc-400 tabular-nums">
        <span>{fmtCurrency(ing.pricePerKg)}/kg</span>
        {ing.priceSource === "catalog" && (
          <span className="rounded border border-emerald-200 bg-emerald-50 px-1 py-0 text-[9px] font-semibold text-emerald-700">
            {t("priceCatalogBadge")}
          </span>
        )}
        {ing.priceSource === "override" && (
          <span className="rounded border border-amber-200 bg-amber-50 px-1 py-0 text-[9px] font-semibold text-amber-800">
            {t("priceOverrideBadge")}
          </span>
        )}
      </div>
    );
  };

  const renderIngredientBadges = (ing: ComputedIngredient) => (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-medium text-zinc-900">{ing.name}</span>
        {ing.isBaseFlour && percentageBaseMode !== "total_weight" && (
          <span className="whitespace-nowrap rounded border border-amber-300/80 bg-amber-100/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
            {ing.isSingleBase100 ? "100%" : t("baseBadge")}
          </span>
        )}
        {ing.isPreferment && ing.prefermentBreakdown && (
          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-900">
            <FlaskConical className="h-2.5 w-2.5 shrink-0" />
            {tPrefTypes(ing.prefermentBreakdown.prefermentType ?? "outro")}
            {ing.prefermentBreakdown.hydrationPct !== null
              ? ` · ${fmtPct(ing.prefermentBreakdown.hydrationPct)}`
              : ""}
          </span>
        )}
        {!ing.isPreferment &&
          !ing.isBaseFlour &&
          ing.effectiveIngredientType !== "other" && (
            <span className="whitespace-nowrap rounded border border-stone-200 bg-stone-50 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600">
              {tIngTypes(ing.effectiveIngredientType)}
            </span>
          )}
      </div>
      {ing.isPreferment && ing.prefermentBreakdown && (
        <div className="mt-0.5 break-words font-mono text-[11px] text-sky-800/90 tabular-nums">
          {t("prefermentFlourPlusWater", {
            flour: formatW(ing.prefermentBreakdown.scaledFlourGrams),
            water: formatW(ing.prefermentBreakdown.scaledWaterGrams),
          })}
        </div>
      )}
      {!ing.isPreferment && ing.effectiveWaterGrams > 0 && (
        <div className="mt-0.5 break-words font-mono text-[11px] text-sky-700 tabular-nums">
          {t("waterContribution", {
            water: formatW(ing.scaledEffectiveWaterGrams),
            pct: fmtPct(ing.effectiveHydrationContributionPct),
          })}
        </div>
      )}
    </>
  );

  const costPerUnit = useMemo(
    () =>
      hasVisiblePricing
        ? computeCostPerUnit(baseSummary.totalCost, baseYieldUnits)
        : null,
    [baseSummary.totalCost, baseYieldUnits, hasVisiblePricing]
  );

  const isScaled = Math.abs(scaleFactor - 1) > 0.001;

  const handleMultiplierPreset = (value: number) => {
    if (!Number.isFinite(value) || value <= 0) return;
    setScaleFactor(value);
    setMultiplierInput(formatEditableNumber(value, intlLocale, 2));
    setTargetWeightInput("");
    setTargetUnitsInput("");
    setScaleError(null);
  };

  const handleMultiplierInputChange = (raw: string) => {
    setMultiplierInput(raw);
    setTargetWeightInput("");
    setTargetUnitsInput("");

    const trimmed = raw.trim();
    if (trimmed === "") {
      setScaleError({
        field: "multiplier",
        message: t("errMultiplierEmpty"),
      });
      return;
    }

    const parsed = parseLocaleNumber(trimmed, intlLocale);
    if (parsed === null || !Number.isFinite(parsed) || parsed <= 0) {
      setScaleError({
        field: "multiplier",
        message: t("errMultiplierInvalid"),
      });
      return;
    }

    setScaleError(null);
    setScaleFactor(parsed);
  };

  const handleTargetWeightChange = (raw: string) => {
    setTargetWeightInput(raw);
    setTargetUnitsInput("");
    const trimmed = raw.trim();
    if (trimmed === "") {
      setScaleError(null);
      setScaleFactor(1);
      setMultiplierInput("1");
      return;
    }
    const parsed = parseLocaleNumber(trimmed, intlLocale);
    if (parsed === null || !Number.isFinite(parsed) || parsed <= 0) {
      setScaleError({
        field: "weight",
        message: t("errTargetWeightInvalid"),
      });
      return;
    }
    setScaleError(null);
    if (baseSummary.totalWeightGrams > 0) {
      const nextFactor = scaleFactorFromTargetWeight(
        baseSummary.totalWeightGrams,
        parsed
      );
      setScaleFactor(nextFactor);
      setMultiplierInput(formatEditableNumber(nextFactor, intlLocale, 2));
    }
  };

  const handleTargetUnitsChange = (raw: string) => {
    setTargetUnitsInput(raw);
    setTargetWeightInput("");
    const trimmed = raw.trim();
    if (trimmed === "") {
      setScaleError(null);
      setScaleFactor(1);
      setMultiplierInput("1");
      return;
    }
    const parsed = parseLocaleNumber(trimmed, intlLocale);
    if (parsed === null || !Number.isFinite(parsed) || parsed <= 0) {
      setScaleError({
        field: "units",
        message: t("errTargetUnitsInvalid"),
      });
      return;
    }
    setScaleError(null);
    if (baseYieldUnits !== null) {
      const nextFactor = scaleFactorFromTargetUnits(baseYieldUnits, parsed);
      setScaleFactor(nextFactor);
      setMultiplierInput(formatEditableNumber(nextFactor, intlLocale, 2));
    }
  };

  const resetScale = () => {
    setScaleFactor(1);
    setMultiplierInput("1");
    setTargetWeightInput("");
    setTargetUnitsInput("");
    setScaleError(null);
  };

  return (
    <div className="space-y-5">
      {/* Yield & Cost Summary Card (shown when yield or pricing info is present) */}
      {(showYieldCard || hasVisiblePricing || (canEditYield && onEditYield)) && (
        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-800">
                {showYieldCard ? (
                  <Layers className="h-3.5 w-3.5" />
                ) : (
                  <Coins className="h-3.5 w-3.5" />
                )}
              </div>
              <h3 className="text-sm font-semibold text-zinc-900">
                {showYieldCard && hasVisiblePricing
                  ? t("summaryYieldAndCost")
                  : showYieldCard
                    ? t("summaryYield")
                    : hasVisiblePricing
                      ? t("summaryCost")
                      : t("summaryYield")}
              </h3>
              {canEditYield && onEditYield && (
                <button
                  type="button"
                  onClick={onEditYield}
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900 sm:min-h-0"
                >
                  {showYieldCard ? t("editYieldButton") : t("addYieldButton")}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {baseYieldUnits !== null && (
                <div
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 ${
                    isScaled
                      ? "border-amber-300 bg-amber-50 text-amber-950"
                      : "border-stone-200 bg-stone-50 text-zinc-800"
                  }`}
                >
                  <span className="text-zinc-500">{t("portions")}</span>
                  <strong className="font-mono font-semibold tabular-nums">
                    {fmtYieldUnits(baseYieldUnits * scaleFactor)}
                  </strong>
                  {isScaled && (
                    <span className="font-mono text-[11px] text-amber-800/80 tabular-nums">
                      ({t("origPrefix")} {fmtYieldUnits(baseYieldUnits)})
                    </span>
                  )}
                </div>
              )}

              {typeof version.yieldUnitWeightGrams === "number" &&
                version.yieldUnitWeightGrams > 0 && (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-zinc-800">
                    <span className="text-zinc-500">{t("weightPerUnit")}</span>
                    <strong className="font-mono font-semibold tabular-nums">
                      {formatGrams(version.yieldUnitWeightGrams, { locale: intlLocale })}
                    </strong>
                  </div>
                )}

              {version.yieldPanSize && version.yieldPanSize.trim().length > 0 && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-zinc-800">
                  <span className="text-zinc-500">{t("pan")}</span>
                  <strong className="font-medium text-zinc-900">
                    {version.yieldPanSize.trim()}
                  </strong>
                </div>
              )}

              {hasVisiblePricing && (
                <div
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 ${
                    isScaled
                      ? "border-amber-300 bg-amber-50 text-amber-950"
                      : "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                  }`}
                >
                  <Coins className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                  <span className="text-zinc-600">
                    {isScaled ? t("scaledCostLabel") : t("totalCostLabel")}
                  </span>
                  <strong className="font-mono font-semibold tabular-nums">
                    {fmtCurrency(scaledSummary.scaledTotalCost)}
                  </strong>
                  {isScaled && (
                    <span className="font-mono text-[11px] text-amber-800/80 tabular-nums">
                      ({t("origPrefix")} {fmtCurrency(baseSummary.totalCost)})
                    </span>
                  )}
                  {!scaledSummary.hasCompletePricing && (
                    <span className="text-[11px] text-amber-800">
                      {t("partialPricing", {
                        priced: scaledSummary.pricedIngredientsCount,
                        total: scaledSummary.ingredients.length,
                      })}
                    </span>
                  )}
                </div>
              )}

              {costPerUnit !== null && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-zinc-800">
                  <span className="text-zinc-500">{t("costPerUnitLabel")}</span>
                  <strong className="font-mono font-semibold tabular-nums">
                    {fmtCurrency(costPerUnit)}
                  </strong>
                </div>
              )}
            </div>
          </div>

          {yieldConsistency.isDivergent &&
            yieldConsistency.expectedTotalGrams !== null &&
            yieldConsistency.deltaGrams !== null &&
            yieldConsistency.suggestedUnitWeightGrams !== null && (
              <div
                role="status"
                className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <p>
                  {t("yieldDivergenceDesc", {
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
                    suggested: formatGrams(
                      yieldConsistency.suggestedUnitWeightGrams,
                      { preferKg: false, locale: intlLocale }
                    ),
                  })}
                </p>
              </div>
            )}
        </div>
      )}

      {/* Baking Metrics Card (contextual: shown only when hydration applies) */}
      {scaledSummary.shouldShowHydration && (
        <div className="rounded-xl border border-sky-200/80 bg-sky-50/45 p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-sky-200 bg-white text-sky-800">
                <Droplets className="h-3.5 w-3.5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-zinc-900">
                  {t("bakingParamsTitle")}
                </h3>
                {scaledSummary.hasPreferment && (
                  <p className="text-[11px] text-zinc-600">
                    {t("bakingParamsPrefermentHint", {
                      pct: fmtPct(scaledSummary.prefermentFlourPct),
                    })}
                  </p>
                )}
              </div>
            </div>
          </div>

          {scaledSummary.undefinedHydrationItems.length > 0 && (
            <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div className="min-w-0">
                <p className="font-semibold">{t("partialHydrationTitle")}</p>
                <p className="mt-0.5 text-amber-900/90">
                  {t("partialHydrationDesc", {
                    items: scaledSummary.undefinedHydrationItems
                      .map((i) => i.name)
                      .join(", "),
                  })}
                </p>
              </div>
            </div>
          )}

          <div
            className={`grid grid-cols-2 gap-3 ${
              scaledSummary.hasPreferment ? "sm:grid-cols-4" : "sm:grid-cols-3"
            }`}
          >
            {scaledSummary.hasPreferment ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setActiveAuditCard((prev) =>
                      prev === "totalHydration" ? null : "totalHydration"
                    )
                  }
                  className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                    activeAuditCard === "totalHydration"
                      ? "border-sky-400 bg-white ring-1 ring-sky-300"
                      : "border-sky-200 bg-white hover:border-sky-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-sky-900">
                    <span>{t("totalHydrationReal")}</span>
                    {activeAuditCard === "totalHydration" ? (
                      <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                    )}
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-sky-950 tabular-nums">
                    {fmtPct(scaledSummary.totalHydrationPct)}
                  </div>
                  <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
                    {t("waterOverFlour", {
                      water: formatW(scaledSummary.scaledTotalWaterGrams),
                      flour: formatW(scaledSummary.scaledTotalFlourGrams),
                    })}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setActiveAuditCard((prev) =>
                      prev === "finalHydration" ? null : "finalHydration"
                    )
                  }
                  className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                    activeAuditCard === "finalHydration"
                      ? "border-sky-400 bg-white ring-1 ring-sky-300"
                      : "border-stone-200 bg-white hover:border-stone-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-zinc-500">
                    <span>{t("finalDoughHydration")}</span>
                    {activeAuditCard === "finalHydration" ? (
                      <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                    )}
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-semibold text-zinc-800 tabular-nums">
                    {fmtPct(scaledSummary.finalDoughHydrationPct)}
                  </div>
                  <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
                    {formatW(scaledSummary.scaledFinalDoughWaterGrams)} /{" "}
                    {formatW(scaledSummary.scaledFinalDoughFlourGrams)}
                  </div>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setActiveAuditCard((prev) =>
                    prev === "totalHydration" ? null : "totalHydration"
                  )
                }
                className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                  activeAuditCard === "totalHydration"
                    ? "border-sky-400 bg-white ring-1 ring-sky-300"
                    : "border-sky-200 bg-white hover:border-sky-300"
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-sky-900">
                  <span>{t("hydrationLabel")}</span>
                  {activeAuditCard === "totalHydration" ? (
                    <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                  )}
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-sky-950 tabular-nums">
                  {fmtPct(scaledSummary.totalHydrationPct)}
                </div>
                <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  {t("waterOnly", {
                    water: formatW(scaledSummary.scaledTotalWaterGrams),
                  })}
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setActiveAuditCard((prev) => (prev === "flour" ? null : "flour"))
              }
              className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                activeAuditCard === "flour"
                  ? "border-amber-400 bg-white ring-1 ring-amber-300"
                  : "border-stone-200 bg-white hover:border-stone-300"
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-zinc-500">
                <span>{t("totalFlourLabel")}</span>
                {activeAuditCard === "flour" ? (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                )}
              </div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-zinc-900 tabular-nums">
                {formatW(scaledSummary.scaledTotalFlourGrams)}
              </div>
              {scaledSummary.hasPreferment ? (
                <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  {t("flourPlusPref", {
                    dough: formatW(scaledSummary.scaledFinalDoughFlourGrams),
                    pref: formatW(scaledSummary.scaledPrefermentFlourGrams),
                  })}
                </div>
              ) : (
                <div className="font-mono text-[11px] text-zinc-500">
                  {t("base100Formula")}
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                setActiveAuditCard((prev) => (prev === "salt" ? null : "salt"))
              }
              className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                activeAuditCard === "salt"
                  ? "border-amber-400 bg-white ring-1 ring-amber-300"
                  : "border-stone-200 bg-white hover:border-stone-300"
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-zinc-500">
                <span>{t("saltTotalFlourLabel")}</span>
                {activeAuditCard === "salt" ? (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                )}
              </div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-zinc-900 tabular-nums">
                {fmtPct(scaledSummary.saltTotalFlourPct)}
              </div>
              {scaledSummary.totalSaltGrams > 0 ? (
                <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  {formatW(scaledSummary.scaledTotalSaltGrams)}
                  {scaledSummary.hasPreferment &&
                    scaledSummary.saltFinalDoughPct !== null && (
                      <>
                        {" "}
                        {t("massPctShort", {
                          pct: fmtPct(scaledSummary.saltFinalDoughPct),
                        })}
                      </>
                    )}
                </div>
              ) : (
                <div className="font-mono text-[11px] text-zinc-400">
                  {t("noSaltDetected")}
                </div>
              )}
            </button>
          </div>

          {activeAuditCard && (
            <div className="mt-3 rounded-lg border border-stone-200 bg-white p-3 text-xs">
              <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2">
                <span className="font-semibold text-zinc-900">
                  {activeAuditCard === "totalHydration"
                    ? t("auditTotalHydrationTitle", {
                        pct: fmtPct(scaledSummary.totalHydrationPct),
                      })
                    : activeAuditCard === "finalHydration"
                      ? t("auditFinalHydrationTitle", {
                          pct: fmtPct(scaledSummary.finalDoughHydrationPct),
                        })
                      : activeAuditCard === "flour"
                        ? t("auditFlourTitle", {
                            weight: formatW(scaledSummary.scaledTotalFlourGrams),
                          })
                        : t("auditSaltTitle", {
                            pct: fmtPct(scaledSummary.saltTotalFlourPct),
                          })}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveAuditCard(null)}
                  aria-label={t("closeAudit")}
                  className="rounded p-1 text-zinc-400 hover:bg-stone-100 hover:text-zinc-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {(activeAuditCard === "totalHydration" ||
                activeAuditCard === "finalHydration") && (
                <div className="mt-2 space-y-1 font-mono text-[11px] text-zinc-700">
                  {scaledSummary.hydrationAudit
                    .filter((e) =>
                      activeAuditCard === "finalHydration" ? e.isFinalDough : true
                    )
                    .map((entry, idx) => (
                      <div
                        key={`${entry.name}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2"
                      >
                        <span>
                          {entry.name} {formatW(entry.scaledWeightGrams)}
                          {entry.isPreferment
                            ? entry.hydrationPct !== null
                              ? ` ${t("auditPrefShort", {
                                  pct: fmtPct(entry.hydrationPct),
                                })}`
                              : ` ${t("auditPrefNoPct")}`
                            : entry.hydrationPct !== null
                              ? ` × ${fmtPct(entry.hydrationPct)}`
                              : ""}
                        </span>
                        <span className="font-semibold text-sky-900 tabular-nums">
                          {t("auditWaterEquals", {
                            water: formatW(entry.scaledWaterGrams),
                          })}
                        </span>
                      </div>
                    ))}
                  <div className="border-t border-stone-100 pt-1.5 font-semibold text-zinc-900">
                    {activeAuditCard === "finalHydration"
                      ? t("auditFinalDoughTotal", {
                          water: formatW(scaledSummary.scaledFinalDoughWaterGrams),
                          flour: formatW(scaledSummary.scaledFinalDoughFlourGrams),
                          pct: fmtPct(scaledSummary.finalDoughHydrationPct),
                        })
                      : t("auditTotalHydration", {
                          water: formatW(scaledSummary.scaledTotalWaterGrams),
                          flour: formatW(scaledSummary.scaledTotalFlourGrams),
                          pct: fmtPct(scaledSummary.totalHydrationPct),
                        })}
                  </div>
                  {scaledSummary.undefinedHydrationItems.length > 0 && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 font-sans text-[11px] font-medium text-amber-950">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                      <span>
                        {t("partialHydrationDesc", {
                          items: scaledSummary.undefinedHydrationItems
                            .map((i) => i.name)
                            .join(", "),
                        })}
                      </span>
                    </div>
                  )}
                </div>
              )}
              {activeAuditCard === "flour" && (
                <div className="mt-2 space-y-1 font-mono text-[11px] text-zinc-700">
                  {scaledSummary.flourAudit.map((entry, idx) => (
                    <div
                      key={`${entry.name}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>
                        {entry.name}
                        {entry.isPreferment ? t("auditFromPreferment") : ""}
                      </span>
                      <span className="font-semibold text-zinc-900 tabular-nums">
                        {formatW(entry.scaledFlourGrams)} (
                        {fmtPct(entry.pctOfTotalFlour)})
                      </span>
                    </div>
                  ))}
                  <div className="border-t border-stone-100 pt-1.5 font-semibold text-zinc-900">
                    {t("auditSum", {
                      weight: formatW(scaledSummary.scaledTotalFlourGrams),
                      pct: fmtPct(100),
                    })}
                  </div>
                </div>
              )}
              {activeAuditCard === "salt" && (
                <div className="mt-2 space-y-1 font-mono text-[11px] text-zinc-700">
                  {scaledSummary.saltAudit.length === 0 ? (
                    <div className="text-zinc-500">{t("auditNoSalt")}</div>
                  ) : (
                    <>
                      {scaledSummary.saltAudit.map((entry, idx) => (
                        <div
                          key={`${entry.name}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <span>{entry.name}</span>
                          <span className="font-semibold text-zinc-900 tabular-nums">
                            {formatW(entry.scaledWeightGrams)} (
                            {fmtPct(entry.pctOfTotalFlour)})
                          </span>
                        </div>
                      ))}
                      <div className="border-t border-stone-100 pt-1.5 font-semibold text-zinc-900">
                        {t("auditSaltTotal", {
                          salt: formatW(scaledSummary.scaledTotalSaltGrams),
                          flour: formatW(scaledSummary.scaledTotalFlourGrams),
                          pct: fmtPct(scaledSummary.saltTotalFlourPct),
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Kitchen Counter Scaler Bar (authenticated users) or guest CTA */}
      {canScale ? (
        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
              <Scale className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">
                {t("scaleTitle")}
              </h3>
              <p className="text-xs text-zinc-500">
                {baseYieldUnits !== null
                  ? t("scaleDescWithUnits")
                  : t("scaleDescBase")}{" "}
                <span className="font-mono font-semibold text-zinc-700">
                  v{version.versionNumber}
                </span>
                .
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Quick Multiplier Presets */}
            <div className="flex items-center rounded-lg border border-stone-200 bg-stone-50 p-0.5">
              {MULTIPLIER_PRESETS.map((preset) => {
                const active =
                  targetWeightInput === "" &&
                  targetUnitsInput === "" &&
                  Math.abs(scaleFactor - preset) < 0.001;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleMultiplierPreset(preset)}
                    className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors ${
                      active
                        ? "bg-zinc-900 text-white shadow-sm"
                        : "text-zinc-700 hover:bg-white"
                    }`}
                  >
                    {fmtMultiplier(preset)}
                  </button>
                );
              })}
            </div>

            {/* Custom Multiplier */}
            <label className="flex items-center gap-1.5 text-xs text-zinc-600">
              <span>{t("multiplierLabel")}</span>
              <input
                type="text"
                inputMode="decimal"
                value={multiplierInput}
                onChange={(e) => handleMultiplierInputChange(e.target.value)}
                aria-invalid={scaleError?.field === "multiplier"}
                className={`w-20 rounded-lg border bg-white px-2.5 py-1.5 font-mono text-base font-medium text-zinc-900 tabular-nums focus:outline-none sm:text-xs ${
                  scaleError?.field === "multiplier"
                    ? "border-rose-400 bg-rose-50/40 focus:border-rose-500"
                    : "border-stone-200 focus:border-amber-600"
                }`}
              />
            </label>

            {/* Target Total Weight */}
            <label className="flex items-center gap-1.5 text-xs text-zinc-600">
              <span>{t("targetWeightLabel")}</span>
              <input
                type="text"
                inputMode="decimal"
                placeholder={String(Math.round(scaledSummary.scaledTotalWeightGrams))}
                value={targetWeightInput}
                onChange={(e) => handleTargetWeightChange(e.target.value)}
                aria-invalid={scaleError?.field === "weight"}
                className={`w-28 rounded-lg border bg-white px-2.5 py-1.5 font-mono text-base font-medium text-zinc-900 tabular-nums placeholder:text-zinc-400 focus:outline-none sm:text-xs ${
                  scaleError?.field === "weight"
                    ? "border-rose-400 bg-rose-50/40 focus:border-rose-500"
                    : "border-stone-200 focus:border-amber-600"
                }`}
              />
            </label>

            {/* Target Units (when yieldUnits is set) */}
            {baseYieldUnits !== null && (
              <label className="flex items-center gap-1.5 text-xs text-zinc-600">
                <span>{t("targetUnitsLabel")}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder={String(baseYieldUnits)}
                  value={targetUnitsInput}
                  onChange={(e) => handleTargetUnitsChange(e.target.value)}
                  aria-invalid={scaleError?.field === "units"}
                  className={`w-24 rounded-lg border bg-white px-2.5 py-1.5 font-mono text-base font-medium text-zinc-900 tabular-nums placeholder:text-zinc-400 focus:outline-none sm:text-xs ${
                    scaleError?.field === "units"
                      ? "border-rose-400 bg-rose-50/40 focus:border-rose-500"
                      : "border-stone-200 focus:border-amber-600"
                  }`}
                />
              </label>
            )}

            {(isScaled || scaleError !== null) && (
              <button
                type="button"
                onClick={resetScale}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t("resetScale")}
              </button>
            )}
          </div>
        </div>

        {scaleError && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{scaleError.message}</span>
          </div>
        )}

        {isScaled && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
            <span>
              {t("scaledBanner", {
                mult: fmtMultiplier(scaleFactor),
                orig: formatGrams(baseSummary.totalWeightGrams, {
                  locale: intlLocale,
                }),
                scaled: formatGrams(scaledSummary.scaledTotalWeightGrams, {
                  locale: intlLocale,
                }),
              })}
              {baseYieldUnits !== null &&
                t("scaledBannerUnits", {
                  units: fmtYieldUnits(baseYieldUnits * scaleFactor),
                })}
              {hasVisiblePricing &&
                t("scaledBannerCost", {
                  cost: fmtCurrency(scaledSummary.scaledTotalCost),
                })}
              {t("scaledBannerSuffix")}
            </span>
          </div>
        )}
      </div>
      ) : (
        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/70 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-amber-800">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">
                {t("guestToolsTitle")}
              </h3>
              <p className="mt-0.5 text-xs text-zinc-600">
                {t("guestToolsDesc")}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={
                recipeId
                  ? {
                      pathname: "/login",
                      query: {
                        next: buildLocalizedPath(locale, `/recipes/${recipeId}`),
                      },
                    }
                  : "/login"
              }
              className="inline-flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100 sm:min-h-0"
            >
              {t("guestLogin")}
            </Link>
            <Link
              href={
                recipeId
                  ? {
                      pathname: "/cadastro",
                      query: {
                        next: buildLocalizedPath(locale, `/recipes/${recipeId}`),
                      },
                    }
                  : "/cadastro"
              }
              className="inline-flex min-h-[44px] items-center rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 sm:min-h-0"
            >
              {t("guestSignup")}
            </Link>
          </div>
        </div>
      )}

      {/* Main Counter Grid: Ingredients Table + Instructions */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Ingredients Card */}
        <section className="lg:col-span-5">
          <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-4 py-3">
              <div className="flex items-center gap-2">
                <Wheat className="h-4 w-4 text-amber-700" />
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900">
                    {percentageBaseMode === "total_weight"
                      ? t("formulaTotalWeightTitle")
                      : percentageBaseMode === "custom_base"
                        ? t("formulaCustomBaseTitle")
                        : t("formulaBakersPctTitle")}
                  </h2>
                  <p className="font-mono text-[10px] text-zinc-500">
                    {t("basePrefix", { mode: baseModeLabel })} ·{" "}
                    {scaledSummary.hasGroups
                      ? `${t("sectionsCount", { count: scaledSummary.groups.length })} · `
                      : ""}
                    {t("itemsCount", { count: scaledSummary.ingredients.length })}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {hasOver1000g && (
                  <button
                    type="button"
                    aria-pressed={preferKg}
                    onClick={() => setPreferKg((prev) => !prev)}
                    className={`rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                      preferKg
                        ? "border-amber-300 bg-amber-50 text-amber-950"
                        : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-100"
                    }`}
                  >
                    {preferKg ? t("kgToggleKg") : t("kgToggleGKg")}
                  </button>
                )}
                {percentageBaseMode !== "total_weight" && (
                  <button
                    type="button"
                    aria-pressed={showMassPct}
                    onClick={() => setShowMassPct((prev) => !prev)}
                    className={`rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                      showMassPct
                        ? "border-amber-300 bg-amber-50 text-amber-950"
                        : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-100"
                    }`}
                  >
                    {showMassPct ? t("hideMassPct") : t("showMassPct")}
                  </button>
                )}
              </div>
            </div>

            {/* Mobile Cards (< md): zero horizontal scrolling on narrow viewports */}
            <div className="divide-y divide-stone-100 md:hidden">
              {scaledSummary.hasGroups
                ? scaledSummary.groups.map((group) => (
                    <div key={group.key}>
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 px-3.5 py-2 ${
                          group.isPrefermentGroup
                            ? "bg-sky-50/75"
                            : "bg-stone-100/85"
                        }`}
                      >
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-zinc-800 uppercase">
                            {group.isPrefermentGroup ? (
                              <FlaskConical className="h-3.5 w-3.5 shrink-0 text-sky-700" />
                            ) : (
                              <Layers className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                            )}
                            <span className="break-words">
                              {group.name ?? t("ungrouped")}
                            </span>
                          </span>
                          {group.isPrefermentGroup && (
                            <span className="rounded-full border border-sky-200 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-900">
                              {t("prefermentBadge")}
                              {group.prefermentHydrationPct !== null && (
                                <>
                                  {" "}
                                  {t("hydrShort", {
                                    pct: fmtPct(group.prefermentHydrationPct),
                                  })}
                                </>
                              )}
                              {group.prefermentPffPct !== null && (
                                <>
                                  {" "}
                                  {t("pffShort", {
                                    pct: fmtPct(group.prefermentPffPct),
                                  })}
                                </>
                              )}
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[11px] text-zinc-500">
                          {t("itemsCount", {
                            count: group.ingredients.length,
                          })}
                        </span>
                      </div>

                      <div className="divide-y divide-stone-100">
                        {group.ingredients.map((ing, idx) => (
                          <div
                            key={ing.id ?? `${group.key}-${ing.name}-${idx}`}
                            className={`space-y-1.5 px-3.5 py-3 ${
                              ing.isPreferment
                                ? "bg-sky-50/35"
                                : ing.isBaseFlour &&
                                    percentageBaseMode !== "total_weight"
                                  ? "bg-amber-50/35"
                                  : "bg-white"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                {renderIngredientBadges(ing)}
                                {renderIngredientPriceMeta(ing)}
                              </div>
                              <div className="shrink-0 text-right font-mono tabular-nums">
                                <div
                                  className={`text-base font-semibold ${
                                    isScaled ? "text-amber-900" : "text-zinc-900"
                                  }`}
                                >
                                  {formatW(ing.scaledWeightGrams)}
                                </div>
                                {isScaled && (
                                  <div className="text-[11px] text-zinc-400">
                                    {t("origPrefix")} {formatW(ing.weightGrams)}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono text-xs tabular-nums">
                              <div className="flex flex-wrap items-center gap-x-2.5 text-zinc-600">
                                <span>
                                  {primaryPctLabel}:{" "}
                                  <strong className="font-semibold text-zinc-800">
                                    {fmtPct(ing.bakersPct)}
                                  </strong>
                                </span>
                                {showDualMassColumn && (
                                  <span className="text-zinc-500">
                                    {t("colMassPct")}: {fmtPct(ing.massPct)}
                                  </span>
                                )}
                              </div>
                              {hasVisiblePricing && ing.scaledCost !== null && (
                                <span
                                  className={`font-semibold ${
                                    isScaled ? "text-amber-900" : "text-zinc-800"
                                  }`}
                                >
                                  {fmtCurrency(ing.scaledCost)}
                                  {isScaled && (
                                    <span className="ml-1 text-[10px] font-normal text-zinc-400">
                                      ({t("origPrefix")} {fmtCurrency(ing.cost)})
                                    </span>
                                  )}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 bg-stone-50/80 px-3.5 py-2 text-xs">
                        <span className="min-w-0 font-semibold text-zinc-600">
                          {t("subtotalPrefix", {
                            name: group.name ?? t("ungrouped"),
                          })}
                        </span>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono tabular-nums">
                          <span
                            className={`font-semibold ${
                              isScaled ? "text-amber-900" : "text-zinc-800"
                            }`}
                          >
                            {formatGrams(group.scaledSubtotalWeightGrams, {
                              locale: intlLocale,
                            })}
                          </span>
                          <span className="font-semibold text-zinc-600">
                            {fmtPct(group.subtotalBakersPct)}
                          </span>
                          {hasVisiblePricing && group.scaledSubtotalCost !== null && (
                            <span
                              className={`font-semibold ${
                                isScaled ? "text-amber-900" : "text-zinc-800"
                              }`}
                            >
                              {fmtCurrency(group.scaledSubtotalCost)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                : scaledSummary.ingredients.map((ing, idx) => (
                    <div
                      key={ing.id ?? `${ing.name}-${idx}`}
                      className={`space-y-1.5 px-3.5 py-3 ${
                        ing.isPreferment
                          ? "bg-sky-50/35"
                          : ing.isBaseFlour &&
                              percentageBaseMode !== "total_weight"
                            ? "bg-amber-50/35"
                            : "bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {renderIngredientBadges(ing)}
                          {renderIngredientPriceMeta(ing)}
                        </div>
                        <div className="shrink-0 text-right font-mono tabular-nums">
                          <div
                            className={`text-base font-semibold ${
                              isScaled ? "text-amber-900" : "text-zinc-900"
                            }`}
                          >
                            {formatW(ing.scaledWeightGrams)}
                          </div>
                          {isScaled && (
                            <div className="text-[11px] text-zinc-400">
                              {t("origPrefix")} {formatW(ing.weightGrams)}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono text-xs tabular-nums">
                        <div className="flex flex-wrap items-center gap-x-2.5 text-zinc-600">
                          <span>
                            {primaryPctLabel}:{" "}
                            <strong className="font-semibold text-zinc-800">
                              {fmtPct(ing.bakersPct)}
                            </strong>
                          </span>
                          {showDualMassColumn && (
                            <span className="text-zinc-500">
                              {t("colMassPct")}: {fmtPct(ing.massPct)}
                            </span>
                          )}
                        </div>
                        {hasVisiblePricing && ing.scaledCost !== null && (
                          <span
                            className={`font-semibold ${
                              isScaled ? "text-amber-900" : "text-zinc-800"
                            }`}
                          >
                            {fmtCurrency(ing.scaledCost)}
                            {isScaled && (
                              <span className="ml-1 text-[10px] font-normal text-zinc-400">
                                ({t("origPrefix")} {fmtCurrency(ing.cost)})
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}

              {/* Mobile Totals Footer */}
              <div className="space-y-1.5 border-t border-stone-200 bg-stone-50/90 px-3.5 py-3 text-xs">
                {percentageBaseMode !== "total_weight" && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-zinc-600">
                      {footerBaseLabel}
                    </span>
                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      <span className="font-semibold text-zinc-800">
                        {formatW(scaledSummary.scaledBaseWeightGrams)}
                      </span>
                      <span className="font-semibold text-amber-800">
                        {scaledSummary.hasValidBase ? fmtPct(100) : "—"}
                      </span>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap items-start justify-between gap-2 border-t border-stone-200/80 pt-2">
                  <span className="font-semibold text-zinc-900">
                    {t("footerTotalDoughWeight")}
                  </span>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-base font-bold text-zinc-900">
                      {formatGrams(scaledSummary.scaledTotalWeightGrams, {
                        locale: intlLocale,
                      })}
                    </div>
                    {hasVisiblePricing && (
                      <div
                        className={`text-xs font-bold ${
                          isScaled ? "text-amber-900" : "text-zinc-900"
                        }`}
                      >
                        {fmtCurrency(scaledSummary.scaledTotalCost)}
                        {costPerUnit !== null && (
                          <span className="ml-1 text-[11px] font-normal text-zinc-500">
                            {t("perUnitSuffix", {
                              price: fmtCurrency(costPerUnit),
                            })}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-stone-200 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
                    <th className="px-4 py-2.5">{t("colIngredient")}</th>
                    <th className="px-3 py-2.5 text-right">{t("colWeight")}</th>
                    <th className="px-3 py-2.5 text-right">{primaryPctLabel}</th>
                    {showDualMassColumn && (
                      <th className="px-3 py-2.5 text-right">{t("colMassPct")}</th>
                    )}
                    {hasVisiblePricing && (
                      <th className="px-4 py-2.5 text-right">{t("colCost")}</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {scaledSummary.hasGroups
                    ? scaledSummary.groups.map((group) => (
                        <Fragment key={group.key}>
                          <tr
                            className={`border-t border-stone-200 ${
                              group.isPrefermentGroup
                                ? "bg-sky-50/75"
                                : "bg-stone-100/85"
                            }`}
                          >
                            <td colSpan={tableColSpan} className="px-4 py-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-zinc-800 uppercase">
                                    {group.isPrefermentGroup ? (
                                      <FlaskConical className="h-3.5 w-3.5 text-sky-700" />
                                    ) : (
                                      <Layers className="h-3.5 w-3.5 text-amber-700" />
                                    )}
                                    {group.name ?? t("ungrouped")}
                                  </span>
                                  {group.isPrefermentGroup && (
                                    <span className="rounded-full border border-sky-200 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-900">
                                      {t("prefermentBadge")}
                                      {group.prefermentHydrationPct !== null && (
                                        <>
                                          {" "}
                                          {t("hydrShort", {
                                            pct: fmtPct(group.prefermentHydrationPct),
                                          })}
                                        </>
                                      )}
                                      {group.prefermentPffPct !== null && (
                                        <>
                                          {" "}
                                          {t("pffShort", {
                                            pct: fmtPct(group.prefermentPffPct),
                                          })}
                                        </>
                                      )}
                                    </span>
                                  )}
                                </div>
                                <span className="font-mono text-[11px] text-zinc-500">
                                  {t("itemsCount", {
                                    count: group.ingredients.length,
                                  })}
                                </span>
                              </div>
                            </td>
                          </tr>
                          {group.ingredients.map((ing, idx) => (
                            <tr
                              key={ing.id ?? `${group.key}-${ing.name}-${idx}`}
                              className={
                                ing.isPreferment
                                  ? "bg-sky-50/35"
                                  : ing.isBaseFlour &&
                                      percentageBaseMode !== "total_weight"
                                    ? "bg-amber-50/35"
                                    : "hover:bg-stone-50/60"
                              }
                            >
                              <td className="px-4 py-3">
                                {renderIngredientBadges(ing)}
                                {renderIngredientPriceMeta(ing)}
                              </td>
                              <td className="px-3 py-3 text-right font-mono tabular-nums">
                                <span
                                  className={`text-base font-semibold ${
                                    isScaled ? "text-amber-900" : "text-zinc-900"
                                  }`}
                                >
                                  {formatW(ing.scaledWeightGrams)}
                                </span>
                                {isScaled && (
                                  <div className="text-[11px] text-zinc-400">
                                    {t("origPrefix")} {formatW(ing.weightGrams)}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-3 text-right font-mono text-xs font-medium text-zinc-600 tabular-nums">
                                {fmtPct(ing.bakersPct)}
                              </td>
                              {showDualMassColumn && (
                                <td className="px-3 py-3 text-right font-mono text-xs text-zinc-500 tabular-nums">
                                  {fmtPct(ing.massPct)}
                                </td>
                              )}
                              {hasVisiblePricing && (
                                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                                  {ing.scaledCost !== null ? (
                                    <>
                                      <span
                                        className={`font-semibold ${
                                          isScaled
                                            ? "text-amber-900"
                                            : "text-zinc-800"
                                        }`}
                                      >
                                        {fmtCurrency(ing.scaledCost)}
                                      </span>
                                      {isScaled && (
                                        <div className="text-[11px] text-zinc-400">
                                          {t("origPrefix")}{" "}
                                          {fmtCurrency(ing.cost)}
                                        </div>
                                      )}
                                    </>
                                  ) : (
                                    <span className="text-zinc-300">—</span>
                                  )}
                                </td>
                              )}
                            </tr>
                          ))}
                          <tr className="bg-stone-50/75 text-xs">
                            <td className="px-4 py-2 font-semibold text-zinc-600">
                              {t("subtotalPrefix", {
                                name: group.name ?? t("ungrouped"),
                              })}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              <span
                                className={`font-semibold ${
                                  isScaled ? "text-amber-900" : "text-zinc-800"
                                }`}
                              >
                                {formatGrams(group.scaledSubtotalWeightGrams, {
                                  locale: intlLocale,
                                })}
                              </span>
                              {isScaled && (
                                <div className="text-[10px] text-zinc-400">
                                  {t("origPrefix")}{" "}
                                  {formatGrams(group.subtotalWeightGrams, {
                                    locale: intlLocale,
                                  })}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold text-zinc-600 tabular-nums">
                              {fmtPct(group.subtotalBakersPct)}
                            </td>
                            {showDualMassColumn && (
                              <td className="px-3 py-2 text-right font-mono text-zinc-500 tabular-nums">
                                {fmtPct(group.subtotalMassPct)}
                              </td>
                            )}
                            {hasVisiblePricing && (
                              <td className="px-4 py-2 text-right font-mono tabular-nums">
                                {group.scaledSubtotalCost !== null ? (
                                  <>
                                    <span
                                      className={`font-semibold ${
                                        isScaled
                                          ? "text-amber-900"
                                          : "text-zinc-800"
                                      }`}
                                    >
                                      {fmtCurrency(group.scaledSubtotalCost)}
                                    </span>
                                    {isScaled && (
                                      <div className="text-[10px] text-zinc-400">
                                        {t("origPrefix")}{" "}
                                        {fmtCurrency(group.subtotalCost)}
                                      </div>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-zinc-300">—</span>
                                )}
                              </td>
                            )}
                          </tr>
                        </Fragment>
                      ))
                    : scaledSummary.ingredients.map((ing, idx) => (
                        <tr
                          key={ing.id ?? `${ing.name}-${idx}`}
                          className={
                            ing.isPreferment
                              ? "bg-sky-50/35"
                              : ing.isBaseFlour &&
                                  percentageBaseMode !== "total_weight"
                                ? "bg-amber-50/35"
                                : "hover:bg-stone-50/60"
                          }
                        >
                          <td className="px-4 py-3">
                            {renderIngredientBadges(ing)}
                            {renderIngredientPriceMeta(ing)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            <span
                              className={`text-base font-semibold ${
                                isScaled ? "text-amber-900" : "text-zinc-900"
                              }`}
                            >
                              {formatW(ing.scaledWeightGrams)}
                            </span>
                            {isScaled && (
                              <div className="text-[11px] text-zinc-400">
                                {t("origPrefix")} {formatW(ing.weightGrams)}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-xs font-medium text-zinc-600 tabular-nums">
                            {fmtPct(ing.bakersPct)}
                          </td>
                          {showDualMassColumn && (
                            <td className="px-3 py-3 text-right font-mono text-xs text-zinc-500 tabular-nums">
                              {fmtPct(ing.massPct)}
                            </td>
                          )}
                          {hasVisiblePricing && (
                            <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                              {ing.scaledCost !== null ? (
                                <>
                                  <span
                                    className={`font-semibold ${
                                      isScaled
                                        ? "text-amber-900"
                                        : "text-zinc-800"
                                    }`}
                                  >
                                    {fmtCurrency(ing.scaledCost)}
                                  </span>
                                  {isScaled && (
                                    <div className="text-[11px] text-zinc-400">
                                      {t("origPrefix")} {fmtCurrency(ing.cost)}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <span className="text-zinc-300">—</span>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                </tbody>
                <tfoot className="border-t border-stone-200 bg-stone-50/90 text-xs">
                  {percentageBaseMode !== "total_weight" && (
                    <tr>
                      <td className="px-4 py-2.5 font-medium text-zinc-600">
                        {footerBaseLabel}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-zinc-800 tabular-nums">
                        {formatW(scaledSummary.scaledBaseWeightGrams)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-amber-800 tabular-nums">
                        {scaledSummary.hasValidBase ? fmtPct(100) : "—"}
                      </td>
                      {showDualMassColumn && (
                        <td className="px-3 py-2.5 text-right font-mono text-zinc-500 tabular-nums">
                          {scaledSummary.totalWeightGrams > 0 &&
                          scaledSummary.baseWeightGrams > 0
                            ? fmtPct(
                                (scaledSummary.baseWeightGrams /
                                  scaledSummary.totalWeightGrams) *
                                  100
                              )
                            : "—"}
                        </td>
                      )}
                      {hasVisiblePricing && <td className="px-4 py-2.5" />}
                    </tr>
                  )}
                  <tr className="border-t border-stone-200/80">
                    <td className="px-4 py-3 font-semibold text-zinc-900">
                      {t("footerTotalDoughWeight")}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-base font-bold text-zinc-900 tabular-nums">
                      {formatGrams(scaledSummary.scaledTotalWeightGrams, {
                        locale: intlLocale,
                      })}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-zinc-500 tabular-nums">
                      {scaledSummary.hasValidBase &&
                      scaledSummary.baseWeightGrams > 0
                        ? fmtPct(
                            (scaledSummary.totalWeightGrams /
                              scaledSummary.baseWeightGrams) *
                              100
                          )
                        : "—"}
                    </td>
                    {showDualMassColumn && (
                      <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-zinc-700 tabular-nums">
                        {scaledSummary.totalWeightGrams > 0 ? fmtPct(100) : "—"}
                      </td>
                    )}
                    {hasVisiblePricing && (
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <div
                          className={`text-sm font-bold ${
                            isScaled ? "text-amber-900" : "text-zinc-900"
                          }`}
                        >
                          {fmtCurrency(scaledSummary.scaledTotalCost)}
                        </div>
                        {costPerUnit !== null && (
                          <div className="text-[11px] font-normal text-zinc-500">
                            {t("perUnitSuffix", {
                              price: fmtCurrency(costPerUnit),
                            })}
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </section>

        {/* Method & Fermentation Notes Card */}
        <section className="lg:col-span-7">
          <div className="h-full rounded-xl border border-stone-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-stone-200 bg-stone-50/80 px-5 py-3">
              <h2 className="text-sm font-semibold text-zinc-900">
                {t("methodTitle")}
              </h2>
              <span className="text-xs font-medium text-zinc-500">
                {t("methodSubtitle")}
              </span>
            </div>
            <div className="p-5 sm:p-6">
              <MarkdownPreview content={version.instructions} />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
