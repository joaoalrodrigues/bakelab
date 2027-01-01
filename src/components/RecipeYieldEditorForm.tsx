"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, Layers, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import {
  computeYieldConsistency,
  formatDelta,
  formatGrams,
} from "@/lib/formula";
import {
  formatEditableNumber,
  formatPerUnitSuffix,
  parseLocaleNumber,
} from "@/lib/locale-format";
import { updateRecipeYieldAction } from "@/app/actions";

export interface RecipeYieldEditorFormProps {
  recipeId: string;
  versionNumber: number;
  isCurrentVersion: boolean;
  totalWeightGrams: number;
  initialYieldUnits: number | null;
  initialYieldUnitWeightGrams: number | null;
  initialYieldPanSize: string | null;
  onClose: () => void;
  onSaved?: (next: {
    yieldUnits: number | null;
    yieldUnitWeightGrams: number | null;
    yieldPanSize: string | null;
  }) => void;
}

export function RecipeYieldEditorForm({
  recipeId,
  versionNumber,
  isCurrentVersion,
  totalWeightGrams,
  initialYieldUnits,
  initialYieldUnitWeightGrams,
  initialYieldPanSize,
  onClose,
  onSaved,
}: RecipeYieldEditorFormProps) {
  const router = useRouter();
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("editor");
  const tRecipe = useTranslations("recipe");
  const tCommon = useTranslations("common");

  const [yieldUnits, setYieldUnits] = useState(
    initialYieldUnits !== null ? String(initialYieldUnits) : ""
  );
  const [yieldUnitWeightGrams, setYieldUnitWeightGrams] = useState(
    initialYieldUnitWeightGrams !== null
      ? formatEditableNumber(initialYieldUnitWeightGrams, intlLocale, 2)
      : ""
  );
  const [yieldPanSize, setYieldPanSize] = useState(initialYieldPanSize ?? "");
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);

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

  const hasAnyValue =
    yieldUnits.trim() !== "" ||
    yieldUnitWeightGrams.trim() !== "" ||
    yieldPanSize.trim() !== "";

  const handleClear = () => {
    setYieldUnits("");
    setYieldUnitWeightGrams("");
    setYieldPanSize("");
    setError(null);
    setFeedback(null);
  };

  const handleApplySuggestedWeight = () => {
    if (yieldConsistency.suggestedUnitWeightGrams === null) return;
    setYieldUnitWeightGrams(
      formatEditableNumber(
        yieldConsistency.suggestedUnitWeightGrams,
        intlLocale,
        1
      )
    );
    setError(null);
    setFeedback(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCurrentVersion || savingRef.current || isSaving) return;
    setError(null);
    setFeedback(null);

    savingRef.current = true;
    setIsSaving(true);
    void (async () => {
      try {
        const res = await updateRecipeYieldAction(recipeId, {
          versionNumber,
          yieldUnits,
          yieldUnitWeightGrams,
          yieldPanSize,
        });
        if (!res.ok || !res.data) {
          setError(res.error ?? tRecipe("yieldSaveError"));
          return;
        }
        setFeedback(tRecipe("yieldSavedSuccess"));
        if (onSaved) {
          onSaved(res.data);
        }
        router.refresh();
      } catch {
        setError(tRecipe("yieldSaveError"));
      } finally {
        savingRef.current = false;
        setIsSaving(false);
      }
    })();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/40 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Layers className="h-4 w-4 shrink-0 text-amber-700" />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-900">
              {tRecipe("yieldEditorTitle")}
            </h3>
            <p className="text-xs text-zinc-600">
              {tRecipe("yieldEditorSubtitle", { version: versionNumber })}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={tCommon("close")}
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-amber-100 hover:text-zinc-900 sm:min-h-[32px] sm:min-w-[32px]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {!isCurrentVersion ? (
        <p className="rounded-lg border border-amber-300 bg-amber-100/70 px-3 py-2 text-xs text-amber-950">
          {tRecipe("yieldHistoricalBlocked")}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="min-w-0">
              <label
                htmlFor={`yield-units-${recipeId}`}
                className="block text-xs font-medium text-zinc-700"
              >
                {t("yieldUnitsLabel")}
              </label>
              <input
                id={`yield-units-${recipeId}`}
                type="text"
                inputMode="numeric"
                value={yieldUnits}
                onChange={(e) => {
                  setYieldUnits(e.target.value);
                  setFeedback(null);
                  setError(null);
                }}
                placeholder="2"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-base text-zinc-900 tabular-nums focus:border-amber-600 focus:outline-none sm:min-h-0 sm:py-1.5 sm:text-sm"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor={`yield-weight-${recipeId}`}
                className="block text-xs font-medium text-zinc-700"
              >
                {t("yieldUnitWeightLabel")}
              </label>
              <div className="mt-1 flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white focus-within:border-amber-600 sm:min-h-0">
                <input
                  id={`yield-weight-${recipeId}`}
                  type="text"
                  inputMode="decimal"
                  value={yieldUnitWeightGrams}
                  onChange={(e) => {
                    setYieldUnitWeightGrams(e.target.value);
                    setFeedback(null);
                    setError(null);
                  }}
                  placeholder={
                    validUnits && totalWeightGrams > 0
                      ? String(Math.round(totalWeightGrams / validUnits))
                      : "480"
                  }
                  className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-base text-zinc-900 tabular-nums focus:outline-none sm:py-1.5 sm:text-sm"
                />
                <span className="shrink-0 pr-3 font-mono text-xs text-zinc-400 select-none">
                  g
                </span>
              </div>
              {validUnits !== null &&
                totalWeightGrams > 0 &&
                yieldUnitWeightGrams.trim() === "" && (
                  <p className="mt-1 font-mono text-[11px] text-zinc-500 tabular-nums">
                    ~{" "}
                    {formatGrams(totalWeightGrams / validUnits, {
                      locale: intlLocale,
                    })}
                    {formatPerUnitSuffix(intlLocale)}
                  </p>
                )}
            </div>

            <div className="min-w-0">
              <label
                htmlFor={`yield-pan-${recipeId}`}
                className="block text-xs font-medium text-zinc-700"
              >
                {t("yieldPanLabel")}
              </label>
              <input
                id={`yield-pan-${recipeId}`}
                type="text"
                maxLength={80}
                value={yieldPanSize}
                onChange={(e) => {
                  setYieldPanSize(e.target.value);
                  setFeedback(null);
                  setError(null);
                }}
                placeholder={t("yieldPanPlaceholder")}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base text-zinc-900 focus:border-amber-600 focus:outline-none sm:min-h-0 sm:py-1.5 sm:text-sm"
              />
            </div>
          </div>

          {yieldConsistency.isDivergent &&
            yieldConsistency.expectedTotalGrams !== null &&
            yieldConsistency.deltaGrams !== null &&
            yieldConsistency.suggestedUnitWeightGrams !== null && (
              <div
                role="status"
                className="flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-100/80 px-3 py-2.5 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <span>
                    {t("yieldDivergenceWarning", {
                      expected: formatGrams(
                        yieldConsistency.expectedTotalGrams,
                        { preferKg: false, locale: intlLocale }
                      ),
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
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleApplySuggestedWeight}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-50 sm:min-h-0"
                >
                  {t("yieldUpdateUnitWeightCta", {
                    weight: formatGrams(
                      yieldConsistency.suggestedUnitWeightGrams,
                      { preferKg: false, locale: intlLocale }
                    ),
                  })}
                </button>
              </div>
            )}

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
            >
              {error}
            </p>
          )}

          {feedback && (
            <p
              role="status"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800"
            >
              <Check className="h-3.5 w-3.5" />
              {feedback}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div>
              {hasAnyValue && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:bg-amber-100 hover:text-zinc-900 sm:min-h-0"
                >
                  <X className="h-3.5 w-3.5" />
                  {t("clearYield")}
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-0 sm:py-1.5"
              >
                {tCommon("cancel")}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-zinc-800 disabled:opacity-50 sm:min-h-0 sm:py-1.5"
              >
                <Check className="h-3.5 w-3.5" />
                {isSaving ? tRecipe("yieldSaving") : tRecipe("yieldSaveButton")}
              </button>
            </div>
          </div>
        </>
      )}
    </form>
  );
}
