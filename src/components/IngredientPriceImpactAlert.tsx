"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  History,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import type { CurrencyCode } from "@/lib/constants";
import {
  formatCurrency,
  formatCurrencyDelta,
  formatDelta,
  formatPct,
} from "@/lib/formula";
import type { RecipePriceImpactItem } from "@/lib/price-impact";
import type { IngredientPriceHistoryEntry } from "@/app/pro-finance-actions";

export interface IngredientPriceImpactAlertProps {
  ingredientName: string;
  previousPricePerKg: number | null;
  newPricePerKg: number | null;
  currency: CurrencyCode;
  impacts: RecipePriceImpactItem[];
  history?: IngredientPriceHistoryEntry[];
  isLoadingHistory?: boolean;
  onLoadHistory?: () => void;
  onConfirmSave?: () => void;
  onDismiss?: () => void;
  isSaving?: boolean;
  mode: "preview" | "saved" | "history";
}

export function IngredientPriceImpactAlert({
  ingredientName,
  previousPricePerKg,
  newPricePerKg,
  currency,
  impacts,
  history,
  isLoadingHistory = false,
  onLoadHistory,
  onConfirmSave,
  onDismiss,
  isSaving = false,
  mode,
}: IngredientPriceImpactAlertProps) {
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("priceImpact");
  const tCommon = useTranslations("common");

  const [showHistory, setShowHistory] = useState(mode === "history");

  const marginWarningCount = impacts.filter(
    (item) => item.marginDroppedBelowTarget
  ).length;

  const handleToggleHistory = () => {
    const next = !showHistory;
    setShowHistory(next);
    if (next && history === undefined && onLoadHistory) {
      onLoadHistory();
    }
  };

  const formatHistoryDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(intlLocale, {
        dateStyle: "short",
        timeStyle: "short",
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-amber-300 bg-amber-50/40 shadow-sm">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-amber-200/80 bg-amber-50 px-4 py-3 sm:px-5">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {mode === "history" ? (
              <History className="h-4 w-4 shrink-0 text-amber-700" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            )}
            <h3 className="text-sm font-semibold text-zinc-900">
              {mode === "history"
                ? t("historyTitleNamed", { name: ingredientName })
                : mode === "preview"
                  ? t("previewTitle", { name: ingredientName })
                  : t("savedTitle", { name: ingredientName })}
            </h3>
          </div>

          {mode !== "history" && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
              <span className="font-mono tabular-nums">
                {previousPricePerKg !== null
                  ? `${formatCurrency(previousPricePerKg, currency, intlLocale)}/kg`
                  : t("noPreviousPrice")}
              </span>
              <ArrowRight className="h-3 w-3 shrink-0 text-zinc-400" />
              <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                {newPricePerKg !== null
                  ? `${formatCurrency(newPricePerKg, currency, intlLocale)}/kg`
                  : t("noNewPrice")}
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700 ring-1 ring-amber-200">
                {t("affectedRecipesCount", { count: impacts.length })}
              </span>
              {marginWarningCount > 0 && (
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                  {t("marginWarningsCount", { count: marginWarningCount })}
                </span>
              )}
            </div>
          )}
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={tCommon("close")}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-amber-100 hover:text-zinc-900 sm:min-h-0 sm:min-w-0 sm:p-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Affected Recipes Body (hidden in pure history mode) */}
      {mode !== "history" && (
        <div className="bg-white">
          {impacts.length === 0 ? (
            <p className="px-4 py-4 text-xs text-zinc-500 sm:px-5">
              {t("noAffectedRecipes")}
            </p>
          ) : (
            <>
              {/* Mobile stacked cards (< md) */}
              <div className="divide-y divide-stone-100 md:hidden">
                {impacts.map((item) => {
                  const isIncrease =
                    item.batchCostDelta !== null && item.batchCostDelta > 0;
                  const isDecrease =
                    item.batchCostDelta !== null && item.batchCostDelta < 0;
                  return (
                    <div key={item.recipeId} className="space-y-2 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={{
                            pathname: "/recipes/[id]",
                            params: { id: item.recipeId },
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-zinc-900 underline decoration-stone-300 underline-offset-2 hover:text-amber-800"
                        >
                          <span>{item.recipeTitle}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                        </Link>
                        {item.batchCostDeltaPct !== null && (
                          <span
                            className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                              isIncrease
                                ? "bg-rose-50 text-rose-700"
                                : isDecrease
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-stone-100 text-zinc-600"
                            }`}
                          >
                            {isIncrease ? (
                              <TrendingUp className="h-3 w-3" />
                            ) : isDecrease ? (
                              <TrendingDown className="h-3 w-3" />
                            ) : null}
                            {formatDelta(
                              item.batchCostDeltaPct,
                              "%",
                              intlLocale
                            )}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-lg bg-stone-50 px-2.5 py-1.5">
                          <span className="block text-[10px] text-zinc-500">
                            {t("colBatchCost")}
                          </span>
                          <span className="font-mono text-zinc-500 line-through tabular-nums">
                            {formatCurrency(
                              item.oldBatchCost,
                              currency,
                              intlLocale
                            )}
                          </span>{" "}
                          <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                            {formatCurrency(
                              item.newBatchCost,
                              currency,
                              intlLocale
                            )}
                          </span>
                        </div>

                        <div className="rounded-lg bg-stone-50 px-2.5 py-1.5">
                          <span className="block text-[10px] text-zinc-500">
                            {t("colUnitCost")}
                          </span>
                          {item.newUnitCost !== null ? (
                            <>
                              <span className="font-mono text-zinc-500 line-through tabular-nums">
                                {formatCurrency(
                                  item.oldUnitCost,
                                  currency,
                                  intlLocale
                                )}
                              </span>{" "}
                              <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                                {formatCurrency(
                                  item.newUnitCost,
                                  currency,
                                  intlLocale
                                )}
                              </span>
                            </>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.affectsPreferment && (
                          <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800">
                            {t("prefermentImpactBadge")}
                          </span>
                        )}
                        {item.marginDroppedBelowTarget && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            {t("marginDroppedBadge", {
                              margin: formatPct(item.newMarginPct, intlLocale),
                              target: formatPct(
                                item.targetMarginPct,
                                intlLocale
                              ),
                            })}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop table (>= md) */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50/60 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      <th className="px-5 py-2">{t("colRecipe")}</th>
                      <th className="px-4 py-2 text-right">
                        {t("colBatchCost")}
                      </th>
                      <th className="px-4 py-2 text-right">
                        {t("colUnitCost")}
                      </th>
                      <th className="px-4 py-2 text-right">{t("colDelta")}</th>
                      <th className="px-5 py-2 text-right">{t("colMargin")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {impacts.map((item) => {
                      const isIncrease =
                        item.batchCostDelta !== null && item.batchCostDelta > 0;
                      const isDecrease =
                        item.batchCostDelta !== null && item.batchCostDelta < 0;
                      return (
                        <tr key={item.recipeId} className="hover:bg-stone-50/50">
                          <td className="px-5 py-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={{
                                  pathname: "/recipes/[id]",
                                  params: { id: item.recipeId },
                                }}
                                className="inline-flex items-center gap-1 font-semibold text-zinc-900 hover:text-amber-800 hover:underline"
                              >
                                <span>{item.recipeTitle}</span>
                                <ExternalLink className="h-3 w-3 text-zinc-400" />
                              </Link>
                              {item.affectsPreferment && (
                                <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-800">
                                  {t("prefermentImpactBadge")}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            <span className="text-zinc-400 line-through">
                              {formatCurrency(
                                item.oldBatchCost,
                                currency,
                                intlLocale
                              )}
                            </span>{" "}
                            <span className="font-semibold text-zinc-900">
                              {formatCurrency(
                                item.newBatchCost,
                                currency,
                                intlLocale
                              )}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {item.newUnitCost !== null ? (
                              <>
                                <span className="text-zinc-400 line-through">
                                  {formatCurrency(
                                    item.oldUnitCost,
                                    currency,
                                    intlLocale
                                  )}
                                </span>{" "}
                                <span className="font-semibold text-zinc-900">
                                  {formatCurrency(
                                    item.newUnitCost,
                                    currency,
                                    intlLocale
                                  )}
                                </span>
                              </>
                            ) : (
                              <span className="text-zinc-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            <span
                              className={`font-semibold ${
                                isIncrease
                                  ? "text-rose-700"
                                  : isDecrease
                                    ? "text-emerald-700"
                                    : "text-zinc-600"
                              }`}
                            >
                              {formatCurrencyDelta(
                                item.batchCostDelta,
                                currency,
                                intlLocale
                              )}
                              {item.batchCostDeltaPct !== null && (
                                <span className="ml-1 text-[11px] font-normal">
                                  (
                                  {formatDelta(
                                    item.batchCostDeltaPct,
                                    "%",
                                    intlLocale
                                  )}
                                  )
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="px-5 py-2.5 text-right">
                            {item.marginDroppedBelowTarget ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800 ring-1 ring-rose-200">
                                <AlertTriangle className="h-3 w-3" />
                                {t("marginDroppedBadge", {
                                  margin: formatPct(
                                    item.newMarginPct,
                                    intlLocale
                                  ),
                                  target: formatPct(
                                    item.targetMarginPct,
                                    intlLocale
                                  ),
                                })}
                              </span>
                            ) : item.newMarginPct !== null ? (
                              <span className="font-mono text-zinc-700 tabular-nums">
                                {formatPct(item.newMarginPct, intlLocale)}
                              </span>
                            ) : (
                              <span className="text-zinc-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Collapsible Price History */}
      {(onLoadHistory || history !== undefined) && (
        <div className="border-t border-amber-200/70 bg-stone-50/70">
          {mode !== "history" && (
            <button
              type="button"
              onClick={handleToggleHistory}
              className="flex min-h-[44px] w-full items-center justify-between px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-stone-100/80 sm:min-h-0 sm:px-5 sm:py-2.5"
            >
              <span className="inline-flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-amber-700" />
                {t("toggleHistory")}
              </span>
              {showHistory ? (
                <ChevronUp className="h-4 w-4 text-zinc-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-zinc-400" />
              )}
            </button>
          )}

          {showHistory && (
            <div className="border-t border-stone-200/70 bg-white px-4 py-3 sm:px-5">
              {isLoadingHistory ? (
                <p className="text-xs text-zinc-500">{t("loadingHistory")}</p>
              ) : !history || history.length === 0 ? (
                <p className="text-xs text-zinc-500">{t("emptyHistory")}</p>
              ) : (
                <ul className="divide-y divide-stone-100">
                  {history.map((entry) => {
                    const delta =
                      entry.previousPricePerKg !== null &&
                      entry.newPricePerKg !== null
                        ? entry.newPricePerKg - entry.previousPricePerKg
                        : null;
                    return (
                      <li
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                      >
                        <span className="text-zinc-500">
                          {formatHistoryDate(entry.changedAt)}
                        </span>
                        <div className="flex items-center gap-2 font-mono tabular-nums">
                          <span className="text-zinc-400">
                            {entry.previousPricePerKg !== null
                              ? `${formatCurrency(
                                  entry.previousPricePerKg,
                                  currency,
                                  intlLocale
                                )}/kg`
                              : "—"}
                          </span>
                          <ArrowRight className="h-3 w-3 text-zinc-400" />
                          <span className="font-semibold text-zinc-900">
                            {entry.newPricePerKg !== null
                              ? `${formatCurrency(
                                  entry.newPricePerKg,
                                  currency,
                                  intlLocale
                                )}/kg`
                              : "—"}
                          </span>
                          {delta !== null && Math.abs(delta) > 0.001 && (
                            <span
                              className={`text-[11px] font-semibold ${
                                delta > 0 ? "text-rose-700" : "text-emerald-700"
                              }`}
                            >
                              {formatCurrencyDelta(delta, currency, intlLocale)}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {/* Preview Confirmation Footer */}
      {mode === "preview" && onConfirmSave && (
        <div className="flex flex-col gap-2 border-t border-amber-200 bg-amber-50/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-5">
          {onDismiss && (
            <button
              type="button"
              disabled={isSaving}
              onClick={onDismiss}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-0 sm:w-auto"
            >
              {tCommon("cancel")}
            </button>
          )}
          <button
            type="button"
            disabled={isSaving}
            onClick={onConfirmSave}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-zinc-800 disabled:opacity-50 sm:min-h-0 sm:w-auto"
          >
            <Check className="h-3.5 w-3.5" />
            {isSaving ? t("confirmingSave") : t("confirmSaveButton")}
          </button>
        </div>
      )}
    </div>
  );
}
