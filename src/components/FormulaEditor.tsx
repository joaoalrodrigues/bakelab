"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import { normalizeCategoryKey } from "@/lib/categories";
import {
  formatEditableNumber,
  parseLocaleNumber,
} from "@/lib/locale-format";
import {
  ArrowLeft,
  Check,
  Eye,
  GitCommitHorizontal,
  GitFork,
  PenLine,
  RotateCcw,
} from "lucide-react";
import {
  canUseCostFeatures,
  DEFAULT_CURRENCY,
  DEFAULT_PERCENTAGE_BASE_MODE,
  DEFAULT_USER_PLAN,
  FREE_MAX_PRIVATE_RECIPES,
  getCurrencyMeta,
  isProPlan,
  normalizeIngredientType,
  normalizePercentageBaseMode,
  normalizePrefermentType,
  RECIPE_CATEGORIES,
  type CurrencyCode,
  type IngredientType,
  type PercentageBaseMode,
  type PrefermentType,
  type UserPlan,
} from "@/lib/constants";
import {
  appendRowToSectionId,
  buildInitialEditorSections,
  moveRowToSectionId,
  moveRowWithinSectionId,
  reconcileRowsWithSections,
  type EditorSectionMeta,
} from "@/lib/editor-groups";
import {
  computeCostPerUnit,
  computeFormulaSummary,
  getIngredientGroupKey,
  normalizeGroupName,
  normalizeIngredientName,
  normalizePrefermentGroups,
  scaleFactorFromTargetWeight,
} from "@/lib/formula";
import {
  buildCatalogDefaultsMap,
  buildCatalogPriceMap,
  resolveIngredientPrice,
} from "@/lib/ingredient-catalog";
import {
  inferFreeDefaultIngredient,
  inferProDefaultIngredient,
} from "@/lib/ingredient-defaults";
import {
  areDraftStatesEqual,
  clearRecipeDraft,
  formatDraftTime,
  readRecipeDraft,
  writeRecipeDraft,
  type DraftShowHydrationMode,
  type RecipeDraftFormState,
  type RecipeDraftIngredient,
} from "@/lib/recipe-draft";
import {
  commitNewVersionAction,
  createRecipeAction,
  upsertCatalogIngredientAction,
} from "@/app/actions";
import { YieldSection } from "@/components/editor/YieldSection";
import { IngredientsSection } from "@/components/editor/IngredientsSection";
import { PublishFooter } from "@/components/editor/PublishFooter";

const MarkdownPreview = dynamic(
  () =>
    import("@/components/MarkdownPreview").then((mod) => mod.MarkdownPreview),
  {
    ssr: false,
    loading: () => (
      <div className="h-24 animate-pulse rounded-lg bg-stone-100" />
    ),
  }
);

type EditorIngredientRow = RecipeDraftIngredient;

interface ForkSourceInfo {
  id: string;
  title: string;
  authorUsername: string | null;
}

interface CatalogEditorItem {
  name: string;
  pricePerKg: number | null;
  ingredientType?: string | null;
  hydrationContributionPct?: number | null;
}

interface FormulaEditorProps {
  mode: "create" | "edit";
  userId: string;
  currency?: CurrencyCode;
  userPlan?: UserPlan;
  privateRecipesCount?: number | null;
  catalogItems?: CatalogEditorItem[];
  recipeId?: string;
  currentVersionNumber?: number;
  initialTitle?: string;
  initialCategory?: string;
  initialContentLocale?: AppLocale;
  initialIsPublic?: boolean;
  initialCommitMessage?: string;
  initialInstructions?: string;
  initialPercentageBaseMode?: PercentageBaseMode | string | null;
  initialShowHydration?: boolean | null;
  initialPrefermentGroups?: string[] | null;
  initialYieldUnits?: number | null;
  initialYieldUnitWeightGrams?: number | null;
  initialYieldPanSize?: string | null;
  initialIngredients?: Array<{
    name: string;
    weightGrams: number;
    pricePerKg?: number | null;
    isPriceOverride?: boolean;
    groupName?: string | null;
    ingredientType?: IngredientType | string | null;
    isBaseFlour: boolean;
    isPreferment?: boolean;
    prefermentType?: PrefermentType | string | null;
    prefermentHydrationPct?: number | null;
    prefermentFlourGrams?: number | null;
    prefermentWaterGrams?: number | null;
    hydrationContributionPct?: number | null;
    isSalt?: boolean | null;
  }>;
  forkedFromVersion?: number | null;
  forkSource?: ForkSourceInfo | null;
}

const AUTO_PREFERMENT_GROUP_NAMES = new Set([
  "pré-fermento",
  "pre-fermento",
  "poolish",
  "biga",
  "esponja",
  "levain",
]);

function makeRow(
  name = "",
  weightGrams = "",
  isBaseFlour = false,
  explicitLocalId?: string,
  pricePerKg = "",
  isPriceOverride = false,
  groupName = "",
  extras?: Partial<
    Pick<
      EditorIngredientRow,
      | "ingredientType"
      | "isPreferment"
      | "prefermentType"
      | "prefermentMode"
      | "prefermentHydrationPct"
      | "prefermentFlourGrams"
      | "prefermentWaterGrams"
      | "hydrationContributionPct"
      | "isSaltMode"
    >
  >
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
    sectionId: null,
    ingredientType: extras?.ingredientType ?? null,
    isBaseFlour,
    isPreferment: Boolean(extras?.isPreferment),
    prefermentType: extras?.prefermentType ?? "levain",
    prefermentMode: extras?.prefermentMode ?? "hydration",
    prefermentHydrationPct: extras?.prefermentHydrationPct ?? "100",
    prefermentFlourGrams: extras?.prefermentFlourGrams ?? "",
    prefermentWaterGrams: extras?.prefermentWaterGrams ?? "",
    hydrationContributionPct: extras?.hydrationContributionPct ?? "",
    isSaltMode: extras?.isSaltMode ?? "auto",
  };
}

function parseOptionalNumber(raw?: string, locale?: string | null): number | null {
  return parseLocaleNumber(raw, locale);
}

function showHydrationToMode(value?: boolean | null): DraftShowHydrationMode {
  if (value === true) return "show";
  if (value === false) return "hide";
  return "auto";
}

function modeToShowHydration(mode: DraftShowHydrationMode): boolean | null {
  if (mode === "show") return true;
  if (mode === "hide") return false;
  return null;
}

export function FormulaEditor({
  mode,
  userId,
  currency = DEFAULT_CURRENCY,
  userPlan = DEFAULT_USER_PLAN,
  privateRecipesCount = null,
  catalogItems = [],
  recipeId,
  currentVersionNumber = 0,
  initialTitle = "",
  initialCategory = RECIPE_CATEGORIES[0],
  initialContentLocale,
  initialIsPublic = false,
  initialCommitMessage,
  initialInstructions,
  initialPercentageBaseMode = DEFAULT_PERCENTAGE_BASE_MODE,
  initialShowHydration = null,
  initialPrefermentGroups = [],
  initialYieldUnits = null,
  initialYieldUnitWeightGrams = null,
  initialYieldPanSize = null,
  initialIngredients,
  forkedFromVersion = null,
  forkSource = null,
}: FormulaEditorProps) {
  const router = useRouter();
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const tEditor = useTranslations("editor");
  const tCat = useTranslations("categories");
  const tRecipe = useTranslations("recipe");
  const defaultTemplate = tEditor("defaultTemplate");
  const leaveConfirmMessage = tEditor("leaveConfirm");
  const resolvedInitialInstructions = initialInstructions ?? defaultTemplate;
  const [contentLocale, setContentLocale] = useState<AppLocale>(
    initialContentLocale ?? locale
  );
  const [isPending, startTransition] = useTransition();

  const initialFormState: RecipeDraftFormState = useMemo(() => {
    const normalizedCat = normalizeCategoryKey(initialCategory);
    const rawRows =
      initialIngredients && initialIngredients.length > 0
        ? initialIngredients.map((ing, index) => {
            const hasComposition =
              (ing.prefermentFlourGrams !== null &&
                ing.prefermentFlourGrams !== undefined) ||
              (ing.prefermentWaterGrams !== null &&
                ing.prefermentWaterGrams !== undefined);
            return makeRow(
              ing.name,
              formatEditableNumber(ing.weightGrams, intlLocale, 2),
              ing.isBaseFlour,
              `init-${index}`,
              ing.pricePerKg !== null && ing.pricePerKg !== undefined
                ? formatEditableNumber(ing.pricePerKg, intlLocale, 2)
                : "",
              Boolean(ing.isPriceOverride),
              ing.groupName ?? "",
              {
                ingredientType:
                  normalizeIngredientType(ing.ingredientType) ??
                  (ing.isPreferment ? "preferment" : null),
                isPreferment: Boolean(ing.isPreferment),
                prefermentType:
                  normalizePrefermentType(ing.prefermentType) ?? "levain",
                prefermentMode: hasComposition ? "composition" : "hydration",
                prefermentHydrationPct:
                  ing.prefermentHydrationPct !== null &&
                  ing.prefermentHydrationPct !== undefined
                    ? String(ing.prefermentHydrationPct)
                    : "100",
                prefermentFlourGrams:
                  ing.prefermentFlourGrams !== null &&
                  ing.prefermentFlourGrams !== undefined
                    ? String(ing.prefermentFlourGrams)
                    : "",
                prefermentWaterGrams:
                  ing.prefermentWaterGrams !== null &&
                  ing.prefermentWaterGrams !== undefined
                    ? String(ing.prefermentWaterGrams)
                    : "",
                hydrationContributionPct:
                  ing.hydrationContributionPct !== null &&
                  ing.hydrationContributionPct !== undefined
                    ? String(ing.hydrationContributionPct)
                    : "",
                isSaltMode:
                  ing.isSalt === true
                    ? "yes"
                    : ing.isSalt === false
                      ? "no"
                      : "auto",
              }
            );
          })
        : [
            makeRow(
              tEditor("defaultFlourName"),
              "500",
              true,
              "init-0",
              "",
              false,
              "",
              {
                ingredientType: "flour",
              }
            ),
            makeRow(
              tEditor("defaultWaterName"),
              "350",
              false,
              "init-1",
              "",
              false,
              "",
              {
                ingredientType: "liquid",
                hydrationContributionPct: "100",
              }
            ),
            makeRow(
              tEditor("defaultSaltName"),
              "10",
              false,
              "init-2",
              "",
              false,
              "",
              {
                ingredientType: "salt",
                isSaltMode: "yes",
              }
            ),
          ];

    const hydrated = buildInitialEditorSections(
      rawRows,
      normalizePrefermentGroups(initialPrefermentGroups)
    );

    return {
      title: initialTitle,
      categorySelect: normalizedCat ?? "__custom__",
      customCategory: normalizedCat ? "" : initialCategory,
      commitMessage:
        mode === "create"
          ? tEditor("initialCommitMessage")
          : forkedFromVersion
            ? tEditor("forkedCommitMessage", { version: forkedFromVersion })
            : "",
      isPublic: initialIsPublic,
      percentageBaseMode: normalizePercentageBaseMode(initialPercentageBaseMode),
      showHydrationMode: showHydrationToMode(initialShowHydration),
      prefermentGroups: normalizePrefermentGroups(initialPrefermentGroups),
      sections: hydrated.sections,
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
      instructions: resolvedInitialInstructions,
      rows: hydrated.rows,
    };
  }, [
    forkedFromVersion,
    initialCategory,
    initialIngredients,
    initialIsPublic,
    initialPercentageBaseMode,
    initialPrefermentGroups,
    initialShowHydration,
    initialTitle,
    initialYieldPanSize,
    initialYieldUnitWeightGrams,
    initialYieldUnits,
    intlLocale,
    mode,
    resolvedInitialInstructions,
    tEditor,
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

  const [percentageBaseMode, setPercentageBaseMode] =
    useState<PercentageBaseMode>(
      initialFormState.percentageBaseMode ?? DEFAULT_PERCENTAGE_BASE_MODE
    );
  const [showHydrationMode, setShowHydrationMode] =
    useState<DraftShowHydrationMode>(
      initialFormState.showHydrationMode ?? "auto"
    );
  const [sections, setSections] = useState<EditorSectionMeta[]>(
    () => (initialFormState.sections ?? []).map((s) => ({ ...s }))
  );
  const prefermentGroups = useMemo(
    () =>
      normalizePrefermentGroups(
        sections
          .filter((s) => s.isPreferment)
          .map((s) => normalizeGroupName(s.name) ?? s.lastValidName)
      ),
    [sections]
  );
  const [showMassPct, setShowMassPct] = useState<boolean>(
    () =>
      (initialFormState.percentageBaseMode ?? DEFAULT_PERCENTAGE_BASE_MODE) ===
      "custom_base"
  );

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

  // Progressive disclosure toggles (accordion: at most 1 tool panel open)
  const isPro = canUseCostFeatures(userPlan);
  const [catalogState, setCatalogState] = useState<CatalogEditorItem[]>(
    () => catalogItems
  );
  const [isYieldOpen, setIsYieldOpen] = useState<boolean>(
    () =>
      initialFormState.yieldUnits.trim() !== "" ||
      initialFormState.yieldUnitWeightGrams.trim() !== "" ||
      initialFormState.yieldPanSize.trim() !== ""
  );
  const [activeToolPanel, setActiveToolPanel] = useState<
    "sections" | "scale" | "pricing" | null
  >(() =>
    isPro &&
    Boolean(
      initialIngredients?.some(
        (ing) => ing.pricePerKg !== null && ing.pricePerKg !== undefined
      )
    )
      ? "pricing"
      : null
  );
  const [preferKg, setPreferKg] = useState<boolean>(false);
  // Track rows whose type/hydration were manually edited so name typing won't overwrite them
  const [manualTechRowIds, setManualTechRowIds] = useState<
    Record<string, boolean>
  >(() => {
    const initial: Record<string, boolean> = {};
    if (initialIngredients && initialIngredients.length > 0) {
      initialIngredients.forEach((_, idx) => {
        initial[`init-${idx}`] = true;
      });
    } else {
      initial["init-0"] = true;
      initial["init-1"] = true;
      initial["init-2"] = true;
    }
    return initial;
  });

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
      percentageBaseMode,
      showHydrationMode,
      prefermentGroups,
      sections,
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
      percentageBaseMode,
      showHydrationMode,
      prefermentGroups,
      sections,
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

  const applyFormState = useCallback(
    (state: RecipeDraftFormState) => {
      setTitle(state.title);
      setCategorySelect(state.categorySelect);
      setCustomCategory(state.customCategory);
      setCommitMessage(state.commitMessage);
      setIsPublic(state.isPublic);
      const nextBaseMode = normalizePercentageBaseMode(state.percentageBaseMode);
      setPercentageBaseMode(nextBaseMode);
      setShowHydrationMode(state.showHydrationMode ?? "auto");
      if (state.sections && state.sections.length > 0) {
        const nextSections = state.sections.map((s) => ({ ...s }));
        setSections(nextSections);
        setRows(reconcileRowsWithSections(state.rows, nextSections));
      } else {
        const hydrated = buildInitialEditorSections(
          state.rows.map((row) => ({ ...row })),
          normalizePrefermentGroups(state.prefermentGroups)
        );
        setSections(hydrated.sections);
        setRows(hydrated.rows);
      }
      if (nextBaseMode === "custom_base") {
        setShowMassPct(true);
      }
      setYieldUnits(state.yieldUnits);
      setYieldUnitWeightGrams(state.yieldUnitWeightGrams);
      setYieldPanSize(state.yieldPanSize);
      setInstructions(state.instructions);
      if (
        state.yieldUnits.trim() !== "" ||
        state.yieldUnitWeightGrams.trim() !== "" ||
        state.yieldPanSize.trim() !== ""
      ) {
        setIsYieldOpen(true);
      }
      if (
        isPro &&
        state.rows.some((r) => r.pricePerKg.trim() !== "" || r.isPriceOverride)
      ) {
        setActiveToolPanel("pricing");
      }
    },
    [isPro]
  );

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

      const confirmed = window.confirm(leaveConfirmMessage);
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

      const confirmed = window.confirm(leaveConfirmMessage);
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

      const confirmed = window.confirm(leaveConfirmMessage);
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
  }, [draftChecked, flushPendingDraft, leaveConfirmMessage]);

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
  const catalogPriceMap = useMemo(
    () => (isPro ? buildCatalogPriceMap(catalogState) : new Map<string, number>()),
    [catalogState, isPro]
  );
  const catalogDefaultsMap = useMemo(
    () => (isPro ? buildCatalogDefaultsMap(catalogState) : new Map()),
    [catalogState, isPro]
  );

  const parsedIngredients = useMemo(
    () =>
      rows.map((row, index) => {
        const trimmedPrice = row.pricePerKg.trim();
        const parsedRawPrice =
          trimmedPrice === ""
            ? null
            : parseLocaleNumber(trimmedPrice, intlLocale);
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

        const isPreferment = Boolean(row.isPreferment);
        const prefermentMode = row.prefermentMode ?? "hydration";
        const prefermentFlourGrams =
          isPreferment && prefermentMode === "composition"
            ? parseOptionalNumber(row.prefermentFlourGrams)
            : null;
        const prefermentWaterGrams =
          isPreferment && prefermentMode === "composition"
            ? parseOptionalNumber(row.prefermentWaterGrams)
            : null;
        const prefermentHydrationPct =
          isPreferment && prefermentMode === "hydration"
            ? (parseOptionalNumber(row.prefermentHydrationPct) ?? 100)
            : null;
        const hydrationContributionPct = isPreferment
          ? null
          : parseOptionalNumber(row.hydrationContributionPct);
        const isSalt =
          isPreferment || !row.isSaltMode || row.isSaltMode === "auto"
            ? null
            : row.isSaltMode === "yes";

        return {
          id: row.localId,
          name: row.name,
          weightGrams: parseLocaleNumber(row.weightGrams, intlLocale) ?? 0,
          pricePerKg: resolved.effectivePricePerKg,
          isPriceOverride: resolved.isPriceOverride,
          priceSource: resolved.priceSource,
          catalogPricePerKg: resolved.catalogPricePerKg,
          groupName: row.groupName.trim() || null,
          ingredientType: row.ingredientType ?? null,
          isBaseFlour: isPreferment ? false : row.isBaseFlour,
          isPreferment,
          prefermentType: isPreferment
            ? (row.prefermentType ?? "levain")
            : null,
          prefermentHydrationPct,
          prefermentFlourGrams,
          prefermentWaterGrams,
          hydrationContributionPct,
          isSalt,
          sortOrder: index,
        };
      }),
    [catalogPriceMap, rows, userPlan]
  );

  const formulaOptions = useMemo(
    () => ({
      percentageBaseMode,
      showHydration: modeToShowHydration(showHydrationMode),
      prefermentGroups,
    }),
    [percentageBaseMode, prefermentGroups, showHydrationMode]
  );

  const baseSummary = useMemo(
    () => computeFormulaSummary(parsedIngredients, 1, formulaOptions),
    [formulaOptions, parsedIngredients]
  );

  const scaledSummary = useMemo(
    () =>
      computeFormulaSummary(
        parsedIngredients,
        previewScaleFactor,
        formulaOptions
      ),
    [formulaOptions, parsedIngredients, previewScaleFactor]
  );

  const validYieldUnits = useMemo(() => {
    const trimmed = yieldUnits.trim();
    if (!trimmed) return null;
    const n = parseLocaleNumber(trimmed, intlLocale) ?? NaN;
    return Number.isInteger(n) && n > 0 ? n : null;
  }, [yieldUnits]);

  const baseCostPerUnit = useMemo(
    () => computeCostPerUnit(baseSummary.totalCost, validYieldUnits),
    [baseSummary.totalCost, validYieldUnits]
  );

  const isPreviewScaled = Math.abs(previewScaleFactor - 1) > 0.001;

  const getDefaultForName = useCallback(
    (name: string) => {
      if (isPro) {
        const catDefault = catalogDefaultsMap.get(normalizeIngredientName(name));
        return inferProDefaultIngredient(name, catDefault ?? null);
      }
      return inferFreeDefaultIngredient(name);
    },
    [catalogDefaultsMap, isPro]
  );

  const updateRow = (
    localId: string,
    patch: Partial<Omit<EditorIngredientRow, "localId">>,
    options?: { markManual?: boolean }
  ) => {
    const isManualTechEdit =
      options?.markManual ??
      (patch.ingredientType !== undefined ||
        patch.hydrationContributionPct !== undefined ||
        patch.isPreferment !== undefined ||
        patch.isSaltMode !== undefined);

    if (isManualTechEdit) {
      setManualTechRowIds((prev) => ({ ...prev, [localId]: true }));
    }

    setRows((prev) =>
      prev.map((row) => {
        if (row.localId !== localId) return row;
        let next: EditorIngredientRow = { ...row, ...patch };

        if (patch.ingredientType !== undefined) {
          if (patch.ingredientType === "preferment") {
            next.isPreferment = true;
            next.isBaseFlour = false;
            next.prefermentType = next.prefermentType ?? "levain";
            next.prefermentMode = next.prefermentMode ?? "hydration";
            next.prefermentHydrationPct = next.prefermentHydrationPct || "100";
          } else {
            next.isPreferment = false;
            if (patch.ingredientType === "salt") {
              next.isSaltMode = "yes";
              next.hydrationContributionPct = "0";
              next.isBaseFlour = false;
            } else {
              next.isSaltMode = "no";
              if (patch.ingredientType === "flour") {
                next.hydrationContributionPct = "0";
              } else if (patch.ingredientType === "liquid") {
                if (!next.hydrationContributionPct || next.hydrationContributionPct === "0") {
                  next.hydrationContributionPct = "100";
                }
                next.isBaseFlour = false;
              } else if (patch.ingredientType === "yeast") {
                next.hydrationContributionPct = "0";
                next.isBaseFlour = false;
              }
            }
          }
        }

        if (patch.isPreferment === true) {
          next.isBaseFlour = false;
          next.ingredientType = "preferment";
        } else if (patch.isPreferment === false && next.ingredientType === "preferment") {
          next.ingredientType = "other";
        }

        if (patch.isBaseFlour === true) {
          next.isPreferment = false;
          if (!next.ingredientType || next.ingredientType === "other") {
            next.ingredientType = "flour";
          }
        }

        if (
          patch.name !== undefined &&
          !isManualTechEdit &&
          !manualTechRowIds[localId]
        ) {
          const inferred = getDefaultForName(patch.name);
          if (inferred.ingredientType === "preferment") {
            next = {
              ...next,
              ingredientType: "preferment",
              isPreferment: true,
              isBaseFlour: false,
              prefermentType: inferred.prefermentType ?? "levain",
              prefermentMode: next.prefermentMode ?? "hydration",
              prefermentHydrationPct: String(inferred.hydrationContributionPct),
              hydrationContributionPct: "",
              isSaltMode: "auto",
            };
          } else {
            next = {
              ...next,
              ingredientType: inferred.ingredientType,
              isPreferment: false,
              hydrationContributionPct: inferred.isUnknown
                ? ""
                : String(inferred.hydrationContributionPct),
              isSaltMode: inferred.ingredientType === "salt" ? "yes" : "auto",
              isBaseFlour:
                percentageBaseMode === "total_flour" &&
                inferred.ingredientType === "flour"
                  ? true
                  : next.isBaseFlour,
            };
          }
        }

        return next;
      })
    );
  };

  const restoreRowDefault = (localId: string) => {
    const target = rows.find((r) => r.localId === localId);
    if (!target) return;
    const inferred = getDefaultForName(target.name);
    setManualTechRowIds((prev) => {
      const next = { ...prev };
      delete next[localId];
      return next;
    });
    updateRow(
      localId,
      inferred.ingredientType === "preferment"
        ? {
            ingredientType: "preferment",
            isPreferment: true,
            isBaseFlour: false,
            prefermentType: inferred.prefermentType ?? "levain",
            prefermentMode: "hydration",
            prefermentHydrationPct: String(inferred.hydrationContributionPct),
            hydrationContributionPct: "",
            isSaltMode: "auto",
          }
        : {
            ingredientType: inferred.ingredientType,
            isPreferment: false,
            hydrationContributionPct: inferred.isUnknown
              ? ""
              : String(inferred.hydrationContributionPct),
            isSaltMode: inferred.ingredientType === "salt" ? "yes" : "auto",
          },
      { markManual: false }
    );
  };

  const saveRowToCatalog = async (row: EditorIngredientRow) => {
    if (!isPro || !row.name.trim()) return { ok: false, error: "Informe o nome." };
    const parsedPrice = row.pricePerKg.trim()
      ? parseLocaleNumber(row.pricePerKg, intlLocale)
      : null;
    const parsedHydration = row.hydrationContributionPct?.trim()
      ? parseLocaleNumber(row.hydrationContributionPct, intlLocale)
      : null;
    const res = await upsertCatalogIngredientAction({
      name: row.name.trim(),
      pricePerKg:
        parsedPrice !== null && Number.isFinite(parsedPrice) ? parsedPrice : undefined,
      ingredientType: row.ingredientType ?? "other",
      hydrationContributionPct:
        parsedHydration !== null && Number.isFinite(parsedHydration)
          ? parsedHydration
          : 0,
    });
    if (res.ok && res.data) {
      const saved = res.data;
      setCatalogState((prev) => {
        const norm = normalizeIngredientName(saved.name);
        const filtered = prev.filter(
          (item) => normalizeIngredientName(item.name) !== norm
        );
        return [
          ...filtered,
          {
            name: saved.name,
            pricePerKg: saved.pricePerKg,
            ingredientType: saved.ingredientType,
            hydrationContributionPct: saved.hydrationContributionPct,
          },
        ];
      });
    }
    return res;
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
    const parsed = trimmed === "" ? null : parseLocaleNumber(trimmed, intlLocale);
    const matchesCatalog =
      parsed !== null &&
      Number.isFinite(parsed) &&
      Math.abs(parsed - catalogPrice) < 0.0001;

    updateRow(row.localId, {
      pricePerKg: nextValue,
      isPriceOverride: !matchesCatalog,
    });
  };

  const addRow = (targetSectionId?: string | null) => {
    setRows((prev) => {
      let resolvedSectionId: string | null = null;
      let resolvedGroupName = "";

      if (targetSectionId !== undefined) {
        resolvedSectionId = targetSectionId;
        const sec = sections.find((s) => s.id === targetSectionId);
        resolvedGroupName = sec ? sec.name : "";
      } else {
        const lastRow = prev[prev.length - 1];
        if (lastRow?.sectionId) {
          const sec = sections.find((s) => s.id === lastRow.sectionId);
          if (sec) {
            resolvedSectionId = sec.id;
            resolvedGroupName = sec.name;
          }
        }
      }

      const newRow = makeRow(
        "",
        "",
        false,
        undefined,
        "",
        false,
        resolvedGroupName
      );
      newRow.sectionId = resolvedSectionId;

      if (targetSectionId !== undefined) {
        return appendRowToSectionId(prev, resolvedSectionId, newRow);
      }
      return [...prev, newRow];
    });
  };

  const addGroupRow = (groupLabel: string) => {
    const clean = groupLabel.trim().replace(/\s+/g, " ");
    if (!clean) return;
    const cleanKey = getIngredientGroupKey(clean);
    const existing = sections.find(
      (s) => getIngredientGroupKey(s.name || s.lastValidName) === cleanKey
    );

    if (existing) {
      addRow(existing.id);
      return;
    }

    const newSectionId = `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const isPref = AUTO_PREFERMENT_GROUP_NAMES.has(cleanKey);

    setSections((prev) => [
      ...prev,
      {
        id: newSectionId,
        name: clean,
        lastValidName: clean,
        isPreferment: isPref,
      },
    ]);

    setRows((prev) => {
      const newRow = makeRow("", "", false, undefined, "", false, clean);
      newRow.sectionId = newSectionId;
      return [...prev, newRow];
    });
  };

  const handleTogglePrefermentSection = (sectionId: string) => {
    setSections((prev) =>
      prev.map((sec) =>
        sec.id === sectionId ? { ...sec, isPreferment: !sec.isPreferment } : sec
      )
    );
  };

  const handleMoveRowInGroup = (flatIndex: number, direction: -1 | 1) => {
    setRows((prev) => moveRowWithinSectionId(prev, flatIndex, direction));
  };

  const handleRenameSection = (sectionId: string, nextName: string) => {
    const cleanValid = nextName.trim().replace(/\s+/g, " ");
    setSections((prev) =>
      prev.map((sec) => {
        if (sec.id !== sectionId) return sec;
        return {
          ...sec,
          name: nextName,
          lastValidName: cleanValid.length > 0 ? cleanValid : sec.lastValidName,
        };
      })
    );
    setRows((prev) =>
      prev.map((row) =>
        row.sectionId === sectionId ? { ...row, groupName: nextName } : row
      )
    );
  };

  const handleCommitSectionName = (sectionId: string) => {
    const target = sections.find((s) => s.id === sectionId);
    if (!target) return;

    let finalName = target.name.trim().replace(/\s+/g, " ");
    if (!finalName) {
      finalName = target.lastValidName.trim() || tEditor("defaultNewSectionName");
    }

    // Prevent accidental duplicate section names (keep unique per sectionId)
    const desiredKey = getIngredientGroupKey(finalName);
    const hasDuplicate = sections.some(
      (s) =>
        s.id !== sectionId &&
        getIngredientGroupKey(s.name || s.lastValidName) === desiredKey
    );
    if (hasDuplicate) {
      let suffix = 2;
      while (
        sections.some(
          (s) =>
            s.id !== sectionId &&
            getIngredientGroupKey(`${finalName} (${suffix})`) ===
              getIngredientGroupKey(s.name || s.lastValidName)
        )
      ) {
        suffix += 1;
      }
      finalName = `${finalName} (${suffix})`;
    }

    setSections((prev) =>
      prev.map((sec) =>
        sec.id === sectionId
          ? { ...sec, name: finalName, lastValidName: finalName }
          : sec
      )
    );
    setRows((prev) =>
      prev.map((row) =>
        row.sectionId === sectionId ? { ...row, groupName: finalName } : row
      )
    );
  };

  const handleRemoveSection = (sectionId: string) => {
    setSections((prev) => prev.filter((s) => s.id !== sectionId));
    setRows((prev) =>
      prev.map((row) =>
        row.sectionId === sectionId
          ? { ...row, sectionId: null, groupName: "" }
          : row
      )
    );
  };

  const handleMoveSection = (sectionId: string, direction: -1 | 1) => {
    const idx = sections.findIndex((s) => s.id === sectionId);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= sections.length) return;

    const reorderedSections = [...sections];
    const [moved] = reorderedSections.splice(idx, 1);
    reorderedSections.splice(targetIdx, 0, moved);
    setSections(reorderedSections);

    setRows((prev) => {
      const bySection = new Map<string, EditorIngredientRow[]>();
      for (const sec of reorderedSections) {
        bySection.set(sec.id, []);
      }
      const ungrouped: EditorIngredientRow[] = [];
      for (const row of prev) {
        if (row.sectionId && bySection.has(row.sectionId)) {
          bySection.get(row.sectionId)!.push(row);
        } else {
          ungrouped.push(row);
        }
      }
      return [
        ...reorderedSections.flatMap((sec) => bySection.get(sec.id) ?? []),
        ...ungrouped,
      ];
    });
  };

  const handleMoveRowToSection = (
    localId: string,
    targetSectionId: string | null
  ) => {
    setRows((prev) =>
      moveRowToSectionId(prev, sections, localId, targetSectionId)
    );
  };

  const handleReorderRow = (
    draggedLocalId: string,
    targetLocalId: string | null,
    targetSectionId: string | null
  ) => {
    if (draggedLocalId === targetLocalId) return;
    const targetSection = targetSectionId
      ? (sections.find((s) => s.id === targetSectionId) ?? null)
      : null;

    setRows((prev) => {
      const dragged = prev.find((r) => r.localId === draggedLocalId);
      if (!dragged) return prev;
      const nextGroupName = targetSection
        ? targetSection.name.trim() || targetSection.lastValidName
        : "";
      const updatedDragged: EditorIngredientRow = {
        ...dragged,
        sectionId: targetSection ? targetSection.id : null,
        groupName: nextGroupName,
      };
      const remaining = prev.filter((r) => r.localId !== draggedLocalId);
      if (targetLocalId) {
        const targetIdx = remaining.findIndex((r) => r.localId === targetLocalId);
        if (targetIdx !== -1) {
          const copy = [...remaining];
          copy.splice(targetIdx, 0, updatedDragged);
          return copy;
        }
      }
      return appendRowToSectionId(
        remaining,
        targetSection ? targetSection.id : null,
        updatedDragged
      );
    });
  };

  const handleChangePercentageBaseMode = (nextMode: PercentageBaseMode) => {
    setPercentageBaseMode(nextMode);
    if (nextMode === "custom_base") {
      setShowMassPct(true);
    }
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
    const parsed = parseLocaleNumber(raw, intlLocale);
    if (
      parsed !== null &&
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
        : parseLocaleNumber(yieldUnits, intlLocale);
    const parsedYieldUnitWeight =
      yieldUnitWeightGrams.trim() === ""
        ? null
        : parseLocaleNumber(yieldUnitWeightGrams, intlLocale);
    const cleanPanSize = yieldPanSize.trim() || null;

    const payload = {
      title,
      category: resolvedCategory,
      contentLocale,
      commitMessage,
      instructions,
      percentageBaseMode,
      showHydration: modeToShowHydration(showHydrationMode),
      prefermentGroups,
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
            : parseLocaleNumber(trimmedPrice, intlLocale);
        return {
          name: ing.name,
          weightGrams: ing.weightGrams,
          pricePerKg: isPro
            ? !ing.isPriceOverride && ing.catalogPricePerKg !== null
              ? ing.catalogPricePerKg
              : rawPrice
            : null,
          isPriceOverride: isPro ? ing.isPriceOverride : false,
          groupName: ing.groupName,
          ingredientType: ing.ingredientType,
          isBaseFlour: ing.isBaseFlour,
          isPreferment: ing.isPreferment,
          prefermentType: ing.prefermentType,
          prefermentHydrationPct: ing.prefermentHydrationPct,
          prefermentFlourGrams: ing.prefermentFlourGrams,
          prefermentWaterGrams: ing.prefermentWaterGrams,
          hydrationContributionPct: ing.hydrationContributionPct,
          isSalt: ing.isSalt,
        };
      }),
    };

    startTransition(async () => {
      const result =
        mode === "create"
          ? await createRecipeAction(payload)
          : await commitNewVersionAction(recipeId!, payload);

      if (!result.ok || !result.data) {
        setError(result.error ?? tEditor("saveError"));
        return;
      }

      isSavedSuccessfullyRef.current = true;
      cancelPendingAutosave();
      clearRecipeDraft(window.localStorage, userId, mode, recipeId);
      setLastSavedAt(null);
      setRestoredDraftBanner(null);

      router.push({
        pathname: "/recipes/[id]",
        params: { id: result.data.recipeId },
      });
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
                {tEditor("draftRestoredTitle", {
                  time: formatDraftTime(restoredDraftBanner.savedAt),
                })}
              </p>
              <p className="mt-0.5 text-xs text-amber-900/85">
                {tEditor("draftRestoredDesc")}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleContinueDraft}
              className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-zinc-800"
            >
              {tEditor("continueDraft")}
            </button>
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-50"
            >
              {tEditor("discardDraft")}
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
                ? { pathname: "/recipes/[id]", params: { id: recipeId } }
                : forkSource
                  ? { pathname: "/recipes/[id]", params: { id: forkSource.id } }
                  : "/"
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {mode === "edit"
              ? tEditor("backToRecipe")
              : forkSource
                ? tEditor("backToOriginal")
                : tEditor("backToRecipes")}
          </Link>

          <div className="flex flex-wrap items-center gap-3">
            {lastSavedAt !== null && (
              <span
                data-testid="draft-saved-indicator"
                className="inline-flex items-center gap-1.5 text-xs text-zinc-500"
              >
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                {tEditor("draftSavedAt", { time: formatDraftTime(lastSavedAt) })}
              </span>
            )}

            <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 font-mono text-xs font-semibold text-amber-900">
              <GitCommitHorizontal className="h-3.5 w-3.5 text-amber-700" />
              {mode === "create"
                ? forkSource
                  ? tEditor("badgeNewFork")
                  : tEditor("badgeNewSheet")
                : tEditor("badgeNewRevision", { version: nextVersionNumber })}
            </span>
          </div>
        </div>

        <h1 className="mt-3 text-2xl font-bold tracking-tight text-zinc-900">
          {mode === "create"
            ? forkSource
              ? tEditor("headingFork")
              : tEditor("headingCreate")
            : tEditor("headingEdit", { version: nextVersionNumber })}
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          {mode === "create"
            ? forkSource
              ? tEditor("subtitleFork")
              : tEditor("subtitleCreate")
            : tEditor("subtitleEdit")}
        </p>

        {forkSource && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/75 px-3 py-2 text-xs text-amber-950">
            <GitFork className="h-3.5 w-3.5 shrink-0 text-amber-700" />
            <span>{tEditor("forkFromPrefix")}</span>
            <Link
              href={{ pathname: "/recipes/[id]", params: { id: forkSource.id } }}
              className="font-semibold underline decoration-amber-400 underline-offset-2 hover:text-amber-800"
            >
              {forkSource.title}
            </Link>
            {forkSource.authorUsername && (
              <span>
                {tEditor("forkByAuthor")}{" "}
                <strong className="font-mono">
                  @{forkSource.authorUsername}
                </strong>
              </span>
            )}
            <span className="text-amber-800/80">
              {tEditor("forkPrivateNote")}
            </span>
          </div>
        )}

        {/* Metadata Inputs */}
        <div className="mt-5 grid gap-4 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <label className="block text-xs font-semibold text-zinc-700">
              {tEditor("titleLabel")} *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={tEditor("titlePlaceholder")}
              className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none sm:text-sm"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-zinc-700">
              {tEditor("categoryLabel")} *
            </label>
            <select
              value={categorySelect}
              onChange={(e) => setCategorySelect(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-2 text-base text-zinc-900 focus:border-amber-600 focus:bg-white focus:outline-none sm:text-sm"
            >
              {RECIPE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {tCat(cat)}
                </option>
              ))}
              <option value="__custom__">{tRecipe("metaFormCustomCategory")}</option>
            </select>
            {categorySelect === "__custom__" && (
              <input
                type="text"
                required
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder={tEditor("customCategoryPlaceholder")}
                className="mt-2 w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-base text-zinc-900 focus:border-amber-600 focus:outline-none sm:text-sm"
              />
            )}
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-zinc-700">
              {tEditor("contentLocaleLabel")}
            </label>
            <select
              value={contentLocale}
              onChange={(e) => setContentLocale(e.target.value as AppLocale)}
              className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-2 text-base text-zinc-900 focus:border-amber-600 focus:bg-white focus:outline-none sm:text-sm"
            >
              <option value="pt">{tEditor("contentLocalePt")}</option>
              <option value="en">{tEditor("contentLocaleEn")}</option>
            </select>
            <p className="mt-1 text-[11px] leading-snug text-zinc-500">
              {tEditor("contentLocaleHint")}
            </p>
          </div>

          {/* Collapsible Optional Yield Section */}
          <div className="sm:col-span-12">
            <YieldSection
              isOpen={isYieldOpen}
              onToggleOpen={() => setIsYieldOpen((prev) => !prev)}
              yieldUnits={yieldUnits}
              yieldUnitWeightGrams={yieldUnitWeightGrams}
              yieldPanSize={yieldPanSize}
              totalWeightGrams={baseSummary.totalWeightGrams}
              onChangeUnits={setYieldUnits}
              onChangeUnitWeight={setYieldUnitWeightGrams}
              onChangePanSize={setYieldPanSize}
              onClearYield={() => {
                setYieldUnits("");
                setYieldUnitWeightGrams("");
                setYieldPanSize("");
              }}
            />
          </div>
        </div>
      </div>

      {/* Dynamic Ingredients Section (Grouped Blocks, Progressive Disclosure) */}
      <IngredientsSection
        rows={rows}
        sections={sections}
        baseSummary={baseSummary}
        scaledSummary={scaledSummary}
        baseCostPerUnit={baseCostPerUnit}
        percentageBaseMode={percentageBaseMode}
        onChangePercentageBaseMode={handleChangePercentageBaseMode}
        showHydrationMode={showHydrationMode}
        onChangeShowHydrationMode={setShowHydrationMode}
        showMassPct={showMassPct}
        onToggleShowMassPct={() => setShowMassPct((prev) => !prev)}
        preferKg={preferKg}
        onTogglePreferKg={() => setPreferKg((prev) => !prev)}
        onTogglePrefermentSection={handleTogglePrefermentSection}
        currency={currency}
        currencySymbol={currencyMeta.symbol}
        currencyCode={currencyMeta.code}
        isPro={isPro}
        catalogItems={catalogState}
        catalogPriceMap={catalogPriceMap}
        activeToolPanel={activeToolPanel}
        onToggleToolPanel={(panel) =>
          setActiveToolPanel((prev) => (prev === panel ? null : panel))
        }
        previewScaleFactor={previewScaleFactor}
        previewTargetWeight={previewTargetWeight}
        isPreviewScaled={isPreviewScaled}
        onMultiplierChange={handleMultiplierChange}
        onTargetWeightChange={handleTargetWeightChange}
        onResetPreviewScale={resetPreviewScale}
        onUpdateRow={updateRow}
        onRestoreRowDefault={restoreRowDefault}
        onSaveRowToCatalog={saveRowToCatalog}
        onUpdateRowPrice={updateRowPrice}
        onAddRow={addRow}
        onAddGroupRow={addGroupRow}
        onRemoveRow={removeRow}
        onMoveRow={moveRow}
        onMoveRowInGroup={handleMoveRowInGroup}
        onMoveRowToSection={handleMoveRowToSection}
        onReorderRow={handleReorderRow}
        onRenameSection={handleRenameSection}
        onCommitSectionName={handleCommitSectionName}
        onRemoveSection={handleRemoveSection}
        onMoveSection={handleMoveSection}
      />

      {/* Markdown Instructions Editor */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-5 py-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">
              {tEditor("methodHeading")}
            </h2>
            <p className="text-xs text-zinc-500">{tEditor("methodHint")}</p>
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
              {tEditor("tabWrite")}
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
              {tEditor("tabPreview")}
            </button>
          </div>
        </div>

        <div className="p-5">
          {markdownTab === "write" ? (
            <textarea
              rows={10}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder={tEditor("methodPlaceholder")}
              className="w-full rounded-lg border border-stone-200 bg-stone-50/40 p-3.5 font-mono text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
            />
          ) : (
            <div className="min-h-[240px] rounded-lg border border-stone-200 bg-stone-50/30 p-4">
              <MarkdownPreview content={instructions} />
            </div>
          )}
        </div>
      </section>

      {/* Revision, Visibility & Submit Footer */}
      <PublishFooter
        mode={mode}
        recipeId={recipeId}
        forkSourceId={forkSource?.id}
        nextVersionNumber={nextVersionNumber}
        isPublic={isPublic}
        initialWasPublic={Boolean(initialIsPublic)}
        isPro={isProPlan(userPlan)}
        privateRecipesCount={privateRecipesCount}
        maxPrivateRecipes={FREE_MAX_PRIVATE_RECIPES}
        onChangePublic={(nextPublic) => {
          setIsPublic(nextPublic);
          setConfirmMakePublic(false);
        }}
        commitMessage={commitMessage}
        onChangeCommitMessage={setCommitMessage}
        confirmMakePublic={confirmMakePublic}
        needsPublishConfirmation={needsPublishConfirmation}
        onKeepPrivate={() => {
          setIsPublic(false);
          setConfirmMakePublic(false);
        }}
        onConfirmPublicSubmit={submitFormula}
        error={error}
        isPending={isPending}
      />
    </form>
  );
}
