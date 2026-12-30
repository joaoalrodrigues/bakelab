import {
  DEFAULT_PERCENTAGE_BASE_MODE,
  normalizeIngredientType,
  normalizePercentageBaseMode,
  normalizePrefermentType,
  type IngredientType,
  type PercentageBaseMode,
  type PrefermentType,
} from "./constants";
import type { EditorSectionMeta } from "./editor-groups";
import { normalizePrefermentGroups } from "./formula";

export type DraftPrefermentMode = "hydration" | "composition";
export type DraftSaltMode = "auto" | "yes" | "no";
export type DraftShowHydrationMode = "auto" | "show" | "hide";

export interface RecipeDraftIngredient {
  localId: string;
  name: string;
  weightGrams: string;
  pricePerKg: string;
  isPriceOverride: boolean;
  groupName: string;
  sectionId?: string | null;
  ingredientType?: IngredientType | null;
  isBaseFlour: boolean;
  isPreferment?: boolean;
  prefermentType?: PrefermentType;
  prefermentMode?: DraftPrefermentMode;
  prefermentHydrationPct?: string;
  prefermentFlourGrams?: string;
  prefermentWaterGrams?: string;
  hydrationContributionPct?: string;
  isSaltMode?: DraftSaltMode;
}

export interface RecipeDraftFormState {
  title: string;
  categorySelect: string;
  customCategory: string;
  commitMessage: string;
  isPublic: boolean;
  percentageBaseMode?: PercentageBaseMode;
  showHydrationMode?: DraftShowHydrationMode;
  prefermentGroups?: string[];
  sections?: EditorSectionMeta[];
  yieldUnits: string;
  yieldUnitWeightGrams: string;
  yieldPanSize: string;
  instructions: string;
  rows: RecipeDraftIngredient[];
}

export type RecipeDraftMode = "create" | "edit";

export interface StoredRecipeDraft {
  version: 1;
  userId: string;
  mode: RecipeDraftMode;
  recipeId: string | null;
  savedAt: number;
  state: RecipeDraftFormState;
}

const DRAFT_KEY_PREFIX = "fornolab:draft";

export function getRecipeDraftStorageKey(
  userId: string,
  mode: RecipeDraftMode,
  recipeId?: string
): string {
  const cleanUserId = userId.trim();
  if (!cleanUserId) {
    throw new Error("userId is required to scope recipe drafts.");
  }

  if (mode === "create") {
    return `${DRAFT_KEY_PREFIX}:${cleanUserId}:new`;
  }

  const cleanRecipeId = recipeId?.trim() ?? "";
  if (!cleanRecipeId) {
    throw new Error("recipeId is required to scope edit recipe drafts.");
  }

  return `${DRAFT_KEY_PREFIX}:${cleanUserId}:edit:${cleanRecipeId}`;
}

export function formatDraftTime(timestampMs: number): string {
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) {
    return "--:--";
  }
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function areDraftStatesEqual(
  a: RecipeDraftFormState,
  b: RecipeDraftFormState
): boolean {
  const baseModeA = normalizePercentageBaseMode(a.percentageBaseMode);
  const baseModeB = normalizePercentageBaseMode(b.percentageBaseMode);
  const showHydrationA = a.showHydrationMode ?? "auto";
  const showHydrationB = b.showHydrationMode ?? "auto";
  const prefGroupsA = normalizePrefermentGroups(a.prefermentGroups).join("|");
  const prefGroupsB = normalizePrefermentGroups(b.prefermentGroups).join("|");

  if (
    a.title !== b.title ||
    a.categorySelect !== b.categorySelect ||
    a.customCategory !== b.customCategory ||
    a.commitMessage !== b.commitMessage ||
    a.isPublic !== b.isPublic ||
    baseModeA !== baseModeB ||
    showHydrationA !== showHydrationB ||
    prefGroupsA !== prefGroupsB ||
    a.yieldUnits !== b.yieldUnits ||
    a.yieldUnitWeightGrams !== b.yieldUnitWeightGrams ||
    a.yieldPanSize !== b.yieldPanSize ||
    a.instructions !== b.instructions ||
    a.rows.length !== b.rows.length
  ) {
    return false;
  }

  const sectionsA = a.sections ?? [];
  const sectionsB = b.sections ?? [];
  if (sectionsA.length !== sectionsB.length) {
    return false;
  }
  for (let i = 0; i < sectionsA.length; i += 1) {
    const secA = sectionsA[i];
    const secB = sectionsB[i];
    if (
      secA.id !== secB.id ||
      secA.name !== secB.name ||
      Boolean(secA.isPreferment) !== Boolean(secB.isPreferment)
    ) {
      return false;
    }
  }

  for (let i = 0; i < a.rows.length; i += 1) {
    const rowA = a.rows[i];
    const rowB = b.rows[i];
    if (
      rowA.name !== rowB.name ||
      rowA.weightGrams !== rowB.weightGrams ||
      rowA.pricePerKg !== rowB.pricePerKg ||
      rowA.isPriceOverride !== rowB.isPriceOverride ||
      rowA.groupName !== rowB.groupName ||
      (rowA.sectionId ?? null) !== (rowB.sectionId ?? null) ||
      (rowA.ingredientType ?? null) !== (rowB.ingredientType ?? null) ||
      rowA.isBaseFlour !== rowB.isBaseFlour ||
      Boolean(rowA.isPreferment) !== Boolean(rowB.isPreferment) ||
      (rowA.prefermentType ?? "levain") !== (rowB.prefermentType ?? "levain") ||
      (rowA.prefermentMode ?? "hydration") !==
        (rowB.prefermentMode ?? "hydration") ||
      (rowA.prefermentHydrationPct ?? "100") !==
        (rowB.prefermentHydrationPct ?? "100") ||
      (rowA.prefermentFlourGrams ?? "") !== (rowB.prefermentFlourGrams ?? "") ||
      (rowA.prefermentWaterGrams ?? "") !== (rowB.prefermentWaterGrams ?? "") ||
      (rowA.hydrationContributionPct ?? "") !==
        (rowB.hydrationContributionPct ?? "") ||
      (rowA.isSaltMode ?? "auto") !== (rowB.isSaltMode ?? "auto")
    ) {
      return false;
    }
  }

  return true;
}

function makeFallbackLocalId(index: number): string {
  return `draft-row-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeRow(raw: unknown, index: number): RecipeDraftIngredient | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Record<string, unknown>;

  if (
    typeof candidate.name !== "string" ||
    typeof candidate.weightGrams !== "string"
  ) {
    return null;
  }

  const localId =
    typeof candidate.localId === "string" && candidate.localId.trim().length > 0
      ? candidate.localId
      : makeFallbackLocalId(index);

  return {
    localId,
    name: candidate.name,
    weightGrams: candidate.weightGrams,
    pricePerKg:
      typeof candidate.pricePerKg === "string" ? candidate.pricePerKg : "",
    isPriceOverride: Boolean(candidate.isPriceOverride),
    groupName:
      typeof candidate.groupName === "string" ? candidate.groupName : "",
    sectionId:
      typeof candidate.sectionId === "string" &&
      candidate.sectionId.trim().length > 0
        ? candidate.sectionId.trim()
        : null,
    ingredientType:
      typeof candidate.ingredientType === "string"
        ? normalizeIngredientType(candidate.ingredientType)
        : null,
    isBaseFlour: Boolean(candidate.isBaseFlour),
    isPreferment: Boolean(candidate.isPreferment),
    prefermentType:
      normalizePrefermentType(
        typeof candidate.prefermentType === "string"
          ? candidate.prefermentType
          : null
      ) ?? "levain",
    prefermentMode:
      candidate.prefermentMode === "composition" ? "composition" : "hydration",
    prefermentHydrationPct:
      typeof candidate.prefermentHydrationPct === "string"
        ? candidate.prefermentHydrationPct
        : "100",
    prefermentFlourGrams:
      typeof candidate.prefermentFlourGrams === "string"
        ? candidate.prefermentFlourGrams
        : "",
    prefermentWaterGrams:
      typeof candidate.prefermentWaterGrams === "string"
        ? candidate.prefermentWaterGrams
        : "",
    hydrationContributionPct:
      typeof candidate.hydrationContributionPct === "string"
        ? candidate.hydrationContributionPct
        : "",
    isSaltMode:
      candidate.isSaltMode === "yes" || candidate.isSaltMode === "no"
        ? candidate.isSaltMode
        : "auto",
  };
}

export function parseStoredRecipeDraft(
  raw: string | null,
  expectedUserId: string,
  expectedMode: RecipeDraftMode,
  expectedRecipeId?: string
): StoredRecipeDraft | null {
  if (!raw || !expectedUserId.trim()) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== "object") return null;
  const draft = parsed as Record<string, unknown>;

  if (draft.version !== 1) return null;
  if (draft.userId !== expectedUserId) return null;
  if (draft.mode !== expectedMode) return null;

  const expectedNormalizedRecipeId =
    expectedMode === "edit" ? (expectedRecipeId?.trim() ?? null) : null;
  if (draft.recipeId !== expectedNormalizedRecipeId) return null;

  if (typeof draft.savedAt !== "number" || !Number.isFinite(draft.savedAt)) {
    return null;
  }

  if (!draft.state || typeof draft.state !== "object") return null;
  const state = draft.state as Record<string, unknown>;

  if (
    typeof state.title !== "string" ||
    typeof state.categorySelect !== "string" ||
    typeof state.customCategory !== "string" ||
    typeof state.commitMessage !== "string" ||
    typeof state.isPublic !== "boolean" ||
    typeof state.instructions !== "string" ||
    !Array.isArray(state.rows) ||
    state.rows.length === 0
  ) {
    return null;
  }

  const sanitizedRows: RecipeDraftIngredient[] = [];
  for (let i = 0; i < state.rows.length; i += 1) {
    const row = sanitizeRow(state.rows[i], i);
    if (!row) return null;
    sanitizedRows.push(row);
  }

  return {
    version: 1,
    userId: expectedUserId,
    mode: expectedMode,
    recipeId: expectedNormalizedRecipeId,
    savedAt: draft.savedAt,
    state: {
      title: state.title,
      categorySelect: state.categorySelect,
      customCategory: state.customCategory,
      commitMessage: state.commitMessage,
      isPublic: state.isPublic,
      percentageBaseMode:
        typeof state.percentageBaseMode === "string"
          ? normalizePercentageBaseMode(state.percentageBaseMode)
          : DEFAULT_PERCENTAGE_BASE_MODE,
      showHydrationMode:
        state.showHydrationMode === "show" || state.showHydrationMode === "hide"
          ? state.showHydrationMode
          : "auto",
      sections: Array.isArray(state.sections)
        ? state.sections
            .filter(
              (s): s is EditorSectionMeta =>
                Boolean(s) &&
                typeof s === "object" &&
                typeof (s as EditorSectionMeta).id === "string" &&
                (s as EditorSectionMeta).id.trim().length > 0 &&
                typeof (s as EditorSectionMeta).name === "string"
            )
            .map((s) => ({
              id: s.id.trim(),
              name: s.name,
              lastValidName:
                typeof s.lastValidName === "string" &&
                s.lastValidName.trim().length > 0
                  ? s.lastValidName
                  : s.name,
              isPreferment: Boolean(s.isPreferment),
            }))
        : undefined,
      prefermentGroups: Array.isArray(state.prefermentGroups)
        ? normalizePrefermentGroups(
            state.prefermentGroups.filter(
              (item): item is string => typeof item === "string"
            )
          )
        : [],
      yieldUnits: typeof state.yieldUnits === "string" ? state.yieldUnits : "",
      yieldUnitWeightGrams:
        typeof state.yieldUnitWeightGrams === "string"
          ? state.yieldUnitWeightGrams
          : "",
      yieldPanSize:
        typeof state.yieldPanSize === "string" ? state.yieldPanSize : "",
      instructions: state.instructions,
      rows: sanitizedRows,
    },
  };
}

export function readRecipeDraft(
  storage: Pick<Storage, "getItem"> | null | undefined,
  userId: string,
  mode: RecipeDraftMode,
  recipeId?: string
): StoredRecipeDraft | null {
  if (!storage || !userId.trim()) return null;
  try {
    const key = getRecipeDraftStorageKey(userId, mode, recipeId);
    const raw = storage.getItem(key);
    return parseStoredRecipeDraft(raw, userId, mode, recipeId);
  } catch {
    return null;
  }
}

export function writeRecipeDraft(
  storage: Pick<Storage, "setItem"> | null | undefined,
  draft: StoredRecipeDraft
): boolean {
  if (!storage || !draft.userId.trim()) return false;
  try {
    const key = getRecipeDraftStorageKey(
      draft.userId,
      draft.mode,
      draft.recipeId ?? undefined
    );
    storage.setItem(key, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearRecipeDraft(
  storage: Pick<Storage, "removeItem"> | null | undefined,
  userId: string,
  mode: RecipeDraftMode,
  recipeId?: string
): void {
  if (!storage || !userId.trim()) return;
  try {
    const key = getRecipeDraftStorageKey(userId, mode, recipeId);
    storage.removeItem(key);
  } catch {
    // Ignore storage access errors (e.g. private browsing restrictions)
  }
}
