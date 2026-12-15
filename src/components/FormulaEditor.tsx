"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Eye,
  GitCommitHorizontal,
  GitFork,
  Globe,
  Layers,
  Lock,
  PenLine,
  Plus,
  RotateCcw,
  Save,
  Scale,
  Trash2,
  Wheat,
} from "lucide-react";
import {
  DEFAULT_CURRENCY,
  DEFAULT_USER_PLAN,
  getCurrencyMeta,
  RECIPE_CATEGORIES,
  SUGGESTED_INGREDIENT_GROUPS,
  type CurrencyCode,
  type UserPlan,
} from "@/lib/constants";
import {
  computeCostPerUnit,
  computeFormulaSummary,
  formatCurrency,
  formatGrams,
  formatPct,
  normalizeIngredientName,
  scaleFactorFromTargetWeight,
} from "@/lib/formula";
import {
  buildCatalogPriceMap,
  resolveIngredientPrice,
} from "@/lib/ingredient-catalog";
import {
  areDraftStatesEqual,
  clearRecipeDraft,
  formatDraftTime,
  readRecipeDraft,
  writeRecipeDraft,
  type RecipeDraftFormState,
  type RecipeDraftIngredient,
} from "@/lib/recipe-draft";
import { commitNewVersionAction, createRecipeAction } from "@/app/actions";
import { MarkdownPreview } from "@/components/MarkdownPreview";

type EditorIngredientRow = RecipeDraftIngredient;

interface ForkSourceInfo {
  id: string;
  title: string;
  authorUsername: string | null;
}

interface FormulaEditorProps {
  mode: "create" | "edit";
  userId: string;
  currency?: CurrencyCode;
  userPlan?: UserPlan;
  catalogItems?: Array<{ name: string; pricePerKg: number }>;
  recipeId?: string;
  currentVersionNumber?: number;
  initialTitle?: string;
  initialCategory?: string;
  initialIsPublic?: boolean;
  initialCommitMessage?: string;
  initialInstructions?: string;
  initialYieldUnits?: number | null;
  initialYieldUnitWeightGrams?: number | null;
  initialYieldPanSize?: string | null;
  initialIngredients?: Array<{
    name: string;
    weightGrams: number;
    pricePerKg?: number | null;
    isPriceOverride?: boolean;
    groupName?: string | null;
    isBaseFlour: boolean;
  }>;
  forkedFromVersion?: number | null;
  forkSource?: ForkSourceInfo | null;
}

function makeRow(
  name = "",
  weightGrams = "",
  isBaseFlour = false,
  explicitLocalId?: string,
  pricePerKg = "",
  isPriceOverride = false,
  groupName = ""
): EditorIngredientRow {
  return {
    localId:
      explicitLocalId ??
      `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    weightGrams,
    pricePerKg,
    isPriceOverride,
    groupName,
    isBaseFlour,
  };
}

const DEFAULT_MARKDOWN_TEMPLATE = `### Mistura & Fermentação
- Temperatura desejada da massa: **25°C**
- Tempo de fermentação: ...

### Cocção
- Forno pré-aquecido a **240°C**`;

const LEAVE_CONFIRMATION_MESSAGE =
  "Você tem alterações não salvas. Deseja sair desta página? O rascunho continuará salvo no navegador.";

export function FormulaEditor({
  mode,
  userId,
  currency = DEFAULT_CURRENCY,
  userPlan = DEFAULT_USER_PLAN,
  catalogItems = [],
  recipeId,
  currentVersionNumber = 0,
  initialTitle = "",
  initialCategory = RECIPE_CATEGORIES[0],
  initialIsPublic = false,
  initialCommitMessage,
  initialInstructions = DEFAULT_MARKDOWN_TEMPLATE,
  initialYieldUnits = null,
  initialYieldUnitWeightGrams = null,
  initialYieldPanSize = null,
  initialIngredients,
  forkedFromVersion = null,
  forkSource = null,
}: FormulaEditorProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const initialFormState: RecipeDraftFormState = useMemo(() => {
    const isPresetCategory = RECIPE_CATEGORIES.includes(
      initialCategory as never
    );
    return {
      title: initialTitle,
      categorySelect: isPresetCategory ? initialCategory : "__custom__",
      customCategory: isPresetCategory ? "" : initialCategory,
      commitMessage:
        mode === "create"
          ? "Versão inicial da fórmula"
          : forkedFromVersion
            ? `Nova versão baseada em v${forkedFromVersion}`
            : "",
      isPublic: initialIsPublic,
      yieldUnits:
        initialYieldUnits !== null && initialYieldUnits !== undefined
          ? String(initialYieldUnits)
          : "",
      yieldUnitWeightGrams:
        initialYieldUnitWeightGrams !== null &&
        initialYieldUnitWeightGrams !== undefined
          ? String(initialYieldUnitWeightGrams)
          : "",
      yieldPanSize: initialYieldPanSize ?? "",
      instructions: initialInstructions,
      rows:
        initialIngredients && initialIngredients.length > 0
          ? initialIngredients.map((ing, index) =>
              makeRow(
                ing.name,
                String(ing.weightGrams),
                ing.isBaseFlour,
                `init-${index}`,
                ing.pricePerKg !== null && ing.pricePerKg !== undefined
                  ? String(ing.pricePerKg)
                  : "",
                Boolean(ing.isPriceOverride),
                ing.groupName ?? ""
              )
            )
          : [
              makeRow("Farinha de Trigo", "500", true, "init-0", "", false, ""),
              makeRow("Água", "350", false, "init-1", "", false, ""),
              makeRow("Sal", "10", false, "init-2", "", false, ""),
            ],
    };
  }, [
    forkedFromVersion,
    initialCategory,
    initialIngredients,
    initialInstructions,
    initialIsPublic,
    initialTitle,
    initialYieldPanSize,
    initialYieldUnitWeightGrams,
    initialYieldUnits,
    mode,
  ]);

  const [title, setTitle] = useState(initialFormState.title);
  const [categorySelect, setCategorySelect] = useState(
    initialFormState.categorySelect
  );
  const [customCategory, setCustomCategory] = useState(
    initialFormState.customCategory
  );
  const [commitMessage, setCommitMessage] = useState(
    initialCommitMessage ?? initialFormState.commitMessage
  );
  const [isPublic, setIsPublic] = useState<boolean>(initialFormState.isPublic);
  const [confirmMakePublic, setConfirmMakePublic] = useState(false);

  const [yieldUnits, setYieldUnits] = useState<string>(
    initialFormState.yieldUnits
  );
  const [yieldUnitWeightGrams, setYieldUnitWeightGrams] = useState<string>(
    initialFormState.yieldUnitWeightGrams
  );
  const [yieldPanSize, setYieldPanSize] = useState<string>(
    initialFormState.yieldPanSize
  );

  const [instructions, setInstructions] = useState(
    initialFormState.instructions
  );
  const [markdownTab, setMarkdownTab] = useState<"write" | "preview">("write");

  const [rows, setRows] = useState<EditorIngredientRow[]>(() =>
    initialFormState.rows.map((row) => ({ ...row }))
  );

  // Draft & leave-confirmation state
  const [draftChecked, setDraftChecked] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [restoredDraftBanner, setRestoredDraftBanner] = useState<{
    savedAt: number;
  } | null>(null);

  const formRef = useRef<HTMLFormElement | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const isSavedSuccessfullyRef = useRef(false);
  const hydratedDraftKeyRef = useRef<string | null>(null);
  const hasGuardEntryRef = useRef(false);
  const bypassPopstateGuardRef = useRef(false);

  // Non-destructive bench scaling preview
  const [previewScaleFactor, setPreviewScaleFactor] = useState<number>(1);
  const [previewTargetWeight, setPreviewTargetWeight] = useState<string>("");

  const [error, setError] = useState<string | null>(null);

  const currentFormState: RecipeDraftFormState = useMemo(
    () => ({
      title,
      categorySelect,
      customCategory,
      commitMessage,
      isPublic,
      yieldUnits,
      yieldUnitWeightGrams,
      yieldPanSize,
      instructions,
      rows,
    }),
    [
      title,
      categorySelect,
      customCategory,
      commitMessage,
      isPublic,
      yieldUnits,
      yieldUnitWeightGrams,
      yieldPanSize,
      instructions,
      rows,
    ]
  );

  const hasUnsavedChanges = useMemo(
    () => !areDraftStatesEqual(currentFormState, initialFormState),
    [currentFormState, initialFormState]
  );

  const currentFormStateRef = useRef(currentFormState);
  currentFormStateRef.current = currentFormState;

  const hasUnsavedChangesRef = useRef(hasUnsavedChanges);
  hasUnsavedChangesRef.current = hasUnsavedChanges;

  const applyFormState = useCallback((state: RecipeDraftFormState) => {
    setTitle(state.title);
    setCategorySelect(state.categorySelect);
    setCustomCategory(state.customCategory);
    setCommitMessage(state.commitMessage);
    setIsPublic(state.isPublic);
    setYieldUnits(state.yieldUnits);
    setYieldUnitWeightGrams(state.yieldUnitWeightGrams);
    setYieldPanSize(state.yieldPanSize);
    setInstructions(state.instructions);
    setRows(state.rows.map((row) => ({ ...row })));
  }, []);

  const cancelPendingAutosave = useCallback(() => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  }, []);

  const persistDraftNow = useCallback(() => {
    if (typeof window === "undefined" || isSavedSuccessfullyRef.current) {
      return;
    }
    const savedAt = Date.now();
    const ok = writeRecipeDraft(window.localStorage, {
      version: 1,
      userId,
      mode,
      recipeId: mode === "edit" ? (recipeId ?? null) : null,
      savedAt,
      state: currentFormStateRef.current,
    });
    if (ok) {
      setLastSavedAt(savedAt);
    }
  }, [mode, recipeId, userId]);

  const flushPendingDraft = useCallback(() => {
    if (
      typeof window === "undefined" ||
      isSavedSuccessfullyRef.current ||
      !hasUnsavedChangesRef.current
    ) {
      return;
    }
    cancelPendingAutosave();
    persistDraftNow();
  }, [cancelPendingAutosave, persistDraftNow]);

  // Restore any saved draft for the current user and recipe on mount
  useEffect(() => {
    const scopeKey = `${userId}:${mode}:${recipeId ?? "new"}`;
    if (hydratedDraftKeyRef.current === scopeKey) {
      return;
    }
    hydratedDraftKeyRef.current = scopeKey;
    isSavedSuccessfullyRef.current = false;

    const existing = readRecipeDraft(
      window.localStorage,
      userId,
      mode,
      recipeId
    );
    if (existing) {
      if (!areDraftStatesEqual(existing.state, initialFormState)) {
        applyFormState(existing.state);
        setLastSavedAt(existing.savedAt);
        setRestoredDraftBanner({ savedAt: existing.savedAt });
      } else {
        clearRecipeDraft(window.localStorage, userId, mode, recipeId);
      }
    }
    setDraftChecked(true);
  }, [applyFormState, initialFormState, mode, recipeId, userId]);

  // Autosave draft whenever the user modifies the formula
  useEffect(() => {
    if (!draftChecked || isSavedSuccessfullyRef.current) return;

    cancelPendingAutosave();

    if (!hasUnsavedChanges) {
      clearRecipeDraft(window.localStorage, userId, mode, recipeId);
      setLastSavedAt(null);
      setRestoredDraftBanner(null);
      return;
    }

    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      persistDraftNow();
    }, 300);

    return cancelPendingAutosave;
  }, [
    cancelPendingAutosave,
    currentFormState,
    draftChecked,
    hasUnsavedChanges,
    mode,
    persistDraftNow,
    recipeId,
    userId,
  ]);

  // Push a history guard entry once the user has unsaved changes so Back button is guarded
  useEffect(() => {
    if (
      !draftChecked ||
      !hasUnsavedChanges ||
      isSavedSuccessfullyRef.current ||
      hasGuardEntryRef.current
    ) {
      return;
    }

    try {
      window.history.pushState(
        { __fornolabDraftGuard: true },
        "",
        window.location.href
      );
      hasGuardEntryRef.current = true;
    } catch {
      // Ignore history errors in restricted environments
    }
  }, [draftChecked, hasUnsavedChanges]);

  // Warn before closing/reloading tab or navigating internally with unsaved changes
  useEffect(() => {
    if (!draftChecked) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!hasUnsavedChangesRef.current || isSavedSuccessfullyRef.current) {
        return;
      }
      flushPendingDraft();
      e.preventDefault();
      e.returnValue = "";
    };

    const handlePageHide = () => {
      flushPendingDraft();
    };

    const handleDocumentClick = (e: MouseEvent) => {
      if (!hasUnsavedChangesRef.current || isSavedSuccessfullyRef.current) {
        return;
      }
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      let nextUrl: URL;
      let currentUrl: URL;
      try {
        nextUrl = new URL(anchor.href, window.location.href);
        currentUrl = new URL(window.location.href);
      } catch {
        return;
      }

      if (
        nextUrl.origin !== currentUrl.origin ||
        (nextUrl.pathname === currentUrl.pathname &&
          nextUrl.search === currentUrl.search)
      ) {
        return;
      }

      const confirmed = window.confirm(LEAVE_CONFIRMATION_MESSAGE);
      if (!confirmed) {
        e.preventDefault();
        e.stopPropagation();
      } else {
        flushPendingDraft();
      }
    };

    const handleDocumentSubmit = (e: SubmitEvent) => {
      if (!hasUnsavedChangesRef.current || isSavedSuccessfullyRef.current) {
        return;
      }
      const submittedForm = e.target as HTMLFormElement | null;
      if (formRef.current && submittedForm && formRef.current.contains(submittedForm)) {
        return;
      }

      const confirmed = window.confirm(LEAVE_CONFIRMATION_MESSAGE);
      if (!confirmed) {
        e.preventDefault();
        e.stopPropagation();
      } else {
        flushPendingDraft();
      }
    };

    const handlePopState = (e: PopStateEvent) => {
      if (bypassPopstateGuardRef.current) {
        bypassPopstateGuardRef.current = false;
        return;
      }

      const stateObj = e.state as Record<string, unknown> | null;
      if (!hasGuardEntryRef.current || stateObj?.__fornolabDraftGuard) {
        return;
      }

      hasGuardEntryRef.current = false;

      if (!hasUnsavedChangesRef.current || isSavedSuccessfullyRef.current) {
        bypassPopstateGuardRef.current = true;
        window.history.back();
        return;
      }

      const confirmed = window.confirm(LEAVE_CONFIRMATION_MESSAGE);
      if (confirmed) {
        flushPendingDraft();
        bypassPopstateGuardRef.current = true;
        window.history.back();
      } else {
        try {
          window.history.pushState(
            { __fornolabDraftGuard: true },
            "",
            window.location.href
          );
          hasGuardEntryRef.current = true;
        } catch {
          // Ignore history errors
        }
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("popstate", handlePopState);
    document.addEventListener("click", handleDocumentClick, true);
    document.addEventListener("submit", handleDocumentSubmit, true);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("popstate", handlePopState);
      document.removeEventListener("click", handleDocumentClick, true);
      document.removeEventListener("submit", handleDocumentSubmit, true);
    };
  }, [draftChecked, flushPendingDraft]);

  const handleContinueDraft = () => {
    setRestoredDraftBanner(null);
  };

  const handleDiscardDraft = () => {
    cancelPendingAutosave();
    clearRecipeDraft(window.localStorage, userId, mode, recipeId);
    applyFormState(initialFormState);
    setConfirmMakePublic(false);
    setError(null);
    setLastSavedAt(null);
    setRestoredDraftBanner(null);
  };

  const currencyMeta = useMemo(() => getCurrencyMeta(currency), [currency]);
  const isPro = userPlan === "PRO";
  const catalogPriceMap = useMemo(
    () => (isPro ? buildCatalogPriceMap(catalogItems) : new Map<string, number>()),
    [catalogItems, isPro]
  );

  const parsedIngredients = useMemo(
    () =>
      rows.map((row, index) => {
        const trimmedPrice = row.pricePerKg.trim();
        const parsedRawPrice =
          trimmedPrice === ""
            ? null
            : parseFloat(trimmedPrice.replace(",", "."));
        const manualPrice =
          parsedRawPrice !== null && Number.isFinite(parsedRawPrice)
            ? parsedRawPrice
            : null;
        const resolved = resolveIngredientPrice(
          {
            name: row.name,
            pricePerKg: manualPrice,
            isPriceOverride: row.isPriceOverride,
          },
          catalogPriceMap,
          userPlan
        );

        return {
          id: row.localId,
          name: row.name,
          weightGrams: parseFloat(row.weightGrams.replace(",", ".")) || 0,
          pricePerKg: resolved.effectivePricePerKg,
          isPriceOverride: resolved.isPriceOverride,
          priceSource: resolved.priceSource,
          catalogPricePerKg: resolved.catalogPricePerKg,
          groupName: row.groupName.trim() || null,
          isBaseFlour: row.isBaseFlour,
          sortOrder: index,
        };
      }),
    [catalogPriceMap, rows, userPlan]
  );

  const baseSummary = useMemo(
    () => computeFormulaSummary(parsedIngredients, 1),
    [parsedIngredients]
  );

  const scaledSummary = useMemo(
    () => computeFormulaSummary(parsedIngredients, previewScaleFactor),
    [parsedIngredients, previewScaleFactor]
  );

  const validYieldUnits = useMemo(() => {
    const trimmed = yieldUnits.trim();
    if (!trimmed) return null;
    const n = Number(trimmed.replace(",", "."));
    return Number.isInteger(n) && n > 0 ? n : null;
  }, [yieldUnits]);

  const baseCostPerUnit = useMemo(
    () => computeCostPerUnit(baseSummary.totalCost, validYieldUnits),
    [baseSummary.totalCost, validYieldUnits]
  );

  const isPreviewScaled = Math.abs(previewScaleFactor - 1) > 0.001;

  const updateRow = (
    localId: string,
    patch: Partial<Omit<EditorIngredientRow, "localId">>
  ) => {
    setRows((prev) =>
      prev.map((row) => (row.localId === localId ? { ...row, ...patch } : row))
    );
  };

  const updateRowPrice = (
    row: EditorIngredientRow,
    catalogPrice: number | null,
    nextValue: string
  ) => {
    if (!isPro || catalogPrice === null) {
      updateRow(row.localId, { pricePerKg: nextValue });
      return;
    }

    const trimmed = nextValue.trim();
    const parsed = trimmed === "" ? null : parseFloat(trimmed.replace(",", "."));
    const matchesCatalog =
      parsed !== null &&
      Number.isFinite(parsed) &&
      Math.abs(parsed - catalogPrice) < 0.0001;

    updateRow(row.localId, {
      pricePerKg: nextValue,
      isPriceOverride: !matchesCatalog,
    });
  };

  const [showNewGroupPrompt, setShowNewGroupPrompt] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");

  const availableGroupOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: string[] = [];
    for (const suggestion of SUGGESTED_INGREDIENT_GROUPS) {
      seen.add(suggestion.toLowerCase());
      options.push(suggestion);
    }
    for (const row of rows) {
      const clean = row.groupName.trim().replace(/\s+/g, " ");
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        options.push(clean);
      }
    }
    return options;
  }, [rows]);

  const addRow = () => {
    setRows((prev) => {
      const lastGroup = prev[prev.length - 1]?.groupName ?? "";
      return [...prev, makeRow("", "", false, undefined, "", false, lastGroup)];
    });
  };

  const addGroupRow = (groupLabel: string) => {
    const clean = groupLabel.trim().replace(/\s+/g, " ");
    if (!clean) return;
    setRows((prev) => [
      ...prev,
      makeRow("", "", false, undefined, "", false, clean),
    ]);
    setNewGroupName("");
    setShowNewGroupPrompt(false);
  };

  const removeRow = (localId: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.localId !== localId) : prev));
  };

  const moveRow = (index: number, direction: -1 | 1) => {
    setRows((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleMultiplierChange = (val: number) => {
    if (!Number.isFinite(val) || val <= 0) return;
    setPreviewScaleFactor(val);
    setPreviewTargetWeight("");
  };

  const handleTargetWeightChange = (raw: string) => {
    setPreviewTargetWeight(raw);
    const parsed = parseFloat(raw.replace(",", "."));
    if (
      Number.isFinite(parsed) &&
      parsed > 0 &&
      baseSummary.totalWeightGrams > 0
    ) {
      setPreviewScaleFactor(
        scaleFactorFromTargetWeight(baseSummary.totalWeightGrams, parsed)
      );
    } else if (raw.trim() === "") {
      setPreviewScaleFactor(1);
    }
  };

  const resetPreviewScale = () => {
    setPreviewScaleFactor(1);
    setPreviewTargetWeight("");
  };

  const resolvedCategory =
    categorySelect === "__custom__" ? customCategory.trim() : categorySelect;

  const needsPublishConfirmation =
    isPublic && (mode === "create" || !initialIsPublic);

  const submitFormula = () => {
    setError(null);

    const parsedYieldUnits =
      yieldUnits.trim() === ""
        ? null
        : Number(yieldUnits.trim().replace(",", "."));
    const parsedYieldUnitWeight =
      yieldUnitWeightGrams.trim() === ""
        ? null
        : Number(yieldUnitWeightGrams.trim().replace(",", "."));
    const cleanPanSize = yieldPanSize.trim() || null;

    const payload = {
      title,
      category: resolvedCategory,
      commitMessage,
      instructions,
      yieldUnits: parsedYieldUnits,
      yieldUnitWeightGrams: parsedYieldUnitWeight,
      yieldPanSize: cleanPanSize,
      isPublic,
      ...(mode === "create" && forkSource ? { forkedFromId: forkSource.id } : {}),
      ingredients: parsedIngredients.map((ing, index) => {
        const row = rows[index];
        const trimmedPrice = row.pricePerKg.trim();
        const rawPrice =
          trimmedPrice === ""
            ? null
            : Number(trimmedPrice.replace(",", "."));
        return {
          name: ing.name,
          weightGrams: ing.weightGrams,
          pricePerKg:
            isPro && !ing.isPriceOverride && ing.catalogPricePerKg !== null
              ? ing.catalogPricePerKg
              : rawPrice,
          isPriceOverride: isPro ? ing.isPriceOverride : false,
          groupName: ing.groupName,
          isBaseFlour: ing.isBaseFlour,
        };
      }),
    };

    startTransition(async () => {
      const result =
        mode === "create"
          ? await createRecipeAction(payload)
          : await commitNewVersionAction(recipeId!, payload);

      if (!result.ok || !result.data) {
        setError(result.error ?? "Erro ao salvar fórmula.");
        return;
      }

      isSavedSuccessfullyRef.current = true;
      cancelPendingAutosave();
      clearRecipeDraft(window.localStorage, userId, mode, recipeId);
      setLastSavedAt(null);
      setRestoredDraftBanner(null);

      router.push(`/recipes/${result.data.recipeId}`);
      router.refresh();
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (needsPublishConfirmation && !confirmMakePublic) {
      setConfirmMakePublic(true);
      return;
    }

    submitFormula();
  };

  const nextVersionNumber = mode === "create" ? 1 : currentVersionNumber + 1;

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-6">
      {restoredDraftBanner && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-sm text-amber-950 shadow-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">
                Rascunho restaurado (salvo às{" "}
                {formatDraftTime(restoredDraftBanner.savedAt)})
              </p>
              <p className="mt-0.5 text-xs text-amber-900/85">
                Suas alterações não salvas foram recuperadas do navegador. Deseja
                continuar de onde parou ou descartar o rascunho?
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleContinueDraft}
              className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-zinc-800"
            >
              Continuar rascunho
            </button>
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-50"
            >
              Descartar
            </button>
          </div>
        </div>
      )}

      {/* Header Card */}
      <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={
              mode === "edit" && recipeId
                ? `/recipes/${recipeId}`
                : forkSource
                  ? `/recipes/${forkSource.id}`
                  : "/"
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {mode === "edit"
              ? "Voltar para a receita"
              : forkSource
                ? "Voltar para a fórmula original"
                : "Voltar para Receitas"}
          </Link>

          <div className="flex flex-wrap items-center gap-3">
            {lastSavedAt !== null && (
              <span
                data-testid="draft-saved-indicator"
                className="inline-flex items-center gap-1.5 text-xs text-zinc-500"
              >
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Rascunho salvo às {formatDraftTime(lastSavedAt)}
              </span>
            )}

            <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 font-mono text-xs font-semibold text-amber-900">
              <GitCommitHorizontal className="h-3.5 w-3.5 text-amber-700" />
              {mode === "create"
                ? forkSource
                  ? "Novo fork: v1"
                  : "Nova ficha: v1"
                : `Nova revisão: v${nextVersionNumber}`}
            </span>
          </div>
        </div>

        <h1 className="mt-3 text-2xl font-bold tracking-tight text-zinc-900">
          {mode === "create"
            ? forkSource
              ? "Duplicar Fórmula para Meu Caderno"
              : "Nova Fórmula de Bancada"
            : `Editar Fórmula — Revisão v${nextVersionNumber}`}
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          {mode === "create"
            ? forkSource
              ? "Revise ou personalize o título, ingredientes, preparo e nota da revisão antes de salvar esta cópia privada no seu caderno."
              : "Defina a farinha base (100%) e os pesos em gramas para calcular automaticamente todas as porcentagens."
            : "Cada salvamento registra uma nova revisão da receita, preservando todas as versões anteriores no caderno."}
        </p>

        {forkSource && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/75 px-3 py-2 text-xs text-amber-950">
            <GitFork className="h-3.5 w-3.5 shrink-0 text-amber-700" />
            <span>Fork de</span>
            <Link
              href={`/recipes/${forkSource.id}`}
              className="font-semibold underline decoration-amber-400 underline-offset-2 hover:text-amber-800"
            >
              {forkSource.title}
            </Link>
            {forkSource.authorUsername && (
              <span>
                por{" "}
                <strong className="font-mono">
                  @{forkSource.authorUsername}
                </strong>
              </span>
            )}
            <span className="text-amber-800/80">
              · será criado na versão 1 com visibilidade privada por padrão
            </span>
          </div>
        )}

        {/* Metadata Inputs */}
        <div className="mt-5 grid gap-4 sm:grid-cols-12">
          <div className="sm:col-span-7">
            <label className="block text-xs font-semibold text-zinc-700">
              Título da Receita *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Pão Campagne 75% Hidratação"
              className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="sm:col-span-5">
            <label className="block text-xs font-semibold text-zinc-700">
              Categoria *
            </label>
            <select
              value={categorySelect}
              onChange={(e) => setCategorySelect(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-2 text-sm text-zinc-900 focus:border-amber-600 focus:bg-white focus:outline-none"
            >
              {RECIPE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
              <option value="__custom__">+ Outra categoria...</option>
            </select>
            {categorySelect === "__custom__" && (
              <input
                type="text"
                required
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Digite o nome da categoria"
                className="mt-2 w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-amber-600 focus:outline-none"
              />
            )}
          </div>

          <div className="sm:col-span-12">
            <label className="block text-xs font-semibold text-zinc-700">
              Nota da Revisão (O que mudou nesta receita?) *
            </label>
            <input
              type="text"
              required
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              placeholder={
                mode === "create"
                  ? "Ex: Fórmula base inicial"
                  : "Ex: Aumentei a água para 78% e reduzi o fermento em 20%"
              }
              className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-2 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none sm:text-sm"
            />
          </div>

          {/* Optional Yield Fields */}
          <div className="sm:col-span-12">
            <div className="rounded-xl border border-stone-200 bg-stone-50/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-amber-700" />
                  <span className="text-xs font-semibold text-zinc-800">
                    Rendimento da Fórmula
                  </span>
                  <span className="rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-500">
                    Opcional
                  </span>
                </div>
                {(() => {
                  const parsedUnits = parseInt(yieldUnits.trim(), 10);
                  if (
                    Number.isFinite(parsedUnits) &&
                    parsedUnits > 0 &&
                    baseSummary.totalWeightGrams > 0 &&
                    yieldUnitWeightGrams.trim() === ""
                  ) {
                    return (
                      <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                        Peso médio estimado:{" "}
                        <strong className="text-zinc-700">
                          {formatGrams(baseSummary.totalWeightGrams / parsedUnits)}
                        </strong>
                        /un
                      </span>
                    );
                  }
                  return null;
                })()}
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                Informe quantas unidades/porções a receita rende para habilitar a
                escala por unidades na bancada.
              </p>

              <div className="mt-3 grid gap-3 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <label
                    htmlFor="yield-units"
                    className="block text-xs font-medium text-zinc-700"
                  >
                    Unidades / Porções
                  </label>
                  <input
                    id="yield-units"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    step="1"
                    value={yieldUnits}
                    onChange={(e) => setYieldUnits(e.target.value)}
                    placeholder="Ex: 12"
                    className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-mono text-sm text-zinc-900 tabular-nums placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor="yield-unit-weight"
                    className="block text-xs font-medium text-zinc-700"
                  >
                    Peso por unidade (g)
                  </label>
                  <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                    <input
                      id="yield-unit-weight"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      value={yieldUnitWeightGrams}
                      onChange={(e) => setYieldUnitWeightGrams(e.target.value)}
                      placeholder="Ex: 80"
                      className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-3 font-mono text-sm text-zinc-900 tabular-nums placeholder:text-zinc-400 focus:outline-none"
                    />
                    <span className="shrink-0 pr-3 font-mono text-xs text-zinc-400 select-none">
                      g
                    </span>
                  </div>
                </div>

                <div className="sm:col-span-6">
                  <label
                    htmlFor="yield-pan-size"
                    className="block text-xs font-medium text-zinc-700"
                  >
                    Tamanho de forma
                  </label>
                  <input
                    id="yield-pan-size"
                    type="text"
                    maxLength={120}
                    value={yieldPanSize}
                    onChange={(e) => setYieldPanSize(e.target.value)}
                    placeholder='Ex: forma de bolo inglês 22 cm'
                    className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Visibility Selector */}
          <div className="sm:col-span-12">
            <fieldset className="space-y-2">
              <legend className="block text-xs font-semibold text-zinc-700">
                Visibilidade da Fórmula
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                    !isPublic
                      ? "border-zinc-900 bg-stone-50 ring-1 ring-zinc-900/10"
                      : "border-stone-200 bg-white hover:border-stone-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="recipe-visibility"
                    value="private"
                    checked={!isPublic}
                    onChange={() => {
                      setIsPublic(false);
                      setConfirmMakePublic(false);
                    }}
                    className="mt-0.5 text-zinc-900 focus:ring-zinc-900"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5 text-zinc-700" />
                      <span className="text-sm font-semibold text-zinc-900">
                        Privada
                      </span>
                      {mode === "create" && (
                        <span className="rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-600">
                          Padrão
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                      Visível apenas para você no seu caderno. Não aparece em
                      Explorar, buscas, página inicial nem no seu perfil
                      público.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                    isPublic
                      ? "border-emerald-600 bg-emerald-50/40 ring-1 ring-emerald-600/15"
                      : "border-stone-200 bg-white hover:border-stone-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="recipe-visibility"
                    value="public"
                    checked={isPublic}
                    onChange={() => {
                      setIsPublic(true);
                      setConfirmMakePublic(false);
                    }}
                    className="mt-0.5 text-emerald-700 focus:ring-emerald-600"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Globe className="h-3.5 w-3.5 text-emerald-700" />
                      <span className="text-sm font-semibold text-zinc-900">
                        Pública
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                      Qualquer visitante ou usuário pode visualizar ingredientes,
                      preparo e revisões em Explorar, buscas, página inicial e
                      no seu perfil público.
                    </p>
                  </div>
                </label>
              </div>
            </fieldset>
          </div>
        </div>
      </div>

      {/* Dynamic Ingredients Table + Live Baker's Percentage & Scaler */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-stone-200 bg-stone-50/80 px-4 py-3 sm:px-5 sm:py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <Wheat className="h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">
                Ingredientes &amp; Porcentagem do Padeiro
              </h2>
              <p className="text-xs text-zinc-500">
                Marque os itens que compõem a{" "}
                <strong className="text-zinc-700">Farinha Base (100%)</strong>.
                Preço/kg opcional em{" "}
                <strong className="font-mono text-zinc-700">
                  {currencyMeta.code} ({currencyMeta.symbol})
                </strong>{" "}
                ·{" "}
                <Link
                  href="/conta"
                  className="text-amber-800 underline decoration-amber-400 underline-offset-2 hover:text-amber-900"
                >
                  alterar moeda
                </Link>
                {isPro && (
                  <>
                    {" · "}
                    <Link
                      href="/insumos"
                      className="text-amber-800 underline decoration-amber-400 underline-offset-2 hover:text-amber-900"
                    >
                      catálogo de insumos ({catalogItems.length})
                    </Link>
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Non-destructive Scaler */}
          <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-stone-200 bg-white px-3 py-2">
            <Scale className="h-4 w-4 shrink-0 text-amber-700" />
            <label className="flex items-center gap-1.5 text-xs text-zinc-600">
              <span>Multiplicador:</span>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={Number(previewScaleFactor.toFixed(2))}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val > 0) {
                    handleMultiplierChange(val);
                  }
                }}
                className="w-16 rounded border border-stone-200 px-2 py-1 font-mono text-xs font-semibold text-zinc-900 tabular-nums focus:border-amber-600 focus:outline-none"
              />
            </label>
            <span className="hidden text-stone-300 sm:inline">|</span>
            <label className="flex items-center gap-1.5 text-xs text-zinc-600">
              <span>Peso Total Desejado (g):</span>
              <input
                type="number"
                step="10"
                min="1"
                placeholder={String(Math.round(baseSummary.totalWeightGrams))}
                value={previewTargetWeight}
                onChange={(e) => handleTargetWeightChange(e.target.value)}
                className="w-24 rounded border border-stone-200 px-2 py-1 font-mono text-xs font-semibold text-zinc-900 tabular-nums placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
              />
            </label>
            {isPreviewScaled && (
              <button
                type="button"
                onClick={resetPreviewScale}
                className="inline-flex min-h-[36px] items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
              >
                <RotateCcw className="h-3 w-3" />
                1x
              </button>
            )}
          </div>
        </div>

        {isPreviewScaled && (
          <div className="border-b border-amber-200 bg-amber-50/75 px-4 py-2 text-xs text-amber-900 sm:px-5">
            Visualizando escala proporcional temporária de{" "}
            <strong className="font-mono">{previewScaleFactor.toFixed(2)}x</strong>{" "}
            ({formatGrams(scaledSummary.scaledTotalWeightGrams)}
            {scaledSummary.hasPricing && (
              <>
                {" · "}
                <strong className="font-mono">
                  {formatCurrency(scaledSummary.scaledTotalCost, currency)}
                </strong>
              </>
            )}
            ).{" "}
            <strong>Os pesos salvos da versão não serão alterados.</strong>
          </div>
        )}

        {!baseSummary.hasBaseFlour && (
          <div className="border-b border-rose-200 bg-rose-50/80 px-4 py-2.5 text-xs font-medium text-rose-800 sm:px-5">
            Marque pelo menos um ingrediente com peso &gt; 0 g como{" "}
            <strong>Farinha Base (100%)</strong> para calcular a Porcentagem do Padeiro.
          </div>
        )}

        {isPro && catalogItems.length > 0 && (
          <datalist id="fornolab-catalog-ingredients">
            {catalogItems.map((item) => (
              <option key={item.name} value={item.name} />
            ))}
          </datalist>
        )}

        <datalist id="fornolab-ingredient-groups">
          {availableGroupOptions.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>

        {/* Mobile Stacked Ingredient List (< md) */}
        <div className="md:hidden">
          <div className="divide-y divide-stone-200">
            {rows.map((row, index) => {
              const computed = scaledSummary.ingredients[index];
              const matchedCatalogPrice = isPro
                ? (catalogPriceMap.get(normalizeIngredientName(row.name)) ?? null)
                : null;
              const usingCatalog =
                isPro && !row.isPriceOverride && matchedCatalogPrice !== null;
              const displayedPrice = usingCatalog
                ? String(matchedCatalogPrice)
                : row.pricePerKg;
              return (
                <div
                  key={row.localId}
                  className={`space-y-2.5 p-3.5 ${
                    row.isBaseFlour ? "bg-amber-50/35" : "bg-white"
                  }`}
                >
                  {/* Line 1: Ingredient Name + Optional Section/Group */}
                  <div className="space-y-2">
                    <input
                      type="text"
                      list={
                        isPro && catalogItems.length > 0
                          ? "fornolab-catalog-ingredients"
                          : undefined
                      }
                      aria-label={`Nome do ingrediente ${index + 1}`}
                      value={row.name}
                      onChange={(e) =>
                        updateRow(row.localId, { name: e.target.value })
                      }
                      placeholder="Ex: Farinha T65, Água, Levain..."
                      className="w-full min-w-0 rounded-lg border border-stone-200 bg-white px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
                    />
                    <input
                      type="text"
                      list="fornolab-ingredient-groups"
                      maxLength={60}
                      aria-label={`Seção ou grupo do ingrediente ${index + 1}`}
                      value={row.groupName}
                      onChange={(e) =>
                        updateRow(row.localId, { groupName: e.target.value })
                      }
                      placeholder="Seção/grupo (opcional, ex: Massa, Recheio)"
                      className="w-full min-w-0 rounded-lg border border-stone-200 bg-stone-50/70 px-3 py-1.5 text-xs text-zinc-700 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
                    />
                  </div>

                  {/* Line 2: Weight + % Padeiro + Base */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex min-w-[120px] flex-1 items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        aria-label={`Peso em gramas do ingrediente ${index + 1}`}
                        value={row.weightGrams}
                        onChange={(e) =>
                          updateRow(row.localId, {
                            weightGrams: e.target.value,
                          })
                        }
                        placeholder="0"
                        className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-2.5 text-right font-mono text-base font-semibold text-zinc-900 tabular-nums focus:outline-none"
                      />
                      <span className="shrink-0 pr-2.5 font-mono text-xs text-zinc-400 select-none">
                        g
                      </span>
                    </div>

                    <div
                      className="min-w-[54px] shrink-0 text-right font-mono text-sm font-semibold text-zinc-800 tabular-nums"
                      aria-label="Porcentagem do padeiro"
                    >
                      {formatPct(computed?.bakersPct ?? null)}
                    </div>

                    <label
                      className={`inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                        row.isBaseFlour
                          ? "border-amber-300 bg-amber-50 text-amber-900"
                          : "border-stone-200 bg-white text-zinc-700 hover:bg-stone-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={row.isBaseFlour}
                        onChange={(e) =>
                          updateRow(row.localId, {
                            isBaseFlour: e.target.checked,
                          })
                        }
                        className="h-4 w-4 rounded border-stone-300 text-amber-700 focus:ring-amber-600"
                      />
                      <span className="font-mono text-xs">
                        {row.isBaseFlour ? "100% Base" : "Base"}
                      </span>
                    </label>
                  </div>

                  {/* Line 2.5: Optional Price per kg + Cost */}
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-[140px] flex-1 items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min="0"
                          aria-label={`Preço por kg do ingrediente ${index + 1}`}
                          value={displayedPrice}
                          onChange={(e) =>
                            updateRowPrice(row, matchedCatalogPrice, e.target.value)
                          }
                          placeholder="Preço/kg (opcional)"
                          className="min-w-0 flex-1 bg-transparent py-1.5 pr-1 pl-2.5 text-right font-mono text-sm text-zinc-900 tabular-nums placeholder:text-left placeholder:font-sans placeholder:text-xs placeholder:text-zinc-400 focus:outline-none"
                        />
                        <span className="shrink-0 pr-2.5 font-mono text-[11px] text-zinc-400 select-none">
                          {currencyMeta.symbol}/kg
                        </span>
                      </div>

                      {computed?.cost !== null && (
                        <div className="shrink-0 text-right font-mono text-xs font-semibold text-zinc-700 tabular-nums">
                          {formatCurrency(
                            isPreviewScaled ? computed.scaledCost : computed.cost,
                            currency
                          )}
                        </div>
                      )}
                    </div>
                    {usingCatalog && (
                      <div className="text-[11px] text-emerald-700">
                        Preço sincronizado do catálogo
                      </div>
                    )}
                    {isPro && row.isPriceOverride && (
                      <div className="flex items-center justify-between text-[11px] text-amber-800">
                        <span>Sobrescrito nesta receita</span>
                        {matchedCatalogPrice !== null && (
                          <button
                            type="button"
                            onClick={() =>
                              updateRow(row.localId, {
                                pricePerKg: "",
                                isPriceOverride: false,
                              })
                            }
                            className="font-medium underline hover:text-amber-950"
                          >
                            Usar catálogo
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {isPreviewScaled && (
                    <div className="flex items-center justify-between rounded-md bg-amber-50/80 px-2.5 py-1 text-xs text-amber-900">
                      <span>Na escala ({previewScaleFactor.toFixed(2)}x):</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatGrams(computed?.scaledWeightGrams ?? 0)}
                        {computed?.scaledCost !== null && (
                          <> · {formatCurrency(computed.scaledCost, currency)}</>
                        )}
                      </span>
                    </div>
                  )}

                  {/* Line 3: Reorder & Remove Actions (>= 44px touch targets) */}
                  <div className="flex items-center justify-between pt-0.5">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveRow(index, -1)}
                        disabled={index === 0}
                        aria-label={`Mover ingrediente ${index + 1} para cima`}
                        title="Mover para cima"
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-stone-200 bg-white text-zinc-600 hover:bg-stone-100 hover:text-zinc-900 disabled:opacity-30"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveRow(index, 1)}
                        disabled={index === rows.length - 1}
                        aria-label={`Mover ingrediente ${index + 1} para baixo`}
                        title="Mover para baixo"
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-stone-200 bg-white text-zinc-600 hover:bg-stone-100 hover:text-zinc-900 disabled:opacity-30"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeRow(row.localId)}
                      disabled={rows.length <= 1}
                      aria-label={`Remover ingrediente ${index + 1}`}
                      title="Remover ingrediente"
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-stone-200 bg-white text-zinc-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Mobile Footer: Add Button + Summary */}
          <div className="space-y-3 border-t border-stone-200 bg-stone-50/90 p-3.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={addRow}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-zinc-800 shadow-sm hover:bg-stone-50"
              >
                <Plus className="h-4 w-4" />
                Adicionar item
              </button>
              <button
                type="button"
                onClick={() => setShowNewGroupPrompt((prev) => !prev)}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50/70 px-3 py-2 text-xs font-medium text-amber-950 shadow-sm hover:bg-amber-100/70"
              >
                <Layers className="h-3.5 w-3.5 text-amber-700" />
                Nova seção
              </button>
            </div>

            {showNewGroupPrompt && (
              <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_INGREDIENT_GROUPS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => addGroupRow(preset)}
                      className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-950 hover:bg-amber-100"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={60}
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addGroupRow(newGroupName);
                      }
                    }}
                    placeholder="Ou digite o nome da seção..."
                    className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={newGroupName.trim().length === 0}
                    onClick={() => addGroupRow(newGroupName)}
                    className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-40"
                  >
                    Criar
                  </button>
                </div>
              </div>
            )}

            {baseSummary.hasGroups && (
              <div className="space-y-1.5 rounded-lg border border-stone-200 bg-white p-3">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                  Subtotais por seção (% sobre a base total)
                </div>
                {scaledSummary.groups.map((group) => (
                  <div
                    key={group.key}
                    className="flex items-center justify-between gap-2 border-t border-stone-100 pt-1.5 text-xs"
                  >
                    <span className="font-medium text-zinc-800">
                      {group.name ?? "Sem grupo"}{" "}
                      <span className="text-[11px] font-normal text-zinc-400">
                        ({group.ingredients.length})
                      </span>
                    </span>
                    <span className="font-mono text-zinc-700 tabular-nums">
                      {formatGrams(
                        isPreviewScaled
                          ? group.scaledSubtotalWeightGrams
                          : group.subtotalWeightGrams
                      )}{" "}
                      · {formatPct(group.subtotalBakersPct)}
                      {group.hasPricing && (
                        <>
                          {" · "}
                          {formatCurrency(
                            isPreviewScaled
                              ? group.scaledSubtotalCost
                              : group.subtotalCost,
                            currency
                          )}
                        </>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 rounded-lg border border-stone-200 bg-white p-3">
              <div>
                <div className="text-[11px] text-zinc-500">Peso Total</div>
                <div className="font-mono text-sm font-bold text-zinc-900 tabular-nums">
                  {formatGrams(baseSummary.totalWeightGrams)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-zinc-500">Farinha Base</div>
                <div className="font-mono text-sm font-semibold text-zinc-800 tabular-nums">
                  {formatGrams(baseSummary.totalBaseFlourGrams)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-500">Status da Base</div>
                <div className="font-mono font-semibold text-amber-800">
                  {baseSummary.hasBaseFlour ? "Base = 100%" : "Sem base"}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-zinc-500">% Total</div>
                <div className="font-mono font-semibold text-zinc-700 tabular-nums">
                  {baseSummary.hasBaseFlour && baseSummary.totalBaseFlourGrams > 0
                    ? formatPct(
                        (baseSummary.totalWeightGrams /
                          baseSummary.totalBaseFlourGrams) *
                          100
                      )
                    : "—"}
                </div>
              </div>
              {baseSummary.hasPricing && (
                <>
                  <div className="border-t border-stone-100 pt-2">
                    <div className="text-[11px] text-zinc-500">
                      Custo Total{!baseSummary.hasCompletePricing ? " (parcial)" : ""}
                    </div>
                    <div className="font-mono text-sm font-bold text-zinc-900 tabular-nums">
                      {formatCurrency(baseSummary.totalCost, currency)}
                    </div>
                  </div>
                  <div className="border-t border-stone-100 pt-2 text-right">
                    <div className="text-[11px] text-zinc-500">
                      Custo / unidade
                    </div>
                    <div className="font-mono text-sm font-semibold text-zinc-800 tabular-nums">
                      {formatCurrency(baseCostPerUnit, currency)}
                    </div>
                  </div>
                </>
              )}
              {isPreviewScaled && (
                <div className="col-span-2 flex items-center justify-between border-t border-stone-100 pt-2 text-amber-900">
                  <span>Total na escala ({previewScaleFactor.toFixed(2)}x)</span>
                  <span className="font-mono font-bold tabular-nums">
                    {formatGrams(scaledSummary.scaledTotalWeightGrams)}
                    {scaledSummary.hasPricing && (
                      <> · {formatCurrency(scaledSummary.scaledTotalCost, currency)}</>
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Desktop Table (>= md) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50/50 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
                <th className="w-16 px-3 py-2.5 text-center">Ordem</th>
                <th className="w-36 px-3 py-2.5">Seção / Grupo</th>
                <th className="min-w-[200px] px-3 py-2.5">Ingrediente</th>
                <th className="w-36 px-3 py-2.5 text-right">Peso Salvo (g)</th>
                {isPreviewScaled && (
                  <th className="w-36 px-3 py-2.5 text-right text-amber-800">
                    Na Escala ({previewScaleFactor.toFixed(2)}x)
                  </th>
                )}
                <th className="w-36 px-3 py-2.5 text-center">
                  Farinha Base (100%)
                </th>
                <th className="w-28 px-3 py-2.5 text-right">% Padeiro</th>
                <th className="w-36 px-3 py-2.5 text-right">
                  Preço/kg ({currencyMeta.symbol})
                </th>
                <th className="w-28 px-3 py-2.5 text-right">Custo</th>
                <th className="w-14 px-3 py-2.5 text-center">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {rows.map((row, index) => {
                const computed = scaledSummary.ingredients[index];
                const matchedCatalogPrice = isPro
                  ? (catalogPriceMap.get(normalizeIngredientName(row.name)) ?? null)
                  : null;
                const usingCatalog =
                  isPro && !row.isPriceOverride && matchedCatalogPrice !== null;
                const displayedPrice = usingCatalog
                  ? String(matchedCatalogPrice)
                  : row.pricePerKg;
                return (
                  <tr
                    key={row.localId}
                    className={row.isBaseFlour ? "bg-amber-50/30" : "bg-white"}
                  >
                    <td className="px-3 py-2 text-center">
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveRow(index, -1)}
                          disabled={index === 0}
                          title="Mover para cima"
                          className="rounded p-1 text-zinc-400 hover:bg-stone-100 hover:text-zinc-700 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveRow(index, 1)}
                          disabled={index === rows.length - 1}
                          title="Mover para baixo"
                          className="rounded p-1 text-zinc-400 hover:bg-stone-100 hover:text-zinc-700 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>

                    <td className="px-3 py-2">
                      <input
                        type="text"
                        list="fornolab-ingredient-groups"
                        maxLength={60}
                        aria-label={`Seção ou grupo do ingrediente ${index + 1}`}
                        value={row.groupName}
                        onChange={(e) =>
                          updateRow(row.localId, { groupName: e.target.value })
                        }
                        placeholder="Sem grupo"
                        className="w-full rounded-lg border border-stone-200 bg-stone-50/60 px-2.5 py-1.5 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
                      />
                    </td>

                    <td className="px-3 py-2">
                      <input
                        type="text"
                        list={
                          isPro && catalogItems.length > 0
                            ? "fornolab-catalog-ingredients"
                            : undefined
                        }
                        value={row.name}
                        onChange={(e) =>
                          updateRow(row.localId, { name: e.target.value })
                        }
                        placeholder="Ex: Farinha T65, Água, Levain..."
                        className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
                      />
                    </td>

                    <td className="px-3 py-2">
                      <div className="flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={row.weightGrams}
                          onChange={(e) =>
                            updateRow(row.localId, {
                              weightGrams: e.target.value,
                            })
                          }
                          placeholder="0"
                          className="min-w-0 flex-1 bg-transparent py-1.5 pr-1 pl-2.5 text-right font-mono text-sm font-medium text-zinc-900 tabular-nums focus:outline-none"
                        />
                        <span className="shrink-0 pr-2.5 font-mono text-xs text-zinc-400 select-none">
                          g
                        </span>
                      </div>
                    </td>

                    {isPreviewScaled && (
                      <td className="px-3 py-2 text-right font-mono text-sm font-semibold text-amber-900 tabular-nums">
                        {formatGrams(computed?.scaledWeightGrams ?? 0)}
                      </td>
                    )}

                    <td className="px-3 py-2 text-center">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-stone-50">
                        <input
                          type="checkbox"
                          checked={row.isBaseFlour}
                          onChange={(e) =>
                            updateRow(row.localId, {
                              isBaseFlour: e.target.checked,
                            })
                          }
                          className="rounded border-stone-300 text-amber-700 focus:ring-amber-600"
                        />
                        <span className="font-mono text-[11px]">
                          {row.isBaseFlour ? "100% Base" : "Base"}
                        </span>
                      </label>
                    </td>

                    <td className="px-3 py-2 text-right font-mono text-sm font-semibold text-zinc-800 tabular-nums">
                      {formatPct(computed?.bakersPct ?? null)}
                    </td>

                    <td className="px-3 py-2">
                      <div className="flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          aria-label={`Preço por kg do ingrediente ${index + 1}`}
                          value={displayedPrice}
                          onChange={(e) =>
                            updateRowPrice(row, matchedCatalogPrice, e.target.value)
                          }
                          placeholder="—"
                          className="min-w-0 flex-1 bg-transparent py-1.5 pr-1 pl-2 text-right font-mono text-xs font-medium text-zinc-900 tabular-nums placeholder:text-zinc-300 focus:outline-none"
                        />
                        <span className="shrink-0 pr-2 font-mono text-[10px] text-zinc-400 select-none">
                          /kg
                        </span>
                      </div>
                      {usingCatalog && (
                        <div className="mt-0.5 text-right font-mono text-[10px] text-emerald-700">
                          catálogo
                        </div>
                      )}
                      {isPro && row.isPriceOverride && (
                        <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[10px]">
                          <span className="font-mono text-amber-800">
                            sobrescrito
                          </span>
                          {matchedCatalogPrice !== null && (
                            <button
                              type="button"
                              onClick={() =>
                                updateRow(row.localId, {
                                  pricePerKg: "",
                                  isPriceOverride: false,
                                })
                              }
                              className="text-zinc-500 underline hover:text-zinc-800"
                            >
                              catálogo
                            </button>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-2 text-right font-mono text-xs tabular-nums">
                      {computed?.cost !== null ? (
                        <div>
                          <span
                            className={`font-semibold ${
                              isPreviewScaled ? "text-amber-900" : "text-zinc-800"
                            }`}
                          >
                            {formatCurrency(
                              isPreviewScaled
                                ? computed.scaledCost
                                : computed.cost,
                              currency
                            )}
                          </span>
                          {isPreviewScaled && (
                            <div className="text-[10px] text-zinc-400">
                              orig: {formatCurrency(computed.cost, currency)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-zinc-300">—</span>
                      )}
                    </td>

                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeRow(row.localId)}
                        disabled={rows.length <= 1}
                        title="Remover ingrediente"
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t border-stone-200 bg-stone-50/90 text-xs">
              {baseSummary.hasGroups &&
                scaledSummary.groups.map((group) => (
                  <tr
                    key={`subtotal-${group.key}`}
                    className="border-b border-stone-200/70 bg-stone-50/50 text-zinc-700"
                  >
                    <td colSpan={3} className="px-4 py-2 font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        <Layers className="h-3 w-3 text-amber-700" />
                        <span>Subtotal · {group.name ?? "Sem grupo"}</span>
                        <span className="font-mono text-[11px] font-normal text-zinc-400">
                          ({group.ingredients.length}{" "}
                          {group.ingredients.length === 1 ? "item" : "itens"})
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-zinc-800 tabular-nums">
                      {formatGrams(group.subtotalWeightGrams)}
                    </td>
                    {isPreviewScaled && (
                      <td className="px-3 py-2 text-right font-mono font-semibold text-amber-900 tabular-nums">
                        {formatGrams(group.scaledSubtotalWeightGrams)}
                      </td>
                    )}
                    <td className="px-3 py-2 text-center text-[11px] text-zinc-400">
                      —
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-medium text-zinc-700 tabular-nums">
                      {formatPct(group.subtotalBakersPct)}
                    </td>
                    <td
                      colSpan={2}
                      className="px-3 py-2 text-right font-mono font-medium text-zinc-800 tabular-nums"
                    >
                      {group.hasPricing
                        ? formatCurrency(
                            isPreviewScaled
                              ? group.scaledSubtotalCost
                              : group.subtotalCost,
                            currency
                          )
                        : "—"}
                    </td>
                    <td />
                  </tr>
                ))}
              <tr>
                <td colSpan={3} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={addRow}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 shadow-sm hover:bg-stone-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Adicionar ingrediente
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewGroupPrompt((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50/70 px-3 py-1.5 text-xs font-medium text-amber-950 shadow-sm hover:bg-amber-100/70"
                    >
                      <Layers className="h-3.5 w-3.5 text-amber-700" />
                      Nova seção
                    </button>
                  </div>
                  {showNewGroupPrompt && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 p-2.5">
                      {SUGGESTED_INGREDIENT_GROUPS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => addGroupRow(preset)}
                          className="rounded-md border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium text-amber-950 hover:bg-amber-100"
                        >
                          + {preset}
                        </button>
                      ))}
                      <input
                        type="text"
                        maxLength={60}
                        value={newGroupName}
                        onChange={(e) => setNewGroupName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addGroupRow(newGroupName);
                          }
                        }}
                        placeholder="Nome personalizado..."
                        className="w-40 rounded-md border border-stone-200 bg-white px-2 py-1 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={newGroupName.trim().length === 0}
                        onClick={() => addGroupRow(newGroupName)}
                        className="rounded-md bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-zinc-800 disabled:opacity-40"
                      >
                        Adicionar
                      </button>
                    </div>
                  )}
                </td>
                <td className="px-3 py-3 text-right font-mono font-bold text-zinc-900 tabular-nums">
                  <div>Total: {formatGrams(baseSummary.totalWeightGrams)}</div>
                  <div className="text-[11px] font-normal text-zinc-500">
                    Farinha Base: {formatGrams(baseSummary.totalBaseFlourGrams)}
                  </div>
                </td>
                {isPreviewScaled && (
                  <td className="px-3 py-3 text-right font-mono font-bold text-amber-900 tabular-nums">
                    {formatGrams(scaledSummary.scaledTotalWeightGrams)}
                  </td>
                )}
                <td className="px-3 py-3 text-center font-mono font-semibold text-amber-800">
                  {baseSummary.hasBaseFlour ? "Base = 100%" : "Sem base"}
                </td>
                <td className="px-3 py-3 text-right font-mono text-zinc-600 tabular-nums">
                  {baseSummary.hasBaseFlour && baseSummary.totalBaseFlourGrams > 0
                    ? formatPct(
                        (baseSummary.totalWeightGrams /
                          baseSummary.totalBaseFlourGrams) *
                          100
                      )
                    : "—"}
                </td>
                <td colSpan={2} className="px-3 py-3 text-right font-mono tabular-nums">
                  {baseSummary.hasPricing ? (
                    <div>
                      <div
                        className={`font-bold ${
                          isPreviewScaled ? "text-amber-900" : "text-zinc-900"
                        }`}
                      >
                        {formatCurrency(
                          isPreviewScaled
                            ? scaledSummary.scaledTotalCost
                            : baseSummary.totalCost,
                          currency
                        )}
                      </div>
                      {baseCostPerUnit !== null && (
                        <div className="text-[11px] font-normal text-zinc-500">
                          {formatCurrency(baseCostPerUnit, currency)}/un
                        </div>
                      )}
                      {!baseSummary.hasCompletePricing && (
                        <div className="text-[10px] font-normal text-amber-700">
                          parcial ({baseSummary.pricedIngredientsCount}/
                          {baseSummary.ingredients.length})
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-zinc-400">—</span>
                  )}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Markdown Instructions Editor */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-5 py-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">
              Modo de Preparo &amp; Notas de Fermentação
            </h2>
            <p className="text-xs text-zinc-500">
              Use títulos (#), listas numeradas ou **negrito** para destacar temperaturas, tempos e dobras.
            </p>
          </div>

          <div className="flex items-center rounded-lg border border-stone-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setMarkdownTab("write")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium ${
                markdownTab === "write"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:bg-stone-100"
              }`}
            >
              <PenLine className="h-3.5 w-3.5" />
              Escrever
            </button>
            <button
              type="button"
              onClick={() => setMarkdownTab("preview")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium ${
                markdownTab === "preview"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:bg-stone-100"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Pré-visualizar
            </button>
          </div>
        </div>

        <div className="p-5">
          {markdownTab === "write" ? (
            <textarea
              rows={10}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Descreva autólise, temperatura da água, séries de dobras, fermentação fria e cocção..."
              className="w-full rounded-lg border border-stone-200 bg-stone-50/40 p-3.5 font-mono text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
            />
          ) : (
            <div className="min-h-[240px] rounded-lg border border-stone-200 bg-stone-50/30 p-4">
              <MarkdownPreview content={instructions} />
            </div>
          )}
        </div>
      </section>

      {/* Error & Submit Bar */}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      {confirmMakePublic && needsPublishConfirmation && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-4 text-sm text-amber-950">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Globe className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-semibold">
                  Confirmar publicação pública desta fórmula?
                </p>
                <p className="mt-0.5 text-xs text-amber-900/90">
                  Ao salvar como <strong>Pública</strong>, esta receita ficará
                  visível para qualquer pessoa em Explorar, buscas, página
                  inicial e no seu perfil público.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  setIsPublic(false);
                  setConfirmMakePublic(false);
                }}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-50"
              >
                Manter privada
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={submitFormula}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
              >
                <Globe className="h-3.5 w-3.5" />
                {isPending ? "Publicando..." : "Confirmar e tornar pública"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          href={
            mode === "edit" && recipeId
              ? `/recipes/${recipeId}`
              : forkSource
                ? `/recipes/${forkSource.id}`
                : "/"
          }
          className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50"
        >
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {isPending
            ? "Salvando revisão..."
            : mode === "create"
              ? forkSource
                ? "Salvar Fork no Meu Caderno (v1)"
                : "Criar Fórmula (v1)"
              : `Salvar Nova Versão (v${nextVersionNumber})`}
        </button>
      </div>
    </form>
  );
}
