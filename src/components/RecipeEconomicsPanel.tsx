"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import { getCurrencyMeta, type CurrencyCode } from "@/lib/constants";
import {
  formatCurrency,
  formatMultiplier,
  formatPct,
} from "@/lib/formula";
import {
  formatEditableNumber,
  parseLocaleNumber,
} from "@/lib/locale-format";
import {
  computeRecipeEconomics,
  MAX_OVERHEAD_PCT,
  MAX_TARGET_MARGIN_PCT,
  type RecipeEconomicsFields,
} from "@/lib/pricing";
import { updateRecipeEconomicsAction } from "@/app/pro-finance-actions";

export interface RecipeEconomicsPanelProps {
  recipeId: string;
  ingredientCostPerBatch: number | null;
  yieldUnits: number | null;
  scaleFactor: number;
  currency: CurrencyCode;
  initialEconomics: RecipeEconomicsFields;
  onEditYield?: () => void;
}

const MARGIN_PRESETS = [50, 60, 70] as const;

export function RecipeEconomicsPanel({
  recipeId,
  ingredientCostPerBatch,
  yieldUnits,
  scaleFactor,
  currency,
  initialEconomics,
  onEditYield,
}: RecipeEconomicsPanelProps) {
  const router = useRouter();
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("economics");
  const tCommon = useTranslations("common");
  const currencyMeta = useMemo(() => getCurrencyMeta(currency), [currency]);

  const [isOpen, setIsOpen] = useState(true);
  const [packagingInput, setPackagingInput] = useState(() =>
    initialEconomics.packagingCostPerBatch !== null
      ? formatEditableNumber(initialEconomics.packagingCostPerBatch, intlLocale, 2)
      : ""
  );
  const [laborInput, setLaborInput] = useState(() =>
    initialEconomics.laborCostPerBatch !== null
      ? formatEditableNumber(initialEconomics.laborCostPerBatch, intlLocale, 2)
      : ""
  );
  const [overheadInput, setOverheadInput] = useState(() =>
    initialEconomics.overheadPct !== null
      ? formatEditableNumber(initialEconomics.overheadPct, intlLocale, 1)
      : ""
  );
  const [targetMarginInput, setTargetMarginInput] = useState(() =>
    initialEconomics.targetMarginPct !== null
      ? formatEditableNumber(initialEconomics.targetMarginPct, intlLocale, 1)
      : ""
  );
  const [salePriceInput, setSalePriceInput] = useState(() =>
    initialEconomics.salePricePerUnit !== null
      ? formatEditableNumber(initialEconomics.salePricePerUnit, intlLocale, 2)
      : ""
  );

  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);

  const parseOptional = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    return parseLocaleNumber(trimmed, intlLocale);
  };

  const parsedFields = useMemo<RecipeEconomicsFields>(
    () => ({
      packagingCostPerBatch: parseOptional(packagingInput),
      laborCostPerBatch: parseOptional(laborInput),
      overheadPct: parseOptional(overheadInput),
      targetMarginPct: parseOptional(targetMarginInput),
      salePricePerUnit: parseOptional(salePriceInput),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      packagingInput,
      laborInput,
      overheadInput,
      targetMarginInput,
      salePriceInput,
      intlLocale,
    ]
  );

  const safeScale =
    Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;
  const isScaled = Math.abs(safeScale - 1) > 0.001;

  const summary = useMemo(
    () =>
      computeRecipeEconomics({
        ingredientCostPerBatch,
        yieldUnits,
        ...parsedFields,
      }),
    [ingredientCostPerBatch, yieldUnits, parsedFields]
  );

  const scaledBatchCost =
    summary.totalBatchCost !== null ? summary.totalBatchCost * safeScale : null;
  const scaledProfitPerBatch =
    summary.netProfitPerBatch !== null
      ? summary.netProfitPerBatch * safeScale
      : null;

  const handleApplySuggestedPrice = () => {
    if (summary.suggestedSalePricePerUnit === null) return;
    setSalePriceInput(
      formatEditableNumber(summary.suggestedSalePricePerUnit, intlLocale, 2)
    );
    setFeedback(null);
    setError(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    const checkNonNeg = (raw: string, parsed: number | null) =>
      raw.trim() === "" ||
      (parsed !== null && Number.isFinite(parsed) && parsed >= 0);

    if (
      !checkNonNeg(packagingInput, parsedFields.packagingCostPerBatch) ||
      !checkNonNeg(laborInput, parsedFields.laborCostPerBatch) ||
      !checkNonNeg(salePriceInput, parsedFields.salePricePerUnit)
    ) {
      setError(t("errorInvalidNonNegative"));
      return;
    }

    if (
      overheadInput.trim() !== "" &&
      (parsedFields.overheadPct === null ||
        parsedFields.overheadPct < 0 ||
        parsedFields.overheadPct > MAX_OVERHEAD_PCT)
    ) {
      setError(t("errorOverheadRange", { max: MAX_OVERHEAD_PCT }));
      return;
    }

    if (
      targetMarginInput.trim() !== "" &&
      (parsedFields.targetMarginPct === null ||
        parsedFields.targetMarginPct < 0 ||
        parsedFields.targetMarginPct > MAX_TARGET_MARGIN_PCT)
    ) {
      setError(t("errorTargetMarginRange", { max: MAX_TARGET_MARGIN_PCT }));
      return;
    }

    if (savingRef.current || isSaving) return;
    savingRef.current = true;
    setIsSaving(true);
    void (async () => {
      try {
        const res = await updateRecipeEconomicsAction(recipeId, parsedFields);
        if (!res.ok) {
          setError(res.error ?? t("saveError"));
          return;
        }
        setFeedback(t("savedSuccess"));
        router.refresh();
      } catch {
        setError(t("saveError"));
      } finally {
        savingRef.current = false;
        setIsSaving(false);
      }
    })();
  };

  return (
    <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex min-h-[44px] w-full items-center justify-between gap-3 bg-stone-50/80 px-4 py-3 text-left transition-colors hover:bg-stone-100/70 sm:px-5"
        aria-expanded={isOpen}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Calculator className="h-4 w-4 shrink-0 text-amber-700" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-900">
                {t("panelTitle")}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900">
                <Sparkles className="h-2.5 w-2.5" />
                PRO
              </span>
            </div>
            <p className="text-xs text-zinc-500">{t("panelSubtitle")}</p>
          </div>
        </div>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-zinc-500" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500" />
        )}
      </button>

      {isOpen && (
        <form onSubmit={handleSave} className="space-y-5 p-4 sm:p-5">
          {!summary.hasIngredientCost && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
              {t("noIngredientCostHint")}
            </div>
          )}

          {summary.hasIngredientCost && summary.yieldUnits === null && (
            <div className="flex flex-col gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs text-zinc-700 sm:flex-row sm:items-center sm:justify-between">
              <span>{t("noYieldHint")}</span>
              {onEditYield && (
                <button
                  type="button"
                  onClick={onEditYield}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 sm:min-h-0"
                >
                  {t("addYieldShortcut")}
                </button>
              )}
            </div>
          )}

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {/* Total & Unit Cost */}
            <div className="min-w-0 rounded-lg border border-stone-200 bg-stone-50/60 p-3">
              <p className="text-[11px] font-medium text-zinc-500">
                {t("kpiBatchCost")}
              </p>
              <p className="mt-1 break-words font-mono text-sm font-bold text-zinc-900 tabular-nums sm:text-base">
                {formatCurrency(summary.totalBatchCost, currency, intlLocale)}
              </p>
              {summary.unitCost !== null && (
                <p className="mt-0.5 font-mono text-[11px] text-zinc-500 tabular-nums">
                  {t("perUnitShort", {
                    value: formatCurrency(
                      summary.unitCost,
                      currency,
                      intlLocale
                    ),
                  })}
                </p>
              )}
              {isScaled && scaledBatchCost !== null && (
                <p className="mt-0.5 font-mono text-[11px] font-medium text-amber-800 tabular-nums">
                  {t("scaledBatchCost", {
                    mult: formatMultiplier(safeScale, intlLocale),
                    value: formatCurrency(
                      scaledBatchCost,
                      currency,
                      intlLocale
                    ),
                  })}
                </p>
              )}
            </div>

            {/* Suggested Sale Price */}
            <div className="min-w-0 rounded-lg border border-amber-200/80 bg-amber-50/50 p-3">
              <p className="text-[11px] font-medium text-amber-900/80">
                {t("kpiSuggestedPrice")}
              </p>
              <p className="mt-1 break-words font-mono text-sm font-bold text-amber-950 tabular-nums sm:text-base">
                {formatCurrency(
                  summary.suggestedSalePricePerUnit,
                  currency,
                  intlLocale
                )}
              </p>
              {summary.equivalentTargetCmvPct !== null && (
                <p className="mt-0.5 font-mono text-[11px] text-amber-800 tabular-nums">
                  {t("targetCmvShort", {
                    pct: formatPct(summary.equivalentTargetCmvPct, intlLocale),
                  })}
                </p>
              )}
            </div>

            {/* Real Margin & CMV */}
            <div
              className={`min-w-0 rounded-lg border p-3 ${
                summary.isNegativeProfit
                  ? "border-rose-200 bg-rose-50/60"
                  : summary.isBelowTargetMargin
                    ? "border-amber-200 bg-amber-50/60"
                    : summary.realMarginPct !== null
                      ? "border-emerald-200 bg-emerald-50/50"
                      : "border-stone-200 bg-stone-50/60"
              }`}
            >
              <p className="text-[11px] font-medium text-zinc-600">
                {t("kpiRealMargin")}
              </p>
              <p
                className={`mt-1 font-mono text-base font-bold tabular-nums ${
                  summary.isNegativeProfit
                    ? "text-rose-700"
                    : summary.isBelowTargetMargin
                      ? "text-amber-800"
                      : summary.realMarginPct !== null
                        ? "text-emerald-800"
                        : "text-zinc-900"
                }`}
              >
                {formatPct(summary.realMarginPct, intlLocale)}
              </p>
              {summary.realCmvPct !== null && (
                <p className="mt-0.5 font-mono text-[11px] text-zinc-500 tabular-nums">
                  {t("realCmvShort", {
                    pct: formatPct(summary.realCmvPct, intlLocale),
                  })}
                </p>
              )}
            </div>

            {/* Net Profit & Markup */}
            <div className="min-w-0 rounded-lg border border-stone-200 bg-stone-50/60 p-3">
              <p className="text-[11px] font-medium text-zinc-500">
                {t("kpiNetProfit")}
              </p>
              <p
                className={`mt-1 flex items-center gap-1 break-words font-mono text-sm font-bold tabular-nums sm:text-base ${
                  summary.isNegativeProfit
                    ? "text-rose-700"
                    : summary.netProfitPerUnit !== null
                      ? "text-emerald-800"
                      : "text-zinc-900"
                }`}
              >
                {summary.isNegativeProfit ? (
                  <TrendingDown className="h-3.5 w-3.5 shrink-0" />
                ) : summary.netProfitPerUnit !== null ? (
                  <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                ) : null}
                <span>
                  {formatCurrency(
                    summary.netProfitPerUnit,
                    currency,
                    intlLocale
                  )}
                </span>
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-[11px] text-zinc-500 tabular-nums">
                {summary.netProfitPerBatch !== null && (
                  <span>
                    {t("batchProfitShort", {
                      value: formatCurrency(
                        isScaled && scaledProfitPerBatch !== null
                          ? scaledProfitPerBatch
                          : summary.netProfitPerBatch,
                        currency,
                        intlLocale
                      ),
                    })}
                  </span>
                )}
                {summary.markupMultiplier !== null && (
                  <span>
                    {t("markupShort", {
                      value: formatMultiplier(
                        summary.markupMultiplier,
                        intlLocale
                      ),
                    })}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Alerts for negative profit or below target margin */}
          {summary.isNegativeProfit ? (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{t("negativeProfitAlert")}</span>
            </div>
          ) : summary.isBelowTargetMargin ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                {t("belowTargetMarginAlert", {
                  real: formatPct(summary.realMarginPct, intlLocale),
                  target: formatPct(summary.targetMarginPct, intlLocale),
                })}
              </span>
            </div>
          ) : null}

          {/* Inputs Grid */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            {/* Packaging Cost */}
            <div className="min-w-0">
              <label
                htmlFor={`econ-packaging-${recipeId}`}
                className="block text-xs font-medium text-zinc-700"
              >
                {t("packagingLabel")}
              </label>
              <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
                <input
                  id={`econ-packaging-${recipeId}`}
                  type="text"
                  inputMode="decimal"
                  value={packagingInput}
                  onChange={(e) => {
                    setPackagingInput(e.target.value);
                    setFeedback(null);
                  }}
                  placeholder="0,00"
                  className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-2.5 text-right font-mono text-base text-zinc-900 tabular-nums focus:outline-none sm:text-sm"
                />
                <span className="shrink-0 pr-2.5 font-mono text-xs text-zinc-400 select-none">
                  {currencyMeta.symbol}
                </span>
              </div>
            </div>

            {/* Labor Cost */}
            <div className="min-w-0">
              <label
                htmlFor={`econ-labor-${recipeId}`}
                className="block text-xs font-medium text-zinc-700"
              >
                {t("laborLabel")}
              </label>
              <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
                <input
                  id={`econ-labor-${recipeId}`}
                  type="text"
                  inputMode="decimal"
                  value={laborInput}
                  onChange={(e) => {
                    setLaborInput(e.target.value);
                    setFeedback(null);
                  }}
                  placeholder="0,00"
                  className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-2.5 text-right font-mono text-base text-zinc-900 tabular-nums focus:outline-none sm:text-sm"
                />
                <span className="shrink-0 pr-2.5 font-mono text-xs text-zinc-400 select-none">
                  {currencyMeta.symbol}
                </span>
              </div>
            </div>

            {/* Overhead % */}
            <div className="min-w-0">
              <label
                htmlFor={`econ-overhead-${recipeId}`}
                className="block text-xs font-medium text-zinc-700"
              >
                {t("overheadLabel")}
              </label>
              <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
                <input
                  id={`econ-overhead-${recipeId}`}
                  type="text"
                  inputMode="decimal"
                  value={overheadInput}
                  onChange={(e) => {
                    setOverheadInput(e.target.value);
                    setFeedback(null);
                  }}
                  placeholder="0"
                  className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-2.5 text-right font-mono text-base text-zinc-900 tabular-nums focus:outline-none sm:text-sm"
                />
                <span className="shrink-0 pr-2.5 font-mono text-xs text-zinc-400 select-none">
                  %
                </span>
              </div>
            </div>

            {/* Target Margin % */}
            <div className="min-w-0">
              <label
                htmlFor={`econ-margin-${recipeId}`}
                className="block text-xs font-medium text-zinc-700"
              >
                {t("targetMarginLabel")}
              </label>
              <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
                <input
                  id={`econ-margin-${recipeId}`}
                  type="text"
                  inputMode="decimal"
                  value={targetMarginInput}
                  onChange={(e) => {
                    setTargetMarginInput(e.target.value);
                    setFeedback(null);
                  }}
                  placeholder="60"
                  className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-2.5 text-right font-mono text-base text-zinc-900 tabular-nums focus:outline-none sm:text-sm"
                />
                <span className="shrink-0 pr-2.5 font-mono text-xs text-zinc-400 select-none">
                  %
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {MARGIN_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setTargetMarginInput(String(preset));
                      setFeedback(null);
                    }}
                    className="min-h-[44px] rounded-md border border-stone-200 bg-stone-50 px-2.5 py-1 font-mono text-xs font-medium text-zinc-600 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-900 sm:min-h-0 sm:px-2 sm:py-0.5 sm:text-[11px]"
                  >
                    {preset}%
                  </button>
                ))}
              </div>
              {targetMarginInput.trim() === "" && (
                <p className="mt-1 text-[11px] leading-snug text-amber-800">
                  {t("targetMarginRequiredHint")}
                </p>
              )}
            </div>

            {/* Sale Price per Unit */}
            <div className="min-w-0">
              <label
                htmlFor={`econ-sale-${recipeId}`}
                className="block text-xs font-medium text-zinc-700"
              >
                {t("salePriceLabel")}
              </label>
              <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
                <input
                  id={`econ-sale-${recipeId}`}
                  type="text"
                  inputMode="decimal"
                  value={salePriceInput}
                  onChange={(e) => {
                    setSalePriceInput(e.target.value);
                    setFeedback(null);
                  }}
                  placeholder={tCommon("optional")}
                  className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-2.5 text-right font-mono text-base text-zinc-900 tabular-nums focus:outline-none sm:text-sm"
                />
                <span className="shrink-0 pr-2.5 font-mono text-xs text-zinc-400 select-none">
                  {currencyMeta.symbol}
                </span>
              </div>
              {summary.suggestedSalePricePerUnit !== null && (
                <button
                  type="button"
                  onClick={handleApplySuggestedPrice}
                  className="mt-1.5 inline-flex min-h-[44px] items-center text-left text-xs font-medium text-amber-800 underline decoration-amber-400 underline-offset-2 hover:text-amber-950 sm:min-h-0 sm:text-[11px]"
                >
                  {t("useSuggestedPrice", {
                    price: formatCurrency(
                      summary.suggestedSalePricePerUnit,
                      currency,
                      intlLocale
                    ),
                  })}
                </button>
              )}
            </div>
          </div>

          {/* Cost Breakdown Line */}
          {summary.hasIngredientCost && summary.totalBatchCost !== null && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-stone-50 px-3.5 py-2 text-xs text-zinc-600">
              <span>
                {t("breakdownIngredients")}:{" "}
                <strong className="font-mono text-zinc-900 tabular-nums">
                  {formatCurrency(
                    summary.ingredientCostPerBatch,
                    currency,
                    intlLocale
                  )}
                </strong>
              </span>
              {summary.packagingCostPerBatch > 0 && (
                <span>
                  + {t("breakdownPackaging")}:{" "}
                  <strong className="font-mono text-zinc-900 tabular-nums">
                    {formatCurrency(
                      summary.packagingCostPerBatch,
                      currency,
                      intlLocale
                    )}
                  </strong>
                </span>
              )}
              {summary.laborCostPerBatch > 0 && (
                <span>
                  + {t("breakdownLabor")}:{" "}
                  <strong className="font-mono text-zinc-900 tabular-nums">
                    {formatCurrency(
                      summary.laborCostPerBatch,
                      currency,
                      intlLocale
                    )}
                  </strong>
                </span>
              )}
              {summary.overheadCostPerBatch !== null &&
                summary.overheadCostPerBatch > 0 && (
                  <span>
                    + {t("breakdownOverhead", { pct: formatPct(summary.overheadPct, intlLocale) })}:{" "}
                    <strong className="font-mono text-zinc-900 tabular-nums">
                      {formatCurrency(
                        summary.overheadCostPerBatch,
                        currency,
                        intlLocale
                      )}
                    </strong>
                  </span>
                )}
            </div>
          )}

          {/* Footer actions */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-h-[20px]">
              {feedback && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
                  <Check className="h-3.5 w-3.5" />
                  {feedback}
                </span>
              )}
              {error && (
                <span className="inline-block rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700">
                  {error}
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-zinc-800 disabled:opacity-50 sm:min-h-0 sm:w-auto"
            >
              <Check className="h-4 w-4" />
              {isSaving ? t("saving") : t("saveButton")}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
