"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileInput,
  Info,
  Lock,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import {
  INGREDIENT_TYPES,
  RECIPE_CATEGORIES,
  type IngredientType,
  type UserPlan,
} from "@/lib/constants";
import { formatEditableNumber, parseLocaleNumber } from "@/lib/locale-format";
import type {
  ImportQuotaStatus,
  ImportUnit,
  ParsedImportDraft,
  ParsedIngredientLine,
  UnparsedLine,
} from "@/lib/recipe-import/types";
import { confirmImportedRecipeAction } from "@/app/recipe-import-actions";

interface EditableIngredient extends ParsedIngredientLine {
  weightInput: string;
  hydrationInput: string;
}

interface RecipeImportReviewProps {
  draft: ParsedImportDraft;
  userPlan: UserPlan;
  quota: ImportQuotaStatus;
  onCancel: () => void;
  onSaved?: (recipeId: string, nextQuota: ImportQuotaStatus) => void;
}

export function RecipeImportReview({
  draft,
  userPlan,
  quota,
  onCancel,
  onSaved,
}: RecipeImportReviewProps) {
  const router = useRouter();
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("import");
  const tCommon = useTranslations("common");
  const tCat = useTranslations("categories");
  const tTypes = useTranslations("ingredientTypes");

  const [title, setTitle] = useState(draft.title || "");
  const [category, setCategory] = useState(draft.category || "breads");
  const [yieldInput, setYieldInput] = useState(
    draft.yieldUnits !== null ? String(draft.yieldUnits) : ""
  );
  const [instructions, setInstructions] = useState(draft.instructions || "");
  const [ingredients, setIngredients] = useState<EditableIngredient[]>(() =>
    draft.ingredients.map((ing) => ({
      ...ing,
      weightInput:
        ing.weightGrams !== null
          ? formatEditableNumber(ing.weightGrams, intlLocale, 2)
          : "",
      hydrationInput:
        ing.hydrationContributionPct !== null
          ? formatEditableNumber(ing.hydrationContributionPct, intlLocale, 1)
          : "",
    }))
  );
  const [unparsed, setUnparsed] = useState<UnparsedLine[]>(draft.unparsedLines);
  const [groups, setGroups] = useState<string[]>(draft.groups);
  const [error, setError] = useState<string | null>(null);
  const [savedRecipe, setSavedRecipe] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const savingRef = useRef(false);

  const unitLabel = (unit: ImportUnit): string => {
    switch (unit) {
      case "g":
        return "g";
      case "kg":
        return "kg";
      case "ml":
        return "ml";
      case "l":
        return "l";
      case "cup":
        return t("unitCup");
      case "tbsp":
        return t("unitTbsp");
      case "tsp":
        return t("unitTsp");
      case "unit":
        return t("unitEach");
      case "pinch":
        return t("unitPinch");
      case "unknown":
      default:
        return t("unitUnknown");
    }
  };

  const formatConversionSummary = (ing: EditableIngredient): string | null => {
    if (!ing.conversionDetail) return null;
    if (ing.conversionConfidence === "exact_weight") {
      if (ing.warnings.includes("parenthesized_weight")) {
        return t("conversionParenthesized", {
          grams: formatEditableNumber(ing.weightGrams ?? 0, intlLocale, 1),
        });
      }
      return t("conversionExact");
    }
    const perUnit = formatEditableNumber(
      ing.conversionDetail.gramsPerUnit,
      intlLocale,
      1
    );
    const label = unitLabel(ing.conversionDetail.baseUnit);
    if (ing.conversionConfidence === "table") {
      return t("conversionTable", { unit: label, grams: perUnit });
    }
    return t("conversionEstimated", { unit: label, grams: perUnit });
  };

  const warningCount = useMemo(() => {
    let count = unparsed.length;
    for (const ing of ingredients) {
      if (
        ing.weightGrams === null ||
        ing.weightGrams <= 0 ||
        ing.warnings.includes("unknown_ingredient") ||
        ing.warnings.includes("estimated_weight") ||
        ing.isHydrationUndefined
      ) {
        count += 1;
      }
    }
    return count;
  }, [ingredients, unparsed.length]);

  const updateIngredient = (
    id: string,
    patch: Partial<EditableIngredient>
  ) => {
    setIngredients((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleWeightChange = (id: string, raw: string) => {
    const parsed = parseLocaleNumber(raw, intlLocale);
    updateIngredient(id, {
      weightInput: raw,
      weightGrams: parsed !== null && parsed > 0 ? parsed : null,
      // IMPORTANT: Never erase `originalLine` or `note` when editing grams
    });
  };

  const handleHydrationChange = (id: string, raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      updateIngredient(id, {
        hydrationInput: "",
        hydrationContributionPct: null,
        isHydrationUndefined: true,
        isManualOverride: true,
      });
      return;
    }
    const parsed = parseLocaleNumber(trimmed, intlLocale);
    if (parsed !== null && parsed >= 0 && parsed <= 100) {
      updateIngredient(id, {
        hydrationInput: raw,
        hydrationContributionPct: parsed,
        isHydrationUndefined: false,
        isManualOverride: true,
      });
    } else {
      updateIngredient(id, {
        hydrationInput: raw,
        isManualOverride: true,
      });
    }
  };

  const handleRemoveIngredient = (id: string) => {
    setIngredients((prev) => prev.filter((item) => item.id !== id));
  };

  const handleConvertUnparsedToIngredient = (line: UnparsedLine) => {
    const newIng: EditableIngredient = {
      id: `manual-${line.id}-${Date.now()}`,
      originalLine: line.originalLine,
      groupName: line.groupName,
      name: line.originalLine,
      note: null,
      quantity: null,
      unit: "unknown",
      unitRaw: null,
      weightGrams: null,
      conversionConfidence: "none",
      conversionDetail: null,
      matchedConceptId: null,
      matchedRuleLabel: null,
      ingredientType: "other",
      isBaseFlour: false,
      hydrationContributionPct: null,
      isHydrationUndefined: true,
      isSalt: null,
      isManualOverride: true,
      warnings: ["unknown_ingredient", "ambiguous_quantity", "undefined_hydration"],
      weightInput: "",
      hydrationInput: "",
    };
    setIngredients((prev) => [...prev, newIng]);
    setUnparsed((prev) => prev.filter((u) => u.id !== line.id));
    if (line.groupName && !groups.includes(line.groupName)) {
      setGroups((prev) => [...prev, line.groupName!]);
    }
  };

  const handleDiscardUnparsed = (id: string) => {
    setUnparsed((prev) => prev.filter((u) => u.id !== id));
  };

  const handleAddEmptyIngredient = () => {
    const newIng: EditableIngredient = {
      id: `manual-new-${Date.now()}`,
      originalLine: t("manualAddedLabel"),
      groupName: groups[0] ?? null,
      name: "",
      note: null,
      quantity: null,
      unit: "g",
      unitRaw: "g",
      weightGrams: null,
      conversionConfidence: "none",
      conversionDetail: null,
      matchedConceptId: null,
      matchedRuleLabel: null,
      ingredientType: "other",
      isBaseFlour: false,
      hydrationContributionPct: null,
      isHydrationUndefined: true,
      isSalt: null,
      isManualOverride: true,
      warnings: ["unknown_ingredient", "undefined_hydration"],
      weightInput: "",
      hydrationInput: "",
    };
    setIngredients((prev) => [...prev, newIng]);
  };

  const handleConfirmSave = () => {
    if (savingRef.current || isPending || savedRecipe) {
      return;
    }
    setError(null);
    if (!quota.canImport) {
      setError(t("quotaExceededError", { limit: quota.monthlyLimit ?? 3 }));
      return;
    }

    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      setError(t("errorTitleRequired"));
      return;
    }

    if (ingredients.length === 0) {
      setError(t("errorNoIngredients"));
      return;
    }

    const missingWeight = ingredients.find(
      (i) => !i.name.trim() || i.weightGrams === null || i.weightGrams <= 0
    );
    if (missingWeight) {
      setError(
        t("errorMissingWeight", {
          name: missingWeight.name.trim() || missingWeight.originalLine,
        })
      );
      return;
    }

    const parsedYield = yieldInput.trim()
      ? parseLocaleNumber(yieldInput, intlLocale)
      : null;

    savingRef.current = true;
    startTransition(async () => {
      try {
        const res = await confirmImportedRecipeAction({
          source: draft.source,
          sourceUrl: draft.sourceUrl,
          sourceAuthor: draft.sourceAuthor,
          title: cleanTitle,
          category,
          contentLocale: draft.contentLocale,
          yieldUnits:
            parsedYield !== null && parsedYield > 0
              ? Math.round(parsedYield)
              : null,
          instructions,
          ingredients: ingredients.map((ing) => ({
            name: ing.name.trim(),
            weightGrams: ing.weightGrams!,
            groupName: ing.groupName,
            ingredientType: ing.ingredientType,
            isBaseFlour: ing.isBaseFlour,
            hydrationContributionPct: ing.hydrationContributionPct,
            isSalt: ing.isSalt,
          })),
          locale,
        });

        if (!res.ok || !res.data) {
          setError(res.error ?? t("saveError"));
          return;
        }

        setSavedRecipe({ id: res.data.recipeId, title: cleanTitle });
        if (onSaved) {
          onSaved(res.data.recipeId, res.data.quota);
        }
        router.refresh();
      } finally {
        savingRef.current = false;
      }
    });
  };

  if (savedRecipe) {
    return (
      <section
        role="status"
        aria-live="polite"
        className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center shadow-sm sm:p-8"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-lg font-bold tracking-tight text-emerald-950">
          {t("saveSuccessTitle")}
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-emerald-900">
          {t("saveSuccessDesc", { title: savedRecipe.title })}
        </p>
        <div className="mt-5 flex flex-col justify-center gap-2.5 sm:flex-row">
          <Link
            href={{
              pathname: "/recipes/[id]",
              params: { id: savedRecipe.id },
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-zinc-800 sm:min-h-[40px]"
          >
            <Lock className="h-4 w-4 text-amber-300" />
            <span>{t("openImportedRecipe")}</span>
            <ArrowRight className="h-4 w-4 text-amber-300" />
          </Link>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-emerald-300 bg-white px-4 py-2.5 text-sm font-medium text-emerald-950 hover:bg-emerald-100/60 sm:min-h-[40px]"
          >
            {t("importAnotherButton")}
          </button>
        </div>
      </section>
    );
  }

  const hasTimes = Boolean(
    draft.times.prep || draft.times.cook || draft.times.rest || draft.times.total
  );

  return (
    <div className="space-y-5">
      {/* Review Header & Source Attribution */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700">
                <Lock className="h-3 w-3" />
                {t("reviewAlwaysPrivateBadge")}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-900">
                <FileInput className="h-3 w-3 text-amber-700" />
                {draft.source === "url"
                  ? t("sourceLabelUrl")
                  : draft.source === "backup"
                    ? t("sourceLabelBackup")
                    : t("sourceLabelText")}
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-zinc-900">
              {t("reviewTitle")}
            </h2>
            <p className="text-xs leading-relaxed text-zinc-600">
              {t("reviewSubtitle")}
            </p>
          </div>

          {warningCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
              {t("reviewWarningsCount", { count: warningCount })}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              {t("reviewAllClear")}
            </span>
          )}
        </div>

        {(draft.sourceUrl || draft.sourceAuthor) && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-stone-200 bg-stone-50/70 px-3 py-2 text-xs text-zinc-600">
            {draft.sourceAuthor && (
              <span>
                <strong className="font-semibold text-zinc-800">
                  {t("sourceAuthorLabel")}:
                </strong>{" "}
                {draft.sourceAuthor}
              </span>
            )}
            {draft.sourceUrl && (
              <a
                href={draft.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-w-0 items-center gap-1 font-medium text-amber-800 hover:underline"
              >
                <span className="truncate">{draft.sourceUrl}</span>
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            )}
          </div>
        )}

        {/* Metadata fields */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <label
              htmlFor="import-review-title"
              className="block text-xs font-semibold text-zinc-700"
            >
              {t("fieldTitle")}
            </label>
            <input
              id="import-review-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base font-medium text-zinc-900 outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600 sm:min-h-[38px] sm:text-sm"
            />
          </div>

          <div className="sm:col-span-4">
            <label
              htmlFor="import-review-category"
              className="block text-xs font-semibold text-zinc-700"
            >
              {t("fieldCategory")}
            </label>
            <select
              id="import-review-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base text-zinc-900 outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600 sm:min-h-[38px] sm:text-sm"
            >
              {RECIPE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {tCat(cat)}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="import-review-yield"
              className="block text-xs font-semibold text-zinc-700"
            >
              {t("fieldYield")}
            </label>
            <div className="mt-1 flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-2.5 focus-within:border-amber-600 focus-within:ring-1 focus-within:ring-amber-600 sm:min-h-[38px]">
              <input
                id="import-review-yield"
                type="text"
                inputMode="numeric"
                value={yieldInput}
                onChange={(e) => setYieldInput(e.target.value)}
                placeholder="12"
                className="min-w-0 flex-1 bg-transparent font-mono text-base tabular-nums text-zinc-900 outline-none sm:text-sm"
              />
              <span className="ml-1 shrink-0 text-xs text-zinc-500">
                {locale === "pt" ? "un" : "ea"}
              </span>
            </div>
          </div>
        </div>

        {(draft.yieldRaw || hasTimes) && (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-zinc-600">
            {draft.yieldRaw && (
              <span className="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-1">
                <Info className="h-3.5 w-3.5 text-zinc-400" />
                {t("detectedYield", { value: draft.yieldRaw })}
              </span>
            )}
            {draft.times.prep && (
              <span className="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-1">
                <Clock className="h-3.5 w-3.5 text-amber-700" />
                {t("timePrep", { value: draft.times.prep })}
              </span>
            )}
            {draft.times.cook && (
              <span className="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-1">
                <Clock className="h-3.5 w-3.5 text-amber-700" />
                {t("timeCook", { value: draft.times.cook })}
              </span>
            )}
            {draft.times.rest && (
              <span className="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-1">
                <Clock className="h-3.5 w-3.5 text-amber-700" />
                {t("timeRest", { value: draft.times.rest })}
              </span>
            )}
          </div>
        )}
      </section>

      {/* Dedicated Unparsed Lines Block (never silently discarded) */}
      {unparsed.length > 0 && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50/70 p-4 shadow-sm sm:p-5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold text-amber-950">
                {t("unparsedTitle", { count: unparsed.length })}
              </h3>
              <p className="mt-0.5 text-xs text-amber-900/90">
                {t("unparsedDesc")}
              </p>

              <div className="mt-3 space-y-2.5">
                {unparsed.map((line) => (
                  <div
                    key={line.id}
                    className="flex flex-col gap-2.5 rounded-xl border border-amber-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-medium text-zinc-900">
                        “{line.originalLine}”
                      </p>
                      <p className="mt-0.5 text-[11px] text-zinc-500">
                        {line.groupName
                          ? `${line.groupName} · `
                          : ""}
                        {line.reason === "no_quantity"
                          ? t("unparsedReasonNoQty")
                          : line.reason === "unknown_unit"
                            ? t("unparsedReasonUnit")
                            : t("unparsedReasonFormat")}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                      <button
                        type="button"
                        onClick={() => handleConvertUnparsedToIngredient(line)}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 sm:min-h-[34px]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {t("convertToManual")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDiscardUnparsed(line.id)}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 sm:min-h-[34px]"
                      >
                        <X className="h-3.5 w-3.5" />
                        {t("discardLine")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Parsed Ingredients Review Cards (zero <table> on mobile, zero horizontal scroll) */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 sm:text-base">
              {t("ingredientsReviewTitle", { count: ingredients.length })}
            </h3>
            {userPlan === "FREE" && (
              <p className="mt-0.5 text-[11px] text-zinc-500">
                {t("freeManualHydrationNote")}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleAddEmptyIngredient}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-stone-50 sm:min-h-[34px]"
          >
            <Plus className="h-3.5 w-3.5 text-amber-700" />
            {t("addManualIngredient")}
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {ingredients.map((ing) => {
            const conversionText = formatConversionSummary(ing);
            const hasWarning =
              ing.weightGrams === null ||
              ing.weightGrams <= 0 ||
              ing.warnings.includes("unknown_ingredient") ||
              ing.warnings.includes("estimated_weight") ||
              ing.isHydrationUndefined;

            return (
              <div
                key={ing.id}
                className={`rounded-xl border p-3.5 transition-colors ${
                  hasWarning
                    ? "border-amber-300 bg-amber-50/35"
                    : "border-stone-200 bg-stone-50/40"
                }`}
              >
                {/* Original line + badges + remove */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="break-words text-xs text-zinc-500">
                      <span className="font-semibold text-zinc-700">
                        {t("originalLineLabel")}:
                      </span>{" "}
                      “{ing.originalLine}”
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ing.matchedRuleLabel ? (
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                          {t("matchedBadge", { name: ing.matchedRuleLabel })}
                        </span>
                      ) : (
                        <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
                          {t("unrecognizedBadge")}
                        </span>
                      )}

                      {conversionText && (
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium ${
                            ing.conversionConfidence === "estimated"
                              ? "border-amber-300 bg-amber-50 text-amber-900"
                              : "border-stone-200 bg-white text-zinc-700"
                          }`}
                        >
                          {conversionText}
                        </span>
                      )}

                      {ing.isHydrationUndefined && (
                        <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                          {t("undefinedHydrationBadge")}
                        </span>
                      )}

                      {ing.note && (
                        <span className="rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 text-[11px] text-zinc-600">
                          {t("noteBadge", { note: ing.note })}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveIngredient(ing.id)}
                    aria-label={t("removeIngredientAria", {
                      name: ing.name || ing.originalLine,
                    })}
                    className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-zinc-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 sm:min-h-[32px] sm:min-w-[32px]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Editable Fields (mobile stacked, desktop grid) */}
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium text-zinc-600">
                      {t("colName")}
                    </label>
                    <input
                      type="text"
                      value={ing.name}
                      onChange={(e) =>
                        updateIngredient(ing.id, { name: e.target.value })
                      }
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-2.5 text-base text-zinc-900 outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600 sm:min-h-[36px] sm:text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-zinc-600">
                      {t("colSection")}
                    </label>
                    <input
                      type="text"
                      list={`import-groups-${ing.id}`}
                      value={ing.groupName ?? ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateIngredient(ing.id, {
                          groupName: val.trim() ? val : null,
                        });
                      }}
                      placeholder={t("sectionPlaceholder")}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-2.5 text-base text-zinc-900 outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600 sm:min-h-[36px] sm:text-sm"
                    />
                    {groups.length > 0 && (
                      <datalist id={`import-groups-${ing.id}`}>
                        {groups.map((g) => (
                          <option key={g} value={g} />
                        ))}
                      </datalist>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-zinc-600">
                      {t("colGrams")}
                    </label>
                    <div
                      className={`mt-1 flex min-h-[44px] items-center rounded-lg border bg-white px-2.5 focus-within:border-amber-600 focus-within:ring-1 focus-within:ring-amber-600 sm:min-h-[36px] ${
                        ing.weightGrams === null || ing.weightGrams <= 0
                          ? "border-rose-400"
                          : "border-stone-300"
                      }`}
                    >
                      <input
                        type="text"
                        inputMode="decimal"
                        value={ing.weightInput}
                        onChange={(e) =>
                          handleWeightChange(ing.id, e.target.value)
                        }
                        placeholder="0"
                        className="min-w-0 flex-1 bg-transparent font-mono text-base tabular-nums text-zinc-900 outline-none sm:text-sm"
                      />
                      <span className="ml-1 shrink-0 text-xs font-medium text-zinc-500">
                        g
                      </span>
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-zinc-600">
                      {t("colType")}
                    </label>
                    <select
                      value={ing.ingredientType}
                      onChange={(e) => {
                        const nextType = e.target.value as IngredientType;
                        updateIngredient(ing.id, {
                          ingredientType: nextType,
                          isBaseFlour: nextType === "flour" ? ing.isBaseFlour : false,
                          isManualOverride: true,
                        });
                      }}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-2 text-base text-zinc-900 outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600 sm:min-h-[36px] sm:text-sm"
                    >
                      {INGREDIENT_TYPES.map((typeItem) => (
                        <option key={typeItem.value} value={typeItem.value}>
                          {tTypes(typeItem.value)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-zinc-600">
                      {t("colHydration")}
                    </label>
                    <div className="mt-1 flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-2.5 focus-within:border-amber-600 focus-within:ring-1 focus-within:ring-amber-600 sm:min-h-[36px]">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={ing.hydrationInput}
                        onChange={(e) =>
                          handleHydrationChange(ing.id, e.target.value)
                        }
                        placeholder="—"
                        className="min-w-0 flex-1 bg-transparent font-mono text-base tabular-nums text-zinc-900 outline-none sm:text-sm"
                      />
                      <span className="ml-1 shrink-0 text-xs font-medium text-zinc-500">
                        %
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-3">
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700 sm:min-h-0">
                    <input
                      type="checkbox"
                      checked={ing.isBaseFlour}
                      onChange={(e) =>
                        updateIngredient(ing.id, {
                          isBaseFlour: e.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded border-stone-300 text-amber-700 focus:ring-amber-600"
                    />
                    <span>{t("baseFlourLabel")}</span>
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Instructions Review */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
        <label
          htmlFor="import-review-instructions"
          className="block text-sm font-semibold text-zinc-900"
        >
          {t("instructionsTitle")}
        </label>
        <textarea
          id="import-review-instructions"
          rows={6}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder={t("instructionsPlaceholder")}
          className="mt-2 w-full rounded-xl border border-stone-300 bg-stone-50/40 px-3 py-2.5 text-base leading-relaxed text-zinc-900 outline-none focus:border-amber-600 focus:bg-white focus:ring-1 focus:ring-amber-600 sm:text-sm"
        />
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {error}
        </div>
      )}

      {/* Action Footer */}
      <div className="sticky bottom-3 z-20 flex flex-col-reverse gap-2 rounded-2xl border border-stone-200 bg-white/95 p-3 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <button
          type="button"
          disabled={isPending}
          onClick={onCancel}
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-[38px]"
        >
          {tCommon("cancel")}
        </button>

        <button
          type="button"
          disabled={isPending || !quota.canImport}
          onClick={handleConfirmSave}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-zinc-900 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-zinc-800 disabled:opacity-50 sm:min-h-[38px]"
        >
          <Lock className="h-4 w-4 text-amber-300" />
          <span>{isPending ? t("savingPrivate") : t("confirmSavePrivate")}</span>
          <ArrowRight className="h-4 w-4 text-amber-300" />
        </button>
      </div>
    </div>
  );
}
