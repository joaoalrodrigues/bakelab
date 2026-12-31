"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Download,
  ExternalLink,
  FlaskConical,
  NotebookPen,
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
import { normalizeCategoryKey } from "@/lib/categories";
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
  computePlannerChecklistStats,
  consolidateProductionPlan,
  resolveItemScaleFactor,
  type ConsolidatedRecipeBreakdown,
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

type MobileTab = "recipes" | "list";
type ShoppingFilter = "all" | "pending";
type PendingNavigation =
  | { type: "new" }
  | { type: "load"; plan: SavedProductionPlan };

const QUICK_SCALE_PRESETS = [0.5, 1, 2, 3] as const;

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
  const tCat = useTranslations("categories");

  const nameInputRef = useRef<HTMLInputElement>(null);
  const workspaceTopRef = useRef<HTMLDivElement>(null);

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
  const [showNotes, setShowNotes] = useState<boolean>(
    Boolean(firstPlan?.notes?.trim())
  );
  const [draftItems, setDraftItems] = useState<DraftPlanItem[]>(() =>
    firstPlan ? buildDraftItemsFromPlan(firstPlan, recipeMap, intlLocale) : []
  );
  const [checkedKeys, setCheckedKeys] = useState<string[]>(
    firstPlan?.checkedKeys ?? []
  );
  const [isDirty, setIsDirty] = useState(false);

  // UI view controls
  const [mobileTab, setMobileTab] = useState<MobileTab>("recipes");
  const [pickerOpen, setPickerOpen] = useState<boolean>(
    () => (firstPlan?.items.length ?? 0) === 0
  );
  const [mode, setMode] = useState<ProductionPlanMode>("separate_preferments");
  const [shoppingFilter, setShoppingFilter] = useState<ShoppingFilter>("all");
  const [recipeSearch, setRecipeSearch] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [pendingNav, setPendingNav] = useState<PendingNavigation | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const checkedSet = useMemo(() => new Set(checkedKeys), [checkedKeys]);

  const applyLoadPlan = (plan: SavedProductionPlan) => {
    const items = buildDraftItemsFromPlan(plan, recipeMap, intlLocale);
    setActivePlanId(plan.id);
    setPlanName(plan.name);
    setScheduledFor(toDateInputValue(plan.scheduledFor));
    setNotes(plan.notes ?? "");
    setShowNotes(Boolean(plan.notes?.trim()));
    setDraftItems(items);
    setCheckedKeys(plan.checkedKeys ?? []);
    setPickerOpen(items.length === 0);
    if (items.length === 0) {
      setMobileTab("recipes");
    }
    setIsDirty(false);
    setConfirmDeleteOpen(false);
    setPendingNav(null);
    setError(null);
    setFeedback(null);
  };

  const applyNewPlan = () => {
    setActivePlanId(null);
    setPlanName("");
    setScheduledFor("");
    setNotes("");
    setShowNotes(false);
    setDraftItems([]);
    setCheckedKeys([]);
    setPickerOpen(true);
    setMobileTab("recipes");
    setIsDirty(false);
    setConfirmDeleteOpen(false);
    setPendingNav(null);
    setError(null);
    setFeedback(null);
    window.requestAnimationFrame(() => nameInputRef.current?.focus());
  };

  const requestLoadPlan = (plan: SavedProductionPlan) => {
    if (plan.id === activePlanId) return;
    if (isDirty) {
      setPendingNav({ type: "load", plan });
      setConfirmDeleteOpen(false);
      return;
    }
    applyLoadPlan(plan);
  };

  const requestNewPlan = () => {
    if (!activePlanId && draftItems.length === 0 && !planName.trim()) {
      nameInputRef.current?.focus();
      return;
    }
    if (isDirty) {
      setPendingNav({ type: "new" });
      setConfirmDeleteOpen(false);
      return;
    }
    applyNewPlan();
  };

  const confirmPendingNavigation = () => {
    if (!pendingNav) return;
    if (pendingNav.type === "new") {
      applyNewPlan();
    } else {
      applyLoadPlan(pendingNav.plan);
    }
  };

  const filteredRecipes = useMemo(() => {
    const q = recipeSearch.trim().toLowerCase();
    if (!q) return recipes.slice(0, 16);
    return recipes
      .filter((r) => {
        const catKey = normalizeCategoryKey(r.category);
        const catLabel = catKey ? tCat(catKey).toLowerCase() : r.category.toLowerCase();
        return r.title.toLowerCase().includes(q) || catLabel.includes(q);
      })
      .slice(0, 24);
  }, [recipes, recipeSearch, tCat]);

  const itemByRecipeId = useMemo(() => {
    const map = new Map<string, DraftPlanItem>();
    for (const item of draftItems) {
      if (!map.has(item.recipeId)) {
        map.set(item.recipeId, item);
      }
    }
    return map;
  }, [draftItems]);

  const handleAddOrIncrementRecipe = (recipe: PlannerRecipeSource) => {
    const existing = itemByRecipeId.get(recipe.id);
    if (existing) {
      // Increment batch by +1x instead of creating confusing duplicate cards
      const nextScale = Math.round((existing.scaleFactor + 1) * 100) / 100;
      const nextUnits =
        recipe.yieldUnits && recipe.yieldUnits > 0
          ? Math.round(recipe.yieldUnits * nextScale)
          : null;
      setDraftItems((prev) =>
        prev.map((item) =>
          item.localId === existing.localId
            ? {
                ...item,
                scaleFactor: nextScale,
                targetUnits: nextUnits,
                unitsInput: nextUnits !== null ? String(nextUnits) : "",
                scaleInput: formatEditableNumber(nextScale, intlLocale, 2),
              }
            : item
        )
      );
    } else {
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
    }
    setIsDirty(true);
    setError(null);
    setFeedback(null);
  };

  const handleRemoveItem = (localId: string) => {
    setDraftItems((prev) => {
      const next = prev.filter((item) => item.localId !== localId);
      if (next.length === 0) {
        setPickerOpen(true);
      }
      return next;
    });
    setIsDirty(true);
  };

  const applyPresetScale = (localId: string, factor: number) => {
    setDraftItems((prev) =>
      prev.map((item) => {
        if (item.localId !== localId) return item;
        const recipe = recipeMap.get(item.recipeId);
        const nextUnits =
          recipe?.yieldUnits && recipe.yieldUnits > 0
            ? Math.round(recipe.yieldUnits * factor)
            : null;
        return {
          ...item,
          scaleFactor: factor,
          targetUnits: nextUnits,
          unitsInput: nextUnits !== null ? String(nextUnits) : "",
          scaleInput: formatEditableNumber(factor, intlLocale, 2),
        };
      })
    );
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

  // Map breakdown strictly by draft item localId (handles even legacy duplicate recipes)
  const breakdownByLocalId = useMemo(() => {
    const map = new Map<string, ConsolidatedRecipeBreakdown>();
    for (let i = 0; i < plannerInputs.length; i++) {
      const inputId = plannerInputs[i]?.id;
      const breakdown = consolidated.recipes[i];
      if (inputId && breakdown) {
        map.set(inputId, breakdown);
      }
    }
    return map;
  }, [plannerInputs, consolidated.recipes]);

  const checklistStats = useMemo(
    () => computePlannerChecklistStats(consolidated, mode, checkedSet),
    [consolidated, mode, checkedSet]
  );

  const checklistItemsCount = checklistStats.totalItems;
  const checkedInCurrentListCount = checklistStats.checkedItems;
  const pendingItemsCount = checklistStats.pendingItems;
  const checklistProgressPct = checklistStats.progressPct;

  const visiblePreferments = useMemo(() => {
    if (mode === "separate_preferments" && shoppingFilter === "pending") {
      return consolidated.preferments.filter((p) => !checkedSet.has(p.key));
    }
    return consolidated.preferments;
  }, [consolidated.preferments, mode, shoppingFilter, checkedSet]);

  const visibleIngredients = useMemo(() => {
    if (shoppingFilter === "pending") {
      return consolidated.ingredients.filter((ing) => !checkedSet.has(ing.key));
    }
    return consolidated.ingredients;
  }, [consolidated.ingredients, shoppingFilter, checkedSet]);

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

  const handleSavePlan = (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setFeedback(null);
    setConfirmDeleteOpen(false);
    setPendingNav(null);

    if (planName.trim().length < 2) {
      setError(t("planNameRequired"));
      nameInputRef.current?.focus();
      return;
    }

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

  const handleConfirmDeletePlan = () => {
    if (!activePlanId) return;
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
      setConfirmDeleteOpen(false);
      if (remaining[0]) {
        applyLoadPlan(remaining[0]);
      } else {
        applyNewPlan();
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

  const activePlanLabel =
    plans.find((p) => p.id === activePlanId)?.name || planName.trim();

  return (
    <div className="space-y-5">
      {/* Unified Plan Workspace Bar (Plan Switcher + Identity + All Plan Actions) */}
      <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm print:hidden">
        {/* Row 1: Saved Plans Switcher + New Plan */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 bg-stone-50/80 px-3.5 py-2.5 sm:px-5">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {plans.length > 0 ? (
              <>
                <span className="mr-1 w-full text-[11px] font-semibold uppercase tracking-wide text-zinc-500 sm:w-auto">
                  {t("savedPlansLabel")}:
                </span>
                {plans.map((plan) => {
                  const isActive = plan.id === activePlanId;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => requestLoadPlan(plan)}
                      className={`inline-flex min-h-[44px] min-w-0 max-w-full items-center gap-1.5 rounded-lg border px-2.5 py-1 text-left text-xs font-medium transition-colors sm:min-h-[32px] sm:max-w-[220px] ${
                        isActive
                          ? "border-amber-500 bg-amber-50 text-amber-950 shadow-sm"
                          : "border-stone-200 bg-white text-zinc-700 hover:border-stone-300 hover:bg-stone-100"
                      }`}
                    >
                      <span className="min-w-0 truncate">{plan.name}</span>
                      <span className="shrink-0 rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600">
                        {plan.items.length}
                      </span>
                    </button>
                  );
                })}
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-900">
                <ClipboardList className="h-3.5 w-3.5 text-amber-700" />
                {t("newPlanBadge")}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={requestNewPlan}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 shadow-sm transition-colors hover:bg-stone-50 sm:min-h-[32px]"
          >
            <Plus className="h-3.5 w-3.5 text-amber-700" />
            {t("newPlan")}
          </button>
        </div>

        {/* Unsaved Navigation Guard (inline, non-blocking) */}
        {pendingNav && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-950 sm:px-5">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
              {t("discardChangesWarning")}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingNav(null)}
                className="min-h-[44px] rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-[32px]"
              >
                {t("keepEditingAction")}
              </button>
              <button
                type="button"
                onClick={confirmPendingNavigation}
                className="min-h-[44px] rounded-lg bg-amber-800 px-3 py-1.5 font-semibold text-white hover:bg-amber-900 sm:min-h-[32px]"
              >
                {t("discardChangesAction")}
              </button>
            </div>
          </div>
        )}

        {/* Row 2: Plan Name + Date + Notes Toggle + Unified Action Bar */}
        <form onSubmit={handleSavePlan} className="p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            {/* Identity Inputs */}
            <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="planner-name"
                    className="block text-xs font-semibold text-zinc-700"
                  >
                    {t("planNameLabel")}
                  </label>
                  {isDirty && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
                      {t("unsavedBadge")}
                    </span>
                  )}
                </div>
                <input
                  ref={nameInputRef}
                  id="planner-name"
                  type="text"
                  maxLength={120}
                  value={planName}
                  onChange={(e) => {
                    setPlanName(e.target.value);
                    setIsDirty(true);
                    if (error) setError(null);
                  }}
                  placeholder={t("planNamePlaceholder")}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base font-medium text-zinc-900 outline-none placeholder:font-normal placeholder:text-zinc-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 sm:min-h-[38px] sm:text-sm"
                />
              </div>

              <div className="sm:col-span-5">
                <label
                  htmlFor="planner-date"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  {t("scheduledForLabel")}
                </label>
                <div className="mt-1 flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-2.5 focus-within:border-amber-600 focus-within:ring-1 focus-within:ring-amber-600 sm:min-h-[38px]">
                  <Calendar className="mr-2 h-4 w-4 shrink-0 text-zinc-400" />
                  <input
                    id="planner-date"
                    type="date"
                    value={scheduledFor}
                    onChange={(e) => {
                      setScheduledFor(e.target.value);
                      setIsDirty(true);
                    }}
                    className="min-w-0 flex-1 bg-transparent text-base text-zinc-900 outline-none sm:text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Unified Plan Actions Group */}
            <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-50 sm:min-h-[38px] sm:flex-none sm:text-sm"
              >
                <Save className="h-4 w-4 text-amber-300" />
                {isPending ? t("savingPlan") : t("savePlan")}
              </button>

              <button
                type="button"
                disabled={consolidated.totalRecipes === 0}
                onClick={handlePrint}
                title={t("printButton")}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 shadow-sm transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-[38px]"
              >
                <Printer className="h-4 w-4 text-amber-700" />
                <span>{t("printButton")}</span>
              </button>

              <button
                type="button"
                disabled={consolidated.totalRecipes === 0}
                onClick={handleExportCsv}
                title={t("exportCsvButton")}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 shadow-sm transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-[38px]"
              >
                <Download className="h-4 w-4 text-amber-700" />
                <span>{t("csvShort")}</span>
              </button>

              {activePlanId && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    setConfirmDeleteOpen((prev) => !prev);
                    setPendingNav(null);
                  }}
                  aria-label={t("deletePlan")}
                  title={t("deletePlan")}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-zinc-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 sm:min-h-[38px] sm:min-w-[38px]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Inline Delete Confirmation */}
          {confirmDeleteOpen && activePlanId && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
              <span className="font-medium">
                {t("deleteConfirmInline", { name: activePlanLabel })}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="min-h-[44px] rounded-lg border border-rose-200 bg-white px-3 py-1 font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-[32px]"
                >
                  {tCommon("cancel")}
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleConfirmDeletePlan}
                  className="min-h-[44px] rounded-lg bg-rose-600 px-3 py-1 font-semibold text-white hover:bg-rose-700 disabled:opacity-50 sm:min-h-[32px]"
                >
                  {t("confirmDeleteYes")}
                </button>
              </div>
            </div>
          )}

          {/* Collapsible Notes Row (keeps header light when unused) */}
          <div className="mt-3 border-t border-stone-100 pt-2.5">
            <button
              type="button"
              onClick={() => setShowNotes((prev) => !prev)}
              aria-expanded={showNotes}
              className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-medium text-zinc-600 transition-colors hover:text-zinc-900 sm:min-h-[28px]"
            >
              <NotebookPen className="h-3.5 w-3.5 text-amber-700" />
              <span>
                {showNotes ? t("hideNotesButton") : t("addNotesButton")}
              </span>
              {!showNotes && notes.trim().length > 0 && (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900 ring-1 ring-amber-200">
                  {t("hasNotesBadge")}
                </span>
              )}
              {showNotes ? (
                <ChevronUp className="h-3.5 w-3.5 text-zinc-400" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
              )}
            </button>

            {showNotes && (
              <div className="mt-2">
                <label htmlFor="planner-notes" className="sr-only">
                  {t("notesLabel")}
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
                  className="w-full rounded-lg border border-stone-300 bg-stone-50/40 px-3 py-2 text-base text-zinc-900 outline-none focus:border-amber-600 focus:bg-white focus:ring-1 focus:ring-amber-600 sm:text-sm"
                />
              </div>
            )}
          </div>
        </form>
      </section>

      {/* Inline Feedback & Error Banners */}
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 print:hidden"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label={tCommon("close")}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-100 sm:min-h-[32px] sm:min-w-[32px]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 print:hidden"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label={tCommon("close")}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-emerald-700 hover:bg-emerald-100 sm:min-h-[32px] sm:min-w-[32px]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Printable Header (print-only) */}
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
                <strong>{r.title}</strong> (
                {formatMultiplier(r.scaleFactor, intlLocale)}
                {r.effectiveUnits !== null
                  ? ` · ${formatYieldUnits(r.effectiveUnits, intlLocale)}`
                  : ""}
                )
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Live Summary KPI Strip (always right under the plan header) */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="min-w-0 rounded-xl border border-stone-200 bg-white px-3.5 py-3 shadow-sm print:border-stone-300 print:shadow-none">
          <p className="truncate text-[11px] font-medium uppercase tracking-wide text-zinc-500">
            {t("summaryRecipes")}
          </p>
          <p className="mt-0.5 truncate font-mono text-lg font-bold tabular-nums text-zinc-900 sm:text-xl">
            {consolidated.totalRecipes}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-stone-200 bg-white px-3.5 py-3 shadow-sm print:border-stone-300 print:shadow-none">
          <p className="truncate text-[11px] font-medium uppercase tracking-wide text-zinc-500">
            {t("summaryUnits")}
          </p>
          <p className="mt-0.5 truncate font-mono text-lg font-bold tabular-nums text-zinc-900 sm:text-xl">
            {consolidated.totalUnits !== null
              ? formatYieldUnits(consolidated.totalUnits, intlLocale)
              : "—"}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-stone-200 bg-white px-3.5 py-3 shadow-sm print:border-stone-300 print:shadow-none">
          <p className="truncate text-[11px] font-medium uppercase tracking-wide text-zinc-500">
            {t("summaryTotalWeight")}
          </p>
          <p className="mt-0.5 truncate font-mono text-lg font-bold tabular-nums text-zinc-900 sm:text-xl">
            {formatGrams(consolidated.totalWeightGrams, {
              locale: intlLocale,
            })}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-stone-200 bg-white px-3.5 py-3 shadow-sm print:border-stone-300 print:shadow-none">
          <div className="flex items-center justify-between gap-1">
            <p className="truncate text-[11px] font-medium uppercase tracking-wide text-zinc-500">
              {t("summaryTotalCost")}
            </p>
            {consolidated.hasPricing && !consolidated.hasCompletePricing && (
              <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                {t("partialPricingNote")}
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate font-mono text-lg font-bold tabular-nums text-amber-800 sm:text-xl">
            {formatLocalizedCurrency(
              consolidated.totalEstimatedCost,
              currency,
              locale
            )}
          </p>
          {consolidated.totalRecipes > 0 && !consolidated.hasCompletePricing && (
            <Link
              href="/insumos"
              className="mt-0.5 inline-block text-[11px] font-medium text-amber-800 hover:underline print:hidden"
            >
              {t("missingPricesCta")}
            </Link>
          )}
        </div>
      </section>

      {/* Mobile Step Switcher (< lg): eliminates 5-screen vertical scrolling */}
      <div
        ref={workspaceTopRef}
        role="tablist"
        aria-label={t("title")}
        className="grid grid-cols-2 gap-1.5 rounded-xl border border-stone-200 bg-stone-100/90 p-1 lg:hidden print:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === "recipes"}
          onClick={() => setMobileTab("recipes")}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
            mobileTab === "recipes"
              ? "bg-white text-zinc-900 shadow-sm"
              : "text-zinc-600 hover:text-zinc-900"
          }`}
        >
          <span>{t("stepRecipesTab")}</span>
          <span className="rounded-full bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700">
            {draftItems.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === "list"}
          onClick={() => setMobileTab("list")}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
            mobileTab === "list"
              ? "bg-white text-zinc-900 shadow-sm"
              : "text-zinc-600 hover:text-zinc-900"
          }`}
        >
          <span>{t("stepListTab")}</span>
          {checklistItemsCount > 0 && (
            <span className="rounded-full bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] text-amber-900">
              {checkedInCurrentListCount}/{checklistItemsCount}
            </span>
          )}
        </button>
      </div>

      {/* Main 2-Column Workspace (Desktop: 5/7 side-by-side | Mobile: active tab) */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* STEP 1: Recipes in this bake (Left column) */}
        <section
          className={`rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-5 print:hidden ${
            mobileTab === "recipes" ? "block" : "hidden lg:block"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-900 font-mono text-xs font-bold text-amber-300">
                1
              </span>
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">
                  {t("step1Title")}
                </h2>
                <p className="text-[11px] text-zinc-500">
                  {t("recipesCountBadge", { count: draftItems.length })}
                </p>
              </div>
            </div>

            {recipes.length > 0 && (
              <button
                type="button"
                onClick={() => setPickerOpen((prev) => !prev)}
                aria-expanded={pickerOpen}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors sm:min-h-[34px] ${
                  pickerOpen
                    ? "border-stone-300 bg-stone-100 text-zinc-800 hover:bg-stone-200/70"
                    : "border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100"
                }`}
              >
                {pickerOpen ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                    {t("closeRecipePicker")}
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5 text-amber-700" />
                    {t("openRecipePicker")}
                  </>
                )}
              </button>
            )}
          </div>

          {/* Collapsible Recipe Picker (open by default when plan is empty) */}
          {recipes.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-stone-300 bg-stone-50 p-5 text-center">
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
            pickerOpen && (
              <div className="mt-4 rounded-xl border border-amber-200/80 bg-amber-50/35 p-3">
                <div className="flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-3 focus-within:border-amber-600 focus-within:ring-1 focus-within:ring-amber-600 sm:min-h-[36px]">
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
                      className="ml-1 flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded text-zinc-400 hover:text-zinc-700 sm:min-h-[32px] sm:min-w-[32px]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="mt-2.5 max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
                  {filteredRecipes.length === 0 ? (
                    <p className="py-4 text-center text-xs text-zinc-500">
                      {t("noMatchingRecipes", { query: recipeSearch })}
                    </p>
                  ) : (
                    filteredRecipes.map((recipe) => {
                      const existingItem = itemByRecipeId.get(recipe.id);
                      const catKey = normalizeCategoryKey(recipe.category);
                      const categoryLabel = catKey
                        ? tCat(catKey)
                        : recipe.category;

                      return (
                        <div
                          key={recipe.id}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-colors ${
                            existingItem
                              ? "border-emerald-200 bg-emerald-50/50"
                              : "border-stone-200 bg-white hover:border-stone-300"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-xs font-semibold text-zinc-900 sm:text-sm">
                                {recipe.title}
                              </p>
                              {existingItem && (
                                <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-900">
                                  {t("inPlanStatus")} ·{" "}
                                  {formatMultiplier(
                                    existingItem.scaleFactor,
                                    intlLocale
                                  )}
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[11px] text-zinc-500">
                              {categoryLabel} · v{recipe.currentVersionNumber} ·{" "}
                              {recipe.yieldUnits
                                ? formatYieldUnits(
                                    recipe.yieldUnits,
                                    intlLocale
                                  )
                                : t("noBaseYieldHint")}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleAddOrIncrementRecipe(recipe)}
                            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors sm:min-h-[32px] ${
                              existingItem
                                ? "border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50"
                                : "border-stone-300 bg-white text-zinc-800 hover:bg-stone-100"
                            }`}
                          >
                            {existingItem ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                <span>{t("addAnotherBatch")}</span>
                              </>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5 text-amber-700" />
                                <span>{t("addRecipeButton")}</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )
          )}

          {/* Selected Recipes Cards */}
          {draftItems.length === 0 ? (
            recipes.length > 0 && !pickerOpen ? (
              <div className="mt-4 rounded-xl border border-dashed border-stone-300 bg-stone-50/70 p-6 text-center text-xs text-zinc-500">
                {t("selectedRecipesEmpty")}
              </div>
            ) : null
          ) : (
            <div className="mt-4 space-y-3">
              {draftItems.map((item) => {
                const recipe = recipeMap.get(item.recipeId);
                const breakdown = breakdownByLocalId.get(item.localId);

                return (
                  <div
                    key={item.localId}
                    className="rounded-xl border border-stone-200 bg-stone-50/50 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {recipe ? (
                            <Link
                              href={{
                                pathname: "/recipes/[id]",
                                params: { id: recipe.id },
                              }}
                              target="_blank"
                              title={t("openRecipeNewTab")}
                              className="inline-flex min-w-0 items-center gap-1 text-sm font-semibold text-zinc-900 hover:text-amber-800 hover:underline"
                            >
                              <span className="break-words">{recipe.title}</span>
                              <ExternalLink className="h-3 w-3 shrink-0 text-zinc-400" />
                            </Link>
                          ) : (
                            <p className="break-words text-sm font-semibold text-zinc-900">
                              {t("missingRecipeWarning")}
                            </p>
                          )}

                          {breakdown?.hasPreferment && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                              <FlaskConical className="h-2.5 w-2.5" />
                              {t("hasPrefermentBadge")}
                            </span>
                          )}
                        </div>

                        {recipe && (
                          <p className="mt-0.5 text-[11px] text-zinc-500">
                            v{item.versionNumber ?? recipe.currentVersionNumber}{" "}
                            ·{" "}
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
                                <span className="font-mono font-semibold text-zinc-700">
                                  {formatGrams(breakdown.totalWeightGrams, {
                                    locale: intlLocale,
                                  })}
                                </span>
                                {breakdown.estimatedCost !== null && (
                                  <>
                                    {" "}
                                    ·{" "}
                                    <span className="font-mono font-semibold text-amber-800">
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
                        className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-zinc-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 sm:min-h-[32px] sm:min-w-[32px]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {recipe && (
                      <div className="mt-3 space-y-2.5">
                        {/* Quick Multiplier Presets */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {QUICK_SCALE_PRESETS.map((preset) => {
                            const isActivePreset =
                              Math.abs(item.scaleFactor - preset) < 0.01;
                            return (
                              <button
                                key={preset}
                                type="button"
                                onClick={() =>
                                  applyPresetScale(item.localId, preset)
                                }
                                className={`min-h-[44px] rounded-md border px-2.5 py-1 font-mono text-xs font-medium transition-colors sm:min-h-[28px] ${
                                  isActivePreset
                                    ? "border-amber-500 bg-amber-50 text-amber-950"
                                    : "border-stone-200 bg-white text-zinc-600 hover:border-stone-300 hover:bg-stone-100"
                                }`}
                              >
                                {formatMultiplier(preset, intlLocale)}
                              </button>
                            );
                          })}
                        </div>

                        {/* Exact Units & Scale Inputs (flex items-center suffixes) */}
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {recipe.yieldUnits && recipe.yieldUnits > 0 && (
                            <div>
                              <label className="block text-[11px] font-medium text-zinc-600">
                                {t("targetUnitsLabel")}
                              </label>
                              <div className="mt-1 flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-2.5 focus-within:border-amber-600 focus-within:ring-1 focus-within:ring-amber-600 sm:min-h-[36px]">
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={item.unitsInput}
                                  onChange={(e) =>
                                    handleUnitsChange(
                                      item.localId,
                                      e.target.value
                                    )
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
                            <div className="mt-1 flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-2.5 focus-within:border-amber-600 focus-within:ring-1 focus-within:ring-amber-600 sm:min-h-[36px]">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={item.scaleInput}
                                onChange={(e) =>
                                  handleScaleChange(
                                    item.localId,
                                    e.target.value
                                  )
                                }
                                className="min-w-0 flex-1 bg-transparent font-mono text-base tabular-nums text-zinc-900 outline-none sm:text-sm"
                              />
                              <span className="ml-1.5 shrink-0 select-none text-xs font-medium text-zinc-500">
                                ×
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Mobile shortcut to Step 2 */}
              <div className="pt-1 lg:hidden">
                <button
                  type="button"
                  onClick={() => {
                    setMobileTab("list");
                    workspaceTopRef.current?.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    });
                  }}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-950 ring-1 ring-amber-300 transition-colors hover:bg-amber-100"
                >
                  <ShoppingBasket className="h-4 w-4 text-amber-700" />
                  <span>
                    {t("goToListCta", { count: checklistItemsCount })}
                  </span>
                  <ArrowRight className="h-4 w-4 text-amber-700" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* STEP 2: Preferment Prep & Consolidated Shopping List (Right column / printable) */}
        <div
          className={`print-sheet space-y-5 lg:col-span-7 print:block ${
            mobileTab === "list" ? "block" : "hidden lg:block"
          }`}
        >
          {consolidated.totalRecipes === 0 ? (
            <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white/80 p-8 text-center sm:p-10 print:hidden">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-amber-700">
                <ShoppingBasket className="h-5 w-5" />
              </span>
              <h2 className="mt-3 text-sm font-semibold text-zinc-900">
                {t("emptyListHelperTitle")}
              </h2>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-zinc-500">
                {t("emptyListHelperDesc")}
              </p>
            </section>
          ) : (
            <>
              {/* Sub-section 2A: Preferment Prep + Contextual Mode Toggle (ONLY when preferments exist!) */}
              {consolidated.hasPreferments && (
                <section className="print-avoid-break rounded-2xl border border-amber-200 bg-amber-50/40 p-4 shadow-sm sm:p-5 print:border-stone-300 print:bg-white print:shadow-none">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-2">
                      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <div>
                        <h2 className="text-sm font-semibold text-zinc-900">
                          {t("prefermentsTitle")}
                        </h2>
                        <p className="mt-0.5 text-xs text-zinc-600">
                          {mode === "separate_preferments"
                            ? t("modeSeparateDesc")
                            : t("modeDecomposeDesc")}
                        </p>
                      </div>
                    </div>

                    {/* Contextual Mode Toggle — right inside the preferment card */}
                    <div className="grid shrink-0 grid-cols-2 gap-1 rounded-lg border border-amber-200 bg-white p-0.5 print:hidden">
                      <button
                        type="button"
                        onClick={() => setMode("separate_preferments")}
                        className={`min-h-[44px] rounded-md px-2.5 py-1 text-center text-xs font-semibold leading-tight transition-colors sm:min-h-[30px] ${
                          mode === "separate_preferments"
                            ? "bg-amber-600 text-white shadow-sm"
                            : "text-zinc-600 hover:bg-amber-50 hover:text-zinc-900"
                        }`}
                      >
                        {t("modeSeparate")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode("decompose_to_raw")}
                        className={`min-h-[44px] rounded-md px-2.5 py-1 text-center text-xs font-semibold leading-tight transition-colors sm:min-h-[30px] ${
                          mode === "decompose_to_raw"
                            ? "bg-amber-600 text-white shadow-sm"
                            : "text-zinc-600 hover:bg-amber-50 hover:text-zinc-900"
                        }`}
                      >
                        {t("modeDecompose")}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {visiblePreferments.length === 0 && (
                      <p className="col-span-full rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs font-medium text-emerald-900">
                        {t("allPrefermentsCheckedHint")}
                      </p>
                    )}
                    {visiblePreferments.map((pref) => {
                      const isChecked =
                        mode === "separate_preferments" &&
                        checkedSet.has(pref.key);
                      return (
                        <div
                          key={pref.key}
                          className={`rounded-xl border bg-white p-3 transition-colors ${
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
                                className={`flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border transition-colors sm:min-h-[26px] sm:min-w-[26px] print:hidden ${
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
                                      pct: formatPct(
                                        pref.hydrationPct,
                                        intlLocale
                                      ),
                                    })}
                                  </>
                                )}
                              </p>

                              <p className="mt-1 text-[11px] text-zinc-500">
                                {pref.sources
                                  .map((s) => s.recipeTitle)
                                  .join(" · ")}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Sub-section 2B: Consolidated Shopping & Weighing List */}
              <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5 print:border-stone-300 print:shadow-none">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-900 font-mono text-xs font-bold text-amber-300 print:hidden">
                      2
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-zinc-900 sm:text-base">
                        {t("shoppingListTitle")}
                      </h2>
                      {!activePlanId && consolidated.ingredients.length > 0 && (
                        <p className="text-[11px] text-zinc-500 print:hidden">
                          {t("checklistSaveHint")}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Filter All / Remaining + Progress */}
                  <div className="flex flex-wrap items-center gap-2 print:hidden">
                    <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5">
                      <button
                        type="button"
                        onClick={() => setShoppingFilter("all")}
                        className={`min-h-[44px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors sm:min-h-[28px] ${
                          shoppingFilter === "all"
                            ? "bg-white text-zinc-900 shadow-sm"
                            : "text-zinc-600 hover:text-zinc-900"
                        }`}
                      >
                        {t("filterAllItems", {
                          count: checklistItemsCount,
                        })}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShoppingFilter("pending")}
                        className={`min-h-[44px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors sm:min-h-[28px] ${
                          shoppingFilter === "pending"
                            ? "bg-white text-zinc-900 shadow-sm"
                            : "text-zinc-600 hover:text-zinc-900"
                        }`}
                      >
                        {t("filterPendingItems", {
                          count: pendingItemsCount,
                        })}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                {checklistItemsCount > 0 && (
                  <div className="mt-3 print:hidden">
                    <div className="flex items-center justify-between text-[11px] font-medium text-zinc-600">
                      <span>
                        {t("shoppingListProgress", {
                          checked: checkedInCurrentListCount,
                          total: checklistItemsCount,
                        })}
                      </span>
                      <span className="font-mono tabular-nums">
                        {checklistProgressPct}%
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                        style={{ width: `${checklistProgressPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {visibleIngredients.length === 0 && (
                  <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-6 text-center print:hidden">
                    <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-600" />
                    {pendingItemsCount === 0 ? (
                      <>
                        <p className="mt-2 text-sm font-semibold text-emerald-950">
                          {t("allItemsCheckedTitle")}
                        </p>
                        <p className="mt-0.5 text-xs text-emerald-800">
                          {t("allItemsCheckedDesc")}
                        </p>
                      </>
                    ) : (
                      <p className="mt-2 text-sm font-semibold text-emerald-950">
                        {t("ingredientsCheckedPrefermentsPending", {
                          count: checklistStats.pendingPreferments,
                        })}
                      </p>
                    )}
                  </div>
                )}

                {visibleIngredients.length > 0 && (
                  /* Mobile Cards (< md) */
                  <div className="mt-4 space-y-2.5 md:hidden print:hidden">
                    {visibleIngredients.map((ing) => {
                      const isChecked = checkedSet.has(ing.key);
                      const hasFromPref = ing.sources.some(
                        (s) => s.fromPreferment
                      );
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
                )}

                {/* Desktop & Print Table (>= md or print; print always includes all items) */}
                <div
                  className={`mt-4 overflow-x-auto ${
                    visibleIngredients.length > 0
                      ? "hidden md:block print:block"
                      : "hidden print:block"
                  }`}
                >
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                        <th className="w-10 py-2 pr-2">{t("colCheck")}</th>
                        <th className="py-2 pr-3">{t("colIngredient")}</th>
                        <th className="py-2 pr-3">{t("colType")}</th>
                        <th className="py-2 pr-3 text-right">
                          {t("colWeight")}
                        </th>
                        <th className="py-2 pr-3 text-right">
                          {t("colCost")}
                        </th>
                        <th className="py-2">{t("colRecipes")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {consolidated.ingredients.map((ing) => {
                        const isChecked = checkedSet.has(ing.key);
                        const hiddenByFilter =
                          shoppingFilter === "pending" && isChecked;
                        const hasFromPref = ing.sources.some(
                          (s) => s.fromPreferment
                        );
                        return (
                          <tr
                            key={ing.key}
                            className={`${
                              isChecked
                                ? "bg-emerald-50/40 text-zinc-500"
                                : "hover:bg-stone-50/70"
                            }${hiddenByFilter ? " hidden print:table-row" : ""}`}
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
                                  isChecked ? "line-through" : "text-zinc-900"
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
              </section>
            </>
          )}
        </div>
      </div>

      {/* Floating Save Bar when user has unsaved edits down the page */}
      {isDirty && (
        <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-zinc-900/95 px-4 py-2.5 text-white shadow-lg backdrop-blur print:hidden">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-amber-200 sm:text-sm">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            {t("unsavedBadge")}
          </span>
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleSavePlan()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-zinc-950 shadow-sm transition-colors hover:bg-amber-400 disabled:opacity-50 sm:min-h-[34px] sm:text-sm"
          >
            <Save className="h-4 w-4" />
            {isPending ? t("savingPlan") : t("savePlan")}
          </button>
        </div>
      )}
    </div>
  );
}
