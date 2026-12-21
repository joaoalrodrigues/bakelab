"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Check,
  ClipboardList,
  Download,
  FlaskConical,
  Plus,
  Printer,
  Save,
  Search,
  ShoppingBasket,
  Trash2,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import type { CurrencyCode } from "@/lib/constants";
import {
  formatGrams,
  formatMultiplier,
  formatPct,
  formatYieldUnits,
} from "@/lib/formula";
import {
  formatEditableNumber,
  formatLocalizedCurrency,
  formatShortDate,
  parseLocaleNumber,
} from "@/lib/locale-format";
import {
  buildProductionPlanCsv,
  consolidateProductionPlan,
  resolveItemScaleFactor,
  type PlannerItemInput,
  type PlannerRecipeSource,
  type ProductionPlanMode,
  type SavedProductionPlan,
} from "@/lib/production-plan";
import {
  deleteProductionPlanAction,
  saveProductionPlanAction,
  toggleProductionChecklistAction,
} from "@/app/pro-planner-actions";

interface DraftPlanItem {
  localId: string;
  recipeId: string;
  versionNumber: number | null;
  scaleFactor: number;
  targetUnits: number | null;
  unitsInput: string;
  scaleInput: string;
}

interface ProductionPlannerClientProps {
  initialPlans: SavedProductionPlan[];
  recipes: PlannerRecipeSource[];
  currency: CurrencyCode;
}

function toDateInputValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

function buildDraftItemsFromPlan(
  plan: SavedProductionPlan,
  recipeMap: ReadonlyMap<string, PlannerRecipeSource>,
  intlLocale: string
): DraftPlanItem[] {
  return plan.items.map((item, idx) => {
    const recipe = recipeMap.get(item.recipeId);
    const effectiveScale = recipe
      ? resolveItemScaleFactor({
          scaleFactor: item.scaleFactor,
          targetUnits: item.targetUnits,
          recipe,
        })
      : item.scaleFactor;

    const unitsVal =
      item.targetUnits !== null
        ? item.targetUnits
        : recipe?.yieldUnits
          ? Math.round(recipe.yieldUnits * effectiveScale)
          : null;

    return {
      localId: item.id || `${item.recipeId}-${idx}`,
      recipeId: item.recipeId,
      versionNumber: item.versionNumber,
      scaleFactor: effectiveScale,
      targetUnits: item.targetUnits,
      unitsInput: unitsVal !== null ? String(unitsVal) : "",
      scaleInput: formatEditableNumber(effectiveScale, intlLocale, 2),
    };
  });
}

export function ProductionPlannerClient({
  initialPlans,
  recipes,
  currency,
}: ProductionPlannerClientProps) {
  const router = useRouter();
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("planner");
  const tCommon = useTranslations("common");
  const tTypes = useTranslations("ingredientTypes");

  const recipeMap = useMemo(
    () => new Map(recipes.map((r) => [r.id, r])),
    [recipes]
  );

  const [plans, setPlans] = useState<SavedProductionPlan[]>(initialPlans);
  const firstPlan = initialPlans[0] ?? null;

  const [activePlanId, setActivePlanId] = useState<string | null>(
    firstPlan?.id ?? null
  );
  const [planName, setPlanName] = useState<string>(firstPlan?.name ?? "");
  const [scheduledFor, setScheduledFor] = useState<string>(
    toDateInputValue(firstPlan?.scheduledFor ?? null)
  );
  const [notes, setNotes] = useState<string>(firstPlan?.notes ?? "");
  const [draftItems, setDraftItems] = useState<DraftPlanItem[]>(() =>
    firstPlan ? buildDraftItemsFromPlan(firstPlan, recipeMap, intlLocale) : []
  );
  const [checkedKeys, setCheckedKeys] = useState<string[]>(
    firstPlan?.checkedKeys ?? []
  );
  const [isDirty, setIsDirty] = useState(false);

  const [mode, setMode] = useState<ProductionPlanMode>("separate_preferments");
  const [recipeSearch, setRecipeSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const checkedSet = useMemo(() => new Set(checkedKeys), [checkedKeys]);

  const loadPlanIntoEditor = (plan: SavedProductionPlan) => {
    setActivePlanId(plan.id);
    setPlanName(plan.name);
    setScheduledFor(toDateInputValue(plan.scheduledFor));
    setNotes(plan.notes ?? "");
    setDraftItems(buildDraftItemsFromPlan(plan, recipeMap, intlLocale));
    setCheckedKeys(plan.checkedKeys ?? []);
    setIsDirty(false);
    setError(null);
    setFeedback(null);
  };

  const startNewPlan = () => {
    setActivePlanId(null);
    setPlanName("");
    setScheduledFor("");
    setNotes("");
    setDraftItems([]);
    setCheckedKeys([]);
    setIsDirty(false);
    setError(null);
    setFeedback(null);
  };

  const filteredRecipes = useMemo(() => {
    const q = recipeSearch.trim().toLowerCase();
    if (!q) return recipes.slice(0, 12);
    return recipes
      .filter((r) => r.title.toLowerCase().includes(q))
      .slice(0, 20);
  }, [recipes, recipeSearch]);

  const addedRecipeIds = useMemo(
    () => new Set(draftItems.map((i) => i.recipeId)),
    [draftItems]
  );

  const handleAddRecipe = (recipe: PlannerRecipeSource) => {
    const initialUnits = recipe.yieldUnits ?? null;
    const newItem: DraftPlanItem = {
      localId: `${recipe.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      recipeId: recipe.id,
      versionNumber: recipe.currentVersionNumber,
      scaleFactor: 1,
      targetUnits: initialUnits,
      unitsInput: initialUnits !== null ? String(initialUnits) : "",
      scaleInput: formatEditableNumber(1, intlLocale, 2),
    };
    setDraftItems((prev) => [...prev, newItem]);
    setIsDirty(true);
    setError(null);
    setFeedback(null);
  };

  const handleRemoveItem = (localId: string) => {
    setDraftItems((prev) => prev.filter((item) => item.localId !== localId));
    setIsDirty(true);
  };

  const handleUnitsChange = (localId: string, raw: string) => {
    setDraftItems((prev) =>
      prev.map((item) => {
        if (item.localId !== localId) return item;
        const recipe = recipeMap.get(item.recipeId);
        const parsed = parseLocaleNumber(raw, intlLocale);
        if (
          parsed !== null &&
          parsed > 0 &&
          recipe?.yieldUnits &&
          recipe.yieldUnits > 0
        ) {
          const nextUnits = Math.round(parsed);
          const nextScale = nextUnits / recipe.yieldUnits;
          return {
            ...item,
            unitsInput: raw,
            targetUnits: nextUnits,
            scaleFactor: nextScale,
            scaleInput: formatEditableNumber(nextScale, intlLocale, 2),
          };
        }
        return {
          ...item,
          unitsInput: raw,
          targetUnits: parsed !== null && parsed > 0 ? Math.round(parsed) : null,
        };
      })
    );
    setIsDirty(true);
  };

  const handleScaleChange = (localId: string, raw: string) => {
    setDraftItems((prev) =>
      prev.map((item) => {
        if (item.localId !== localId) return item;
        const recipe = recipeMap.get(item.recipeId);
        const parsed = parseLocaleNumber(raw, intlLocale);
        if (parsed !== null && parsed > 0) {
          const nextUnits =
            recipe?.yieldUnits && recipe.yieldUnits > 0
              ? Math.round(recipe.yieldUnits * parsed)
              : null;
          return {
            ...item,
            scaleInput: raw,
            scaleFactor: parsed,
            targetUnits: null,
            unitsInput: nextUnits !== null ? String(nextUnits) : "",
          };
        }
        return {
          ...item,
          scaleInput: raw,
        };
      })
    );
    setIsDirty(true);
  };

  const plannerInputs: PlannerItemInput[] = useMemo(() => {
    const result: PlannerItemInput[] = [];
    for (let i = 0; i < draftItems.length; i++) {
      const item = draftItems[i];
      const recipe = recipeMap.get(item.recipeId);
      if (!recipe) continue;
      result.push({
        id: item.localId,
        recipeId: item.recipeId,
        versionNumber: item.versionNumber,
        scaleFactor: item.scaleFactor,
        targetUnits: item.targetUnits,
        sortOrder: i,
        recipe,
      });
    }
    return result;
  }, [draftItems, recipeMap]);

  const consolidated = useMemo(
    () =>
      consolidateProductionPlan(plannerInputs, {
        mode,
        locale,
        currency,
      }),
    [plannerInputs, mode, locale, currency]
  );

  const checklistItemsCount = useMemo(() => {
    const prefCount =
      mode === "separate_preferments" ? consolidated.preferments.length : 0;
    return prefCount + consolidated.ingredients.length;
  }, [mode, consolidated.preferments.length, consolidated.ingredients.length]);

  const checkedInCurrentListCount = useMemo(() => {
    let count = 0;
    if (mode === "separate_preferments") {
      for (const p of consolidated.preferments) {
        if (checkedSet.has(p.key)) count += 1;
      }
    }
    for (const ing of consolidated.ingredients) {
      if (checkedSet.has(ing.key)) count += 1;
    }
    return count;
  }, [mode, consolidated.preferments, consolidated.ingredients, checkedSet]);

  const handleToggleChecklist = (key: string) => {
    const prevKeys = checkedKeys;
    const nextSet = new Set(prevKeys);
    if (nextSet.has(key)) {
      nextSet.delete(key);
    } else {
      nextSet.add(key);
    }
    const nextKeys = Array.from(nextSet);
    setCheckedKeys(nextKeys);

    if (!activePlanId) {
      setIsDirty(true);
      return;
    }

    const planIdToUpdate = activePlanId;
    startTransition(async () => {
      const res = await toggleProductionChecklistAction(planIdToUpdate, key);
      if (!res.ok || !res.data) {
        setCheckedKeys(prevKeys);
        setError(res.error ?? t("saveError"));
        return;
      }
      const syncedKeys = res.data.checkedKeys;
      setCheckedKeys(syncedKeys);
      setPlans((prev) =>
        prev.map((p) =>
          p.id === planIdToUpdate ? { ...p, checkedKeys: syncedKeys } : p
        )
      );
    });
  };

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    startTransition(async () => {
      const res = await saveProductionPlanAction({
        id: activePlanId,
        name: planName,
        scheduledFor: scheduledFor || null,
        notes: notes || null,
        checkedKeys,
        items: draftItems.map((item, index) => ({
          recipeId: item.recipeId,
          versionNumber: item.versionNumber,
          scaleFactor: item.scaleFactor,
          targetUnits: item.targetUnits,
          sortOrder: index,
        })),
      });

      if (!res.ok || !res.data) {
        setError(res.error ?? t("saveError"));
        return;
      }

      const saved = res.data;
      setPlans((prev) => {
        const exists = prev.some((p) => p.id === saved.id);
        if (exists) {
          return [saved, ...prev.filter((p) => p.id !== saved.id)];
        }
        return [saved, ...prev];
      });
      setActivePlanId(saved.id);
      setPlanName(saved.name);
      setScheduledFor(toDateInputValue(saved.scheduledFor));
      setNotes(saved.notes ?? "");
      setDraftItems(buildDraftItemsFromPlan(saved, recipeMap, intlLocale));
      setCheckedKeys(saved.checkedKeys);
      setIsDirty(false);
      setFeedback(t("savedFeedback", { name: saved.name }));
      router.refresh();
    });
  };

  const handleDeletePlan = () => {
    if (!activePlanId) return;
    const current = plans.find((p) => p.id === activePlanId);
    const label = current?.name || planName;
    if (
      typeof window !== "undefined" &&
      !window.confirm(t("deleteConfirm", { name: label }))
    ) {
      return;
    }

    setError(null);
    setFeedback(null);
    const idToDelete = activePlanId;

    startTransition(async () => {
      const res = await deleteProductionPlanAction(idToDelete);
      if (!res.ok) {
        setError(res.error ?? t("deleteError"));
        return;
      }

      const remaining = plans.filter((p) => p.id !== idToDelete);
      setPlans(remaining);
      if (remaining[0]) {
        loadPlanIntoEditor(remaining[0]);
      } else {
        startNewPlan();
      }
      setFeedback(t("deletedFeedback"));
      router.refresh();
    });
  };

  const handleExportCsv = () => {
    const csv = buildProductionPlanCsv(consolidated, {
      planName: planName.trim() || t("title"),
      locale,
      currency,
      checkedKeys,
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const slug = (planName.trim() || "fornolab-plan")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${slug || "production-plan"}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  return (
    <div className="space-y-6">
      {/* Plan selector bar */}
      <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm print:hidden">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {t("savedPlansLabel")}
            </p>
            {plans.length === 0 ? (
              <p className="mt-1 text-xs text-zinc-500">{t("noPlansYet")}</p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {plans.map((plan) => {
                  const isActive = plan.id === activePlanId;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => loadPlanIntoEditor(plan)}
                      className={`inline-flex min-h-[44px] max-w-full items-center gap-1.5 rounded-lg border px-3 py-1.5 text-left text-xs font-medium transition-colors sm:min-h-[36px] ${
                        isActive
                          ? "border-amber-500 bg-amber-50 text-amber-950 shadow-sm"
                          : "border-stone-200 bg-stone-50 text-zinc-700 hover:border-stone-300 hover:bg-stone-100"
                      }`}
                    >
                      <span className="truncate">{plan.name}</span>
                      <span className="shrink-0 rounded bg-white/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
                        {plan.items.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={startNewPlan}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 shadow-sm hover:bg-stone-50 sm:min-h-[38px]"
          >
            <Plus className="h-4 w-4 text-amber-700" />
            {t("newPlan")}
          </button>
        </div>
      </section>

      {/* Feedback & error banners */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 print:hidden"
        >
          {error}
        </div>
      )}
      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 print:hidden"
        >
          {feedback}
        </div>
      )}

      {/* Plan details form */}
      <form
        onSubmit={handleSavePlan}
        className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5 print:hidden"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="planner-name"
              className="block text-xs font-semibold text-zinc-700"
            >
              {t("planNameLabel")}
            </label>
            <input
              id="planner-name"
              type="text"
              required
              maxLength={120}
              value={planName}
              onChange={(e) => {
                setPlanName(e.target.value);
                setIsDirty(true);
              }}
              placeholder={t("planNamePlaceholder")}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base text-zinc-900 outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600 sm:min-h-[38px] sm:text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="planner-date"
              className="block text-xs font-semibold text-zinc-700"
            >
              {t("scheduledForLabel")}
            </label>
            <input
              id="planner-date"
              type="date"
              value={scheduledFor}
              onChange={(e) => {
                setScheduledFor(e.target.value);
                setIsDirty(true);
              }}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base text-zinc-900 outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600 sm:min-h-[38px] sm:text-sm"
            />
          </div>
        </div>

        <div className="mt-3">
          <label
            htmlFor="planner-notes"
            className="block text-xs font-semibold text-zinc-700"
          >
            {t("notesLabel")}{" "}
            <span className="font-normal text-zinc-400">
              ({tCommon("optional")})
            </span>
          </label>
          <textarea
            id="planner-notes"
            rows={2}
            maxLength={2000}
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              setIsDirty(true);
            }}
            placeholder={t("notesPlaceholder")}
            className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base text-zinc-900 outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600 sm:text-sm"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
          <div className="flex items-center gap-2">
            {isDirty && (
              <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-900">
                {t("unsavedBadge")}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activePlanId && (
              <button
                type="button"
                disabled={isPending}
                onClick={handleDeletePlan}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 sm:min-h-[38px]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t("deletePlan")}
              </button>
            )}

            <button
              type="submit"
              disabled={isPending || planName.trim().length < 2}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-zinc-800 disabled:opacity-50 sm:min-h-[38px] sm:text-sm"
            >
              <Save className="h-4 w-4 text-amber-300" />
              {isPending ? t("savingPlan") : t("savePlan")}
            </button>
          </div>
        </div>
      </form>

      {/* Recipe picker + Selected recipes */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 print:hidden">
        {/* Recipe picker */}
        <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm lg:col-span-5">
          <h2 className="text-sm font-semibold text-zinc-900">
            {t("addRecipeTitle")}
          </h2>

          {recipes.length === 0 ? (
            <div className="mt-3 rounded-lg border border-dashed border-stone-300 bg-stone-50 p-4 text-center">
              <p className="text-xs text-zinc-600">{t("noRecipesYet")}</p>
              <Link
                href="/recipes/new"
                className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 sm:min-h-[36px]"
              >
                <Plus className="h-3.5 w-3.5" />
                {t("createFirstRecipe")}
              </Link>
            </div>
          ) : (
            <>
              <div className="mt-3 flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-stone-50 px-3 focus-within:border-amber-600 focus-within:bg-white focus-within:ring-1 focus-within:ring-amber-600 sm:min-h-[38px]">
                <Search className="mr-2 h-4 w-4 shrink-0 text-zinc-400" />
                <input
                  type="search"
                  value={recipeSearch}
                  onChange={(e) => setRecipeSearch(e.target.value)}
                  placeholder={t("searchRecipesPlaceholder")}
                  className="min-w-0 flex-1 bg-transparent text-base text-zinc-900 outline-none placeholder:text-zinc-400 sm:text-sm"
                />
                {recipeSearch && (
                  <button
                    type="button"
                    onClick={() => setRecipeSearch("")}
                    aria-label={tCommon("clearSearch")}
                    className="ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded text-zinc-400 hover:text-zinc-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-0.5">
                {filteredRecipes.length === 0 ? (
                  <p className="py-4 text-center text-xs text-zinc-500">
                    {t("noMatchingRecipes", { query: recipeSearch })}
                  </p>
                ) : (
                  filteredRecipes.map((recipe) => {
                    const alreadyAdded = addedRecipeIds.has(recipe.id);
                    return (
                      <div
                        key={recipe.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-stone-50/60 px-3 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-zinc-900 sm:text-sm">
                            {recipe.title}
                          </p>
                          <p className="truncate text-[11px] text-zinc-500">
                            v{recipe.currentVersionNumber} ·{" "}
                            {recipe.yieldUnits
                              ? formatYieldUnits(recipe.yieldUnits, intlLocale)
                              : t("noBaseYieldHint")}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAddRecipe(recipe)}
                          className={`inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors sm:min-h-[34px] ${
                            alreadyAdded
                              ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                              : "border-stone-300 bg-white text-zinc-800 hover:bg-stone-100"
                          }`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {alreadyAdded ? t("addedBadge") : t("addRecipeButton")}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </section>

        {/* Selected recipes in batch */}
        <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900">
              {t("selectedRecipesTitle")}
            </h2>
            <span className="rounded-full bg-stone-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-zinc-700">
              {draftItems.length}
            </span>
          </div>

          {draftItems.length === 0 ? (
            <div className="mt-3 rounded-lg border border-dashed border-stone-300 bg-stone-50/70 p-6 text-center text-xs text-zinc-500">
              {t("selectedRecipesEmpty")}
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              {draftItems.map((item) => {
                const recipe = recipeMap.get(item.recipeId);
                const breakdown = consolidated.recipes.find(
                  (r) => r.recipeId === item.recipeId
                );

                return (
                  <div
                    key={item.localId}
                    className="rounded-xl border border-stone-200 bg-stone-50/50 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm font-semibold text-zinc-900">
                          {recipe ? recipe.title : t("missingRecipeWarning")}
                        </p>
                        {recipe && (
                          <p className="mt-0.5 text-[11px] text-zinc-500">
                            v{item.versionNumber ?? recipe.currentVersionNumber} ·{" "}
                            {recipe.yieldUnits
                              ? t("baseYieldHint", {
                                  yield: formatYieldUnits(
                                    recipe.yieldUnits,
                                    intlLocale
                                  ),
                                })
                              : t("noBaseYieldHint")}
                            {breakdown && (
                              <>
                                {" "}
                                ·{" "}
                                <span className="font-mono font-medium text-zinc-700">
                                  {formatGrams(breakdown.totalWeightGrams, {
                                    locale: intlLocale,
                                  })}
                                </span>
                                {breakdown.estimatedCost !== null && (
                                  <>
                                    {" "}
                                    ·{" "}
                                    <span className="font-mono font-medium text-amber-800">
                                      {formatLocalizedCurrency(
                                        breakdown.estimatedCost,
                                        currency,
                                        locale
                                      )}
                                    </span>
                                  </>
                                )}
                              </>
                            )}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.localId)}
                        aria-label={t("removeRecipeAria", {
                          title: recipe?.title ?? "",
                        })}
                        className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-zinc-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 sm:min-h-[34px] sm:min-w-[34px]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {recipe && (
                      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {recipe.yieldUnits && recipe.yieldUnits > 0 && (
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-600">
                              {t("targetUnitsLabel")}
                            </label>
                            <div className="mt-1 flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-2.5 focus-within:border-amber-600 focus-within:ring-1 focus-within:ring-amber-600 sm:min-h-[38px]">
                              <input
                                type="text"
                                inputMode="numeric"
                                value={item.unitsInput}
                                onChange={(e) =>
                                  handleUnitsChange(item.localId, e.target.value)
                                }
                                className="min-w-0 flex-1 bg-transparent font-mono text-base tabular-nums text-zinc-900 outline-none sm:text-sm"
                              />
                              <span className="ml-1.5 shrink-0 select-none text-xs font-medium text-zinc-500">
                                {locale === "pt" ? "un" : "ea"}
                              </span>
                            </div>
                          </div>
                        )}

                        <div>
                          <label className="block text-[11px] font-medium text-zinc-600">
                            {t("scaleFactorLabel")}
                          </label>
                          <div className="mt-1 flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-2.5 focus-within:border-amber-600 focus-within:ring-1 focus-within:ring-amber-600 sm:min-h-[38px]">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={item.scaleInput}
                              onChange={(e) =>
                                handleScaleChange(item.localId, e.target.value)
                              }
                              className="min-w-0 flex-1 bg-transparent font-mono text-base tabular-nums text-zinc-900 outline-none sm:text-sm"
                            />
                            <span className="ml-1.5 shrink-0 select-none text-xs font-medium text-zinc-500">
                              ×
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Printable Production Sheet */}
      <div className="print-sheet space-y-5">
        {/* Print-only header */}
        <div className="hidden border-b border-stone-300 pb-3 print:block">
          <div className="flex items-baseline justify-between gap-4">
            <h1 className="text-xl font-bold text-zinc-900">
              {planName.trim() || t("title")}
            </h1>
            <p className="text-xs text-zinc-500">
              {t("printHeaderMeta", {
                date: formatShortDate(new Date(), locale),
              })}
            </p>
          </div>
          {scheduledFor && (
            <p className="mt-1 text-xs font-medium text-zinc-700">
              {t("printScheduledFor", {
                date: formatShortDate(`${scheduledFor}T12:00:00Z`, locale, "UTC"),
              })}
            </p>
          )}
          {notes.trim() && (
            <p className="mt-1 text-xs text-zinc-600">{notes.trim()}</p>
          )}
          {consolidated.recipes.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2 text-xs text-zinc-700">
              {consolidated.recipes.map((r, i) => (
                <span
                  key={`${r.recipeId}-${i}`}
                  className="rounded border border-stone-300 px-2 py-0.5"
                >
                  <strong>{r.title}</strong> ({formatMultiplier(r.scaleFactor, intlLocale)}
                  {r.effectiveUnits !== null
                    ? ` · ${formatYieldUnits(r.effectiveUnits, intlLocale)}`
                    : ""}
                  )
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Summary KPI Strip */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-stone-200 bg-white p-3.5 shadow-sm print:border-stone-300 print:shadow-none">
            <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
              {t("summaryRecipes")}
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-zinc-900 sm:text-xl">
              {consolidated.totalRecipes}
            </p>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white p-3.5 shadow-sm print:border-stone-300 print:shadow-none">
            <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
              {t("summaryUnits")}
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-zinc-900 sm:text-xl">
              {consolidated.totalUnits !== null
                ? formatYieldUnits(consolidated.totalUnits, intlLocale)
                : "—"}
            </p>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white p-3.5 shadow-sm print:border-stone-300 print:shadow-none">
            <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
              {t("summaryTotalWeight")}
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-zinc-900 sm:text-xl">
              {formatGrams(consolidated.totalWeightGrams, {
                locale: intlLocale,
              })}
            </p>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white p-3.5 shadow-sm print:border-stone-300 print:shadow-none">
            <div className="flex items-center justify-between gap-1">
              <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                {t("summaryTotalCost")}
              </p>
              {consolidated.hasPricing && !consolidated.hasCompletePricing && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                  {t("partialPricingNote")}
                </span>
              )}
            </div>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-amber-800 sm:text-xl">
              {formatLocalizedCurrency(
                consolidated.totalEstimatedCost,
                currency,
                locale
              )}
            </p>
          </div>
        </section>

        {/* Controls: Mode Toggle + Print & CSV */}
        <section className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between print:hidden">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-zinc-700">
              {t("modeLabel")}
            </p>
            <div className="mt-1.5 grid grid-cols-1 gap-2 sm:inline-flex">
              <button
                type="button"
                onClick={() => setMode("separate_preferments")}
                className={`min-h-[44px] rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors sm:min-h-[36px] ${
                  mode === "separate_preferments"
                    ? "border-amber-500 bg-amber-50 text-amber-950"
                    : "border-stone-200 bg-stone-50 text-zinc-700 hover:bg-stone-100"
                }`}
              >
                {t("modeSeparate")}
              </button>
              <button
                type="button"
                onClick={() => setMode("decompose_to_raw")}
                className={`min-h-[44px] rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors sm:min-h-[36px] ${
                  mode === "decompose_to_raw"
                    ? "border-amber-500 bg-amber-50 text-amber-950"
                    : "border-stone-200 bg-stone-50 text-zinc-700 hover:bg-stone-100"
                }`}
              >
                {t("modeDecompose")}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500">
              {mode === "separate_preferments"
                ? t("modeSeparateDesc")
                : t("modeDecomposeDesc")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={consolidated.totalRecipes === 0}
              onClick={handleExportCsv}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 shadow-sm hover:bg-stone-50 disabled:opacity-50 sm:min-h-[38px] sm:flex-none"
            >
              <Download className="h-4 w-4 text-amber-700" />
              {t("exportCsvButton")}
            </button>

            <button
              type="button"
              disabled={consolidated.totalRecipes === 0}
              onClick={handlePrint}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-zinc-800 disabled:opacity-50 sm:min-h-[38px] sm:flex-none"
            >
              <Printer className="h-4 w-4 text-amber-300" />
              {t("printButton")}
            </button>
          </div>
        </section>

        {/* Preferment Prep Section */}
        {consolidated.hasPreferments && (
          <section className="print-avoid-break rounded-xl border border-amber-200 bg-amber-50/40 p-4 shadow-sm sm:p-5 print:border-stone-300 print:bg-white print:shadow-none">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-amber-700" />
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900">
                    {t("prefermentsTitle")}
                  </h2>
                  <p className="text-xs text-zinc-600">
                    {t("prefermentsSubtitle")}
                  </p>
                </div>
              </div>
              {scheduledFor && (
                <span className="hidden items-center gap-1 rounded-full border border-amber-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-amber-900 sm:inline-flex print:hidden">
                  <Calendar className="h-3 w-3" />
                  {formatShortDate(`${scheduledFor}T12:00:00Z`, locale, "UTC")}
                </span>
              )}
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {consolidated.preferments.map((pref) => {
                const isChecked =
                  mode === "separate_preferments" && checkedSet.has(pref.key);
                return (
                  <div
                    key={pref.key}
                    className={`rounded-lg border bg-white p-3 transition-colors ${
                      isChecked
                        ? "border-emerald-300 bg-emerald-50/40"
                        : "border-amber-200/80"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {mode === "separate_preferments" && (
                        <button
                          type="button"
                          onClick={() => handleToggleChecklist(pref.key)}
                          aria-pressed={isChecked}
                          className={`mt-0.5 flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border transition-colors sm:min-h-[28px] sm:min-w-[28px] print:hidden ${
                            isChecked
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-stone-300 bg-white text-transparent hover:border-amber-500"
                          }`}
                        >
                          <Check className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                        </button>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p
                            className={`break-words text-sm font-semibold ${
                              isChecked
                                ? "text-zinc-500 line-through"
                                : "text-zinc-900"
                            }`}
                          >
                            {pref.name}
                          </p>
                          <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-amber-900">
                            {formatGrams(pref.totalWeightGrams, {
                              locale: intlLocale,
                            })}
                          </span>
                        </div>

                        <p className="mt-1 text-xs text-zinc-600">
                          {t("prefermentComposition", {
                            flour: formatGrams(pref.flourGrams, {
                              locale: intlLocale,
                            }),
                            water: formatGrams(pref.waterGrams, {
                              locale: intlLocale,
                            }),
                          })}
                          {pref.hydrationPct !== null && (
                            <>
                              {" "}
                              ·{" "}
                              {t("prefermentHydration", {
                                pct: formatPct(pref.hydrationPct, intlLocale),
                              })}
                            </>
                          )}
                        </p>

                        <p className="mt-1 text-[11px] text-zinc-500">
                          {pref.sources.map((s) => s.recipeTitle).join(" · ")}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Consolidated Shopping List */}
        <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5 print:border-stone-300 print:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShoppingBasket className="h-4 w-4 text-amber-700" />
              <h2 className="text-sm font-semibold text-zinc-900 sm:text-base">
                {t("shoppingListTitle")}
              </h2>
            </div>

            {checklistItemsCount > 0 && (
              <span className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 font-mono text-xs font-medium text-zinc-700 print:hidden">
                {t("shoppingListProgress", {
                  checked: checkedInCurrentListCount,
                  total: checklistItemsCount,
                })}
              </span>
            )}
          </div>

          {!activePlanId && consolidated.ingredients.length > 0 && (
            <p className="mt-1.5 text-[11px] text-zinc-500 print:hidden">
              {t("checklistSaveHint")}
            </p>
          )}

          {consolidated.ingredients.length === 0 ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-lg border border-dashed border-stone-300 bg-stone-50/70 p-8 text-center">
              <ClipboardList className="h-6 w-6 text-zinc-400" />
              <p className="mt-2 text-xs text-zinc-500">
                {t("shoppingListEmpty")}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Cards (< md) */}
              <div className="mt-4 space-y-2.5 md:hidden print:hidden">
                {consolidated.ingredients.map((ing) => {
                  const isChecked = checkedSet.has(ing.key);
                  const hasFromPref = ing.sources.some((s) => s.fromPreferment);
                  return (
                    <div
                      key={ing.key}
                      className={`rounded-xl border p-3 transition-colors ${
                        isChecked
                          ? "border-emerald-200 bg-emerald-50/40"
                          : "border-stone-200 bg-stone-50/40"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleChecklist(ing.key)}
                          aria-pressed={isChecked}
                          className={`flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border transition-colors ${
                            isChecked
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-stone-300 bg-white text-transparent hover:border-amber-500"
                          }`}
                        >
                          <Check className="h-4 w-4" />
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <p
                              className={`break-words text-sm font-semibold ${
                                isChecked
                                  ? "text-zinc-500 line-through"
                                  : "text-zinc-900"
                              }`}
                            >
                              {ing.name}
                            </p>
                            <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-zinc-900">
                              {formatGrams(ing.totalWeightGrams, {
                                locale: intlLocale,
                              })}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 text-xs">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 ring-1 ring-stone-200">
                                {tTypes(ing.ingredientType)}
                              </span>
                              {hasFromPref && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                                  {t("fromPrefermentTag")}
                                </span>
                              )}
                            </div>

                            {ing.estimatedCost !== null && (
                              <span className="font-mono text-xs font-medium tabular-nums text-amber-800">
                                {formatLocalizedCurrency(
                                  ing.estimatedCost,
                                  currency,
                                  locale
                                )}
                              </span>
                            )}
                          </div>

                          <p className="mt-1.5 break-words text-[11px] text-zinc-500">
                            {ing.sources
                              .map(
                                (s) =>
                                  `${s.recipeTitle} (${formatGrams(s.weightGrams, { locale: intlLocale })})`
                              )
                              .join(" · ")}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop & Print Table (>= md or print) */}
              <div className="mt-4 hidden overflow-x-auto md:block print:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                      <th className="w-10 py-2 pr-2">{t("colCheck")}</th>
                      <th className="py-2 pr-3">{t("colIngredient")}</th>
                      <th className="py-2 pr-3">{t("colType")}</th>
                      <th className="py-2 pr-3 text-right">{t("colWeight")}</th>
                      <th className="py-2 pr-3 text-right">{t("colCost")}</th>
                      <th className="py-2">{t("colRecipes")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {consolidated.ingredients.map((ing) => {
                      const isChecked = checkedSet.has(ing.key);
                      const hasFromPref = ing.sources.some(
                        (s) => s.fromPreferment
                      );
                      return (
                        <tr
                          key={ing.key}
                          className={
                            isChecked
                              ? "bg-emerald-50/40 text-zinc-500"
                              : "hover:bg-stone-50/70"
                          }
                        >
                          <td className="py-2.5 pr-2">
                            <button
                              type="button"
                              onClick={() => handleToggleChecklist(ing.key)}
                              aria-pressed={isChecked}
                              className={`flex h-6 w-6 items-center justify-center rounded border transition-colors print:border-zinc-400 ${
                                isChecked
                                  ? "border-emerald-600 bg-emerald-600 text-white"
                                  : "border-stone-300 bg-white text-transparent hover:border-amber-500"
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </td>
                          <td className="py-2.5 pr-3 font-medium">
                            <span
                              className={
                                isChecked
                                  ? "line-through"
                                  : "text-zinc-900"
                              }
                            >
                              {ing.name}
                            </span>
                            {hasFromPref && (
                              <span className="ml-1.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                                {t("fromPrefermentTag")}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pr-3 text-xs text-zinc-600">
                            {tTypes(ing.ingredientType)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums text-zinc-900">
                            {formatGrams(ing.totalWeightGrams, {
                              locale: intlLocale,
                            })}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums text-amber-800">
                            {formatLocalizedCurrency(
                              ing.estimatedCost,
                              currency,
                              locale
                            )}
                          </td>
                          <td className="py-2.5 text-xs text-zinc-500">
                            {ing.sources
                              .map(
                                (s) =>
                                  `${s.recipeTitle} (${formatGrams(s.weightGrams, { locale: intlLocale })})`
                              )
                              .join(" · ")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-stone-200 font-semibold text-zinc-900">
                      <td className="py-2.5 pr-2" />
                      <td className="py-2.5 pr-3" colSpan={2}>
                        {t("summaryTotalWeight")}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {formatGrams(consolidated.totalWeightGrams, {
                          locale: intlLocale,
                        })}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-amber-800 tabular-nums">
                        {formatLocalizedCurrency(
                          consolidated.totalEstimatedCost,
                          currency,
                          locale
                        )}
                      </td>
                      <td className="py-2.5" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
