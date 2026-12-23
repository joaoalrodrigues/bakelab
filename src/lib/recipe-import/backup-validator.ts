import type { AppLocale } from "@/i18n/routing";
import { normalizeCategoryKey } from "@/lib/categories";
import {
  normalizeIngredientType,
  normalizePercentageBaseMode,
  normalizePrefermentType,
  type IngredientType,
  type PercentageBaseMode,
  type PrefermentType,
} from "@/lib/constants";
import { EXPORT_SCHEMA_VERSION } from "@/lib/export";
import {
  computeFormulaSummary,
  normalizeGroupName,
  normalizeIngredientName,
  normalizePrefermentGroups,
} from "@/lib/formula";
import { detectRecipeContentLocale } from "@/lib/language-detect";
import type { ParsedImportDraft, ParsedIngredientLine } from "./types";

export const SUPPORTED_BACKUP_SCHEMA_VERSION = EXPORT_SCHEMA_VERSION; // 1
export const MAX_BACKUP_JSON_BYTES = 5 * 1024 * 1024; // 5 MB

export type BackupValidationErrorCode =
  | "empty_file"
  | "file_too_large"
  | "invalid_json"
  | "invalid_root"
  | "unsupported_version"
  | "missing_recipes"
  | "invalid_recipe_entry";

export interface ValidatedBackupIngredient {
  name: string;
  weightGrams: number;
  groupName: string | null;
  ingredientType: IngredientType;
  isBaseFlour: boolean;
  isPreferment: boolean;
  prefermentType: PrefermentType | null;
  prefermentHydrationPct: number | null;
  prefermentFlourGrams: number | null;
  prefermentWaterGrams: number | null;
  hydrationContributionPct: number | null;
  isSalt: boolean | null;
  sortOrder: number;
}

export interface ValidatedBackupRecipe {
  index: number;
  title: string;
  category: string;
  contentLocale: AppLocale;
  originalIsPublic: boolean;
  versionCount: number;
  ingredientCount: number;
  instructions: string;
  yieldUnits: number | null;
  yieldUnitWeightGrams: number | null;
  yieldPanSize: string | null;
  percentageBaseMode: PercentageBaseMode;
  showHydration: boolean | null;
  prefermentGroups: string[];
  ingredients: ValidatedBackupIngredient[];
  computedTotalWeightGrams: number;
  computedTotalHydrationPct: number | null;
  hasUndefinedHydration: boolean;
  isDuplicate: boolean;
}

export interface BackupValidationSuccess {
  ok: true;
  schemaVersion: number;
  isLegacyVersionless: boolean;
  exportedAt: string | null;
  recipes: ValidatedBackupRecipe[];
}

export interface BackupValidationFailure {
  ok: false;
  code: BackupValidationErrorCode;
  detail?: string;
}

export function normalizeTitleForDuplicateCheck(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function asFiniteNumber(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  return null;
}

function asOptionalBoolean(raw: unknown): boolean | null {
  return typeof raw === "boolean" ? raw : null;
}

function parseBackupIngredient(
  raw: unknown,
  fallbackOrder: number
): ValidatedBackupIngredient | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === "string" ? obj.name.trim() : "";
  const weightGrams = asFiniteNumber(obj.weightGrams);

  if (!name || weightGrams === null || weightGrams <= 0) {
    return null;
  }

  const ingredientType =
    normalizeIngredientType(
      typeof obj.ingredientType === "string" ? obj.ingredientType : null
    ) ?? "other";

  const rawHydration =
    obj.hydrationContributionPct === null ||
    obj.hydrationContributionPct === undefined
      ? null
      : asFiniteNumber(obj.hydrationContributionPct);
  const hydrationContributionPct =
    rawHydration !== null && rawHydration >= 0 && rawHydration <= 100
      ? rawHydration
      : null;

  const isPreferment = Boolean(obj.isPreferment);
  const isBaseFlour = isPreferment ? false : Boolean(obj.isBaseFlour);

  return {
    name,
    weightGrams,
    groupName:
      typeof obj.groupName === "string"
        ? normalizeGroupName(obj.groupName)
        : null,
    ingredientType,
    isBaseFlour,
    isPreferment,
    prefermentType: isPreferment
      ? normalizePrefermentType(
          typeof obj.prefermentType === "string" ? obj.prefermentType : null
        )
      : null,
    prefermentHydrationPct: isPreferment
      ? asFiniteNumber(obj.prefermentHydrationPct)
      : null,
    prefermentFlourGrams: isPreferment
      ? asFiniteNumber(obj.prefermentFlourGrams)
      : null,
    prefermentWaterGrams: isPreferment
      ? asFiniteNumber(obj.prefermentWaterGrams)
      : null,
    hydrationContributionPct,
    isSalt: asOptionalBoolean(obj.isSalt),
    sortOrder:
      typeof obj.sortOrder === "number" && Number.isInteger(obj.sortOrder)
        ? obj.sortOrder
        : fallbackOrder,
  };
}

/**
 * Validates and parses a FornoLab full-account backup JSON file.
 *
 * VERSION COMPATIBILITY NOTE:
 * - Current backups produced by `serializeBackupExportJson` include `schemaVersion: 1`.
 * - Legacy backup files that predate `schemaVersion` (field omitted / `undefined`)
 *   are accepted and treated as version `1` for backward compatibility.
 * - Any other `schemaVersion` value (e.g., `2`, `0`, string, null) is strictly
 *   rejected with `unsupported_version` and zero partial imports.
 * - Cached totals inside the JSON are ignored; weights & hydration are always
 *   recomputed via `computeFormulaSummary`.
 * - Photos and user pricing/plan data are intentionally NOT copied on import.
 */
export function validateBackupJson(
  rawJson: string,
  options: {
    existingTitles?: readonly string[];
    fallbackLocale?: AppLocale;
  } = {}
): BackupValidationSuccess | BackupValidationFailure {
  const trimmed = (rawJson ?? "").trim();
  if (!trimmed) {
    return { ok: false, code: "empty_file" };
  }

  if (Buffer.byteLength(trimmed, "utf8") > MAX_BACKUP_JSON_BYTES) {
    return { ok: false, code: "file_too_large" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, code: "invalid_json" };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, code: "invalid_root" };
  }

  const root = parsed as Record<string, unknown>;

  // Treat missing `schemaVersion` as legacy v1; reject any unknown version strictly
  let schemaVersion: number = SUPPORTED_BACKUP_SCHEMA_VERSION;
  let isLegacyVersionless = false;

  if (!("schemaVersion" in root) || root.schemaVersion === undefined) {
    isLegacyVersionless = true;
    schemaVersion = 1;
  } else if (root.schemaVersion === SUPPORTED_BACKUP_SCHEMA_VERSION) {
    schemaVersion = SUPPORTED_BACKUP_SCHEMA_VERSION;
  } else {
    return {
      ok: false,
      code: "unsupported_version",
      detail: String(root.schemaVersion),
    };
  }

  if (!Array.isArray(root.recipes) || root.recipes.length === 0) {
    return { ok: false, code: "missing_recipes" };
  }

  const existingTitleSet = new Set(
    (options.existingTitles ?? []).map((t) =>
      normalizeTitleForDuplicateCheck(t)
    )
  );

  const fallbackLocale: AppLocale = options.fallbackLocale ?? "pt";
  const validatedRecipes: ValidatedBackupRecipe[] = [];

  for (let i = 0; i < root.recipes.length; i++) {
    const rawRecipe = root.recipes[i];
    if (!rawRecipe || typeof rawRecipe !== "object" || Array.isArray(rawRecipe)) {
      return {
        ok: false,
        code: "invalid_recipe_entry",
        detail: `index ${i}`,
      };
    }

    const r = rawRecipe as Record<string, unknown>;
    const title = typeof r.title === "string" ? r.title.trim() : "";
    if (!title) {
      return {
        ok: false,
        code: "invalid_recipe_entry",
        detail: `index ${i} (missing title)`,
      };
    }

    if (!Array.isArray(r.versions) || r.versions.length === 0) {
      return {
        ok: false,
        code: "invalid_recipe_entry",
        detail: title,
      };
    }

    // Pick the version matching `currentVersionNumber` or highest `versionNumber`
    const targetVerNum = asFiniteNumber(r.currentVersionNumber);
    const validVersions = r.versions.filter(
      (v): v is Record<string, unknown> =>
        Boolean(v && typeof v === "object" && !Array.isArray(v))
    );
    if (validVersions.length === 0) {
      return {
        ok: false,
        code: "invalid_recipe_entry",
        detail: title,
      };
    }

    const sortedVersions = [...validVersions].sort(
      (a, b) =>
        (asFiniteNumber(b.versionNumber) ?? 0) -
        (asFiniteNumber(a.versionNumber) ?? 0)
    );
    const selectedVersion =
      (targetVerNum !== null
        ? sortedVersions.find(
            (v) => asFiniteNumber(v.versionNumber) === targetVerNum
          )
        : undefined) ?? sortedVersions[0];

    if (
      !Array.isArray(selectedVersion.ingredients) ||
      selectedVersion.ingredients.length === 0
    ) {
      return {
        ok: false,
        code: "invalid_recipe_entry",
        detail: title,
      };
    }

    const ingredients: ValidatedBackupIngredient[] = [];
    for (let j = 0; j < selectedVersion.ingredients.length; j++) {
      const ing = parseBackupIngredient(selectedVersion.ingredients[j], j);
      if (!ing) {
        return {
          ok: false,
          code: "invalid_recipe_entry",
          detail: `${title} (ingredient ${j + 1})`,
        };
      }
      ingredients.push(ing);
    }

    const rawCategory =
      typeof r.category === "string" ? r.category : "breads";
    const category = normalizeCategoryKey(rawCategory) ?? "breads";
    const instructions =
      typeof selectedVersion.instructions === "string"
        ? selectedVersion.instructions.trim()
        : "";
    const percentageBaseMode = normalizePercentageBaseMode(
      typeof selectedVersion.percentageBaseMode === "string"
        ? selectedVersion.percentageBaseMode
        : null
    );
    const showHydration = asOptionalBoolean(selectedVersion.showHydration);
    const prefermentGroups = normalizePrefermentGroups(
      Array.isArray(selectedVersion.prefermentGroups)
        ? selectedVersion.prefermentGroups.filter(
            (g): g is string => typeof g === "string"
          )
        : []
    );

    const rawYieldUnits = asFiniteNumber(selectedVersion.yieldUnits);
    const yieldUnits =
      rawYieldUnits !== null && rawYieldUnits > 0
        ? Math.round(rawYieldUnits)
        : null;
    const rawUnitWeight = asFiniteNumber(selectedVersion.yieldUnitWeightGrams);
    const yieldUnitWeightGrams =
      rawUnitWeight !== null && rawUnitWeight > 0 ? rawUnitWeight : null;
    const yieldPanSize =
      typeof selectedVersion.yieldPanSize === "string" &&
      selectedVersion.yieldPanSize.trim().length > 0
        ? selectedVersion.yieldPanSize.trim()
        : null;

    const rawContentLocale =
      typeof r.contentLocale === "string" ? r.contentLocale : null;
    const contentLocale: AppLocale =
      rawContentLocale === "pt" || rawContentLocale === "en"
        ? rawContentLocale
        : detectRecipeContentLocale(
            {
              title,
              instructions,
              ingredientNames: ingredients.map((ing) => ing.name),
            },
            fallbackLocale
          );

    // Recompute totals using the canonical formula motor (never trust cached totals)
    const summary = computeFormulaSummary(ingredients, 1, {
      percentageBaseMode,
      showHydration,
      prefermentGroups,
    });

    const hasUndefinedHydration = ingredients.some(
      (ing) =>
        !ing.isPreferment &&
        ing.hydrationContributionPct === null &&
        ing.ingredientType !== "flour" &&
        ing.ingredientType !== "salt" &&
        ing.ingredientType !== "yeast"
    );

    validatedRecipes.push({
      index: i,
      title,
      category,
      contentLocale,
      originalIsPublic: Boolean(r.isPublic),
      versionCount: validVersions.length,
      ingredientCount: ingredients.length,
      instructions,
      yieldUnits,
      yieldUnitWeightGrams,
      yieldPanSize,
      percentageBaseMode,
      showHydration,
      prefermentGroups,
      ingredients,
      computedTotalWeightGrams: summary.totalWeightGrams,
      computedTotalHydrationPct: summary.totalHydrationPct,
      hasUndefinedHydration,
      isDuplicate: existingTitleSet.has(normalizeTitleForDuplicateCheck(title)),
    });
  }

  return {
    ok: true,
    schemaVersion,
    isLegacyVersionless,
    exportedAt: typeof root.exportedAt === "string" ? root.exportedAt : null,
    recipes: validatedRecipes,
  };
}

/**
 * Converts a single validated backup recipe into the shared `ParsedImportDraft`
 * format so it can be opened directly in `RecipeImportReview` (Fase 1 UI).
 */
export function backupRecipeToImportDraft(
  recipe: ValidatedBackupRecipe
): ParsedImportDraft {
  const groups: string[] = [];
  const ingredients: ParsedIngredientLine[] = recipe.ingredients.map(
    (ing, idx) => {
      if (ing.groupName && !groups.includes(ing.groupName)) {
        groups.push(ing.groupName);
      }
      const isHydrationUndefined =
        !ing.isPreferment &&
        ing.hydrationContributionPct === null &&
        ing.ingredientType !== "flour" &&
        ing.ingredientType !== "salt" &&
        ing.ingredientType !== "yeast";

      return {
        id: `bkp-${recipe.index}-${idx}`,
        originalLine: `${ing.weightGrams} g ${ing.name}`,
        groupName: ing.groupName,
        name: ing.name,
        note: null,
        quantity: ing.weightGrams,
        unit: "g",
        unitRaw: "g",
        weightGrams: ing.weightGrams,
        conversionConfidence: "exact_weight",
        conversionDetail: {
          baseUnit: "g",
          gramsPerUnit: 1,
          confidence: "exact_weight",
          ruleId: null,
        },
        matchedConceptId: normalizeIngredientName(ing.name),
        matchedRuleLabel: "Backup JSON",
        ingredientType: ing.ingredientType,
        isBaseFlour: ing.isBaseFlour,
        hydrationContributionPct: ing.hydrationContributionPct,
        isHydrationUndefined,
        isSalt: ing.isSalt,
        isManualOverride: true,
        warnings: isHydrationUndefined ? ["undefined_hydration"] : [],
      };
    }
  );

  return {
    source: "backup",
    sourceUrl: null,
    sourceAuthor: null,
    title: recipe.title,
    category: recipe.category,
    contentLocale: recipe.contentLocale,
    yieldUnits: recipe.yieldUnits,
    yieldRaw: recipe.yieldUnits !== null ? String(recipe.yieldUnits) : null,
    times: { prep: null, cook: null, rest: null, total: null },
    groups,
    ingredients,
    unparsedLines: [],
    instructions: recipe.instructions,
  };
}
