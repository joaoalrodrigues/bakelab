import {
  DEFAULT_LOCALE,
  DEFAULT_PERCENTAGE_BASE_MODE,
  getCurrencyMeta,
  normalizeIngredientType,
  normalizePercentageBaseMode,
  normalizePrefermentType,
  type IngredientType,
  type PercentageBaseMode,
  type PrefermentType,
} from "./constants";
import {
  isKnownLiquidHintName,
  isObviousWaterName,
  matchBasicConcept,
} from "./ingredient-defaults";

export interface FormulaYield {
  yieldUnits?: number | null;
  yieldUnitWeightGrams?: number | null;
  yieldPanSize?: string | null;
}

export type IngredientPriceSource = "catalog" | "override" | "manual" | "derived";

export interface PrefermentCostDetails {
  flourGrams: number;
  scaledFlourGrams: number;
  flourPricePerKg: number | null;
  flourCost: number;
  scaledFlourCost: number;
  waterGrams: number;
  scaledWaterGrams: number;
  waterPricePerKg: number | null;
  waterCost: number;
  scaledWaterCost: number;
  waterWithoutPrice: boolean;
  legacyManualPricePerKg: number | null;
}

export interface FormulaComputationOptions {
  percentageBaseMode?: PercentageBaseMode | string | null;
  showHydration?: boolean | null;
  prefermentGroups?: string[] | null;
}

export interface FormulaIngredientInput {
  id?: string;
  name: string;
  weightGrams: number;
  pricePerKg?: number | null;
  isPriceOverride?: boolean;
  priceSource?: IngredientPriceSource | null;
  catalogPricePerKg?: number | null;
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
  sortOrder?: number;
}

export interface PrefermentBreakdown {
  mode: "hydration" | "composition";
  prefermentType: PrefermentType | null;
  flourGrams: number;
  waterGrams: number;
  otherGrams: number;
  scaledFlourGrams: number;
  scaledWaterGrams: number;
  scaledOtherGrams: number;
  hydrationPct: number | null;
}

export function normalizeIngredientName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function detectDefaultHydrationPct(name: string): number {
  const normalized = stripAccents(normalizeIngredientName(name));
  if (!normalized) return 0;
  if (
    normalized.includes("agua de flor") ||
    normalized.includes("agua de rosas") ||
    normalized.includes("agua de laranjeira") ||
    normalized.includes("orange blossom water") ||
    normalized.includes("rose water")
  ) {
    return 0;
  }
  return /\b(agua|water|gelo|ice)\b/.test(normalized) ? 100 : 0;
}

export function detectDefaultIsSalt(name: string): boolean {
  const normalized = stripAccents(normalizeIngredientName(name));
  if (!normalized) return false;
  const cleaned = normalized
    .replace(/\bsem\s+sal\b/g, "")
    .replace(/\bunsalted\b/g, "")
    .trim();
  if (!cleaned) return false;
  return /\b(sal|salt)\b/.test(cleaned) || cleaned.includes("fleur de sel");
}

export function sanitizeHydrationContributionPct(
  value?: number | null
): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isFinite(value) || value < 0 || value > 100) return null;
  return value;
}

export function sanitizeNonNegativeNumber(value?: number | null): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isFinite(value) || value < 0) return null;
  return value;
}

export function normalizeGroupName(groupName?: string | null): string | null {
  if (typeof groupName !== "string") return null;
  const trimmed = groupName.trim().replace(/\s+/g, " ");
  return trimmed.length > 0 ? trimmed : null;
}

export function getIngredientGroupKey(groupName?: string | null): string {
  const normalized = normalizeGroupName(groupName);
  return normalized ? normalized.toLowerCase() : "__ungrouped__";
}

export function normalizePrefermentGroups(
  groups?: string[] | null
): string[] {
  if (!Array.isArray(groups)) return [];
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const raw of groups) {
    const key = getIngredientGroupKey(raw);
    if (key !== "__ungrouped__" && !seen.has(key)) {
      seen.add(key);
      normalized.push(key);
    }
  }
  return normalized;
}

export function decomposePrefermentIngredient(
  weightGrams: number,
  input: Pick<
    FormulaIngredientInput,
    | "isPreferment"
    | "prefermentType"
    | "prefermentHydrationPct"
    | "prefermentFlourGrams"
    | "prefermentWaterGrams"
  >,
  scaleFactor = 1
): PrefermentBreakdown | null {
  if (!input.isPreferment) return null;

  const cleanWeight = sanitizeWeight(weightGrams);
  const safeScale =
    Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;
  const prefermentType = normalizePrefermentType(input.prefermentType);

  const explicitFlour = sanitizeNonNegativeNumber(input.prefermentFlourGrams);
  const explicitWater = sanitizeNonNegativeNumber(input.prefermentWaterGrams);
  const hasExplicitComposition =
    explicitFlour !== null || explicitWater !== null;

  if (hasExplicitComposition) {
    let flourGrams = explicitFlour ?? 0;
    let waterGrams = explicitWater ?? 0;
    const sum = flourGrams + waterGrams;

    if (sum > cleanWeight && sum > 0) {
      const ratio = cleanWeight / sum;
      flourGrams *= ratio;
      waterGrams *= ratio;
    }

    const otherGrams = Math.max(0, cleanWeight - flourGrams - waterGrams);
    const hydrationPct =
      flourGrams > 0 ? (waterGrams / flourGrams) * 100 : null;

    return {
      mode: "composition",
      prefermentType,
      flourGrams,
      waterGrams,
      otherGrams,
      scaledFlourGrams: flourGrams * safeScale,
      scaledWaterGrams: waterGrams * safeScale,
      scaledOtherGrams: otherGrams * safeScale,
      hydrationPct,
    };
  }

  const rawHydration = sanitizeNonNegativeNumber(input.prefermentHydrationPct);
  const hydrationPct = rawHydration !== null ? rawHydration : 100;
  const flourGrams = cleanWeight / (1 + hydrationPct / 100);
  const waterGrams = cleanWeight - flourGrams;

  return {
    mode: "hydration",
    prefermentType,
    flourGrams,
    waterGrams,
    otherGrams: 0,
    scaledFlourGrams: flourGrams * safeScale,
    scaledWaterGrams: waterGrams * safeScale,
    scaledOtherGrams: 0,
    hydrationPct,
  };
}

export interface ComputedIngredient extends FormulaIngredientInput {
  pricePerKg: number | null;
  groupName: string | null;
  ingredientType: IngredientType | null;
  effectiveIngredientType: IngredientType;
  isBaseEligible: boolean;
  isKnownLiquidWithoutHydration: boolean;
  isHydrationUndefined: boolean;
  isSingleBase100: boolean;
  isPreferment: boolean;
  prefermentType: PrefermentType | null;
  prefermentHydrationPct: number | null;
  prefermentFlourGrams: number | null;
  prefermentWaterGrams: number | null;
  hydrationContributionPct: number | null;
  isSalt: boolean | null;
  effectiveHydrationContributionPct: number;
  effectiveWaterGrams: number;
  scaledEffectiveWaterGrams: number;
  effectiveIsSalt: boolean;
  isInPrefermentGroup: boolean;
  prefermentBreakdown: PrefermentBreakdown | null;
  prefermentCostDetails: PrefermentCostDetails | null;
  scaledWeightGrams: number;
  bakersPct: number | null;
  massPct: number | null;
  cost: number | null;
  scaledCost: number | null;
}

export interface FormulaIngredientGroupSummary {
  key: string;
  name: string | null;
  ingredients: ComputedIngredient[];
  subtotalWeightGrams: number;
  scaledSubtotalWeightGrams: number;
  subtotalBakersPct: number | null;
  subtotalMassPct: number | null;
  subtotalCost: number | null;
  scaledSubtotalCost: number | null;
  hasPricing: boolean;
  isPrefermentGroup: boolean;
  prefermentFlourGrams: number;
  scaledPrefermentFlourGrams: number;
  prefermentWaterGrams: number;
  scaledPrefermentWaterGrams: number;
  prefermentHydrationPct: number | null;
  prefermentPffPct: number | null;
}

export interface HydrationAuditEntry {
  name: string;
  weightGrams: number;
  scaledWeightGrams: number;
  hydrationPct: number | null;
  waterGrams: number;
  scaledWaterGrams: number;
  isPreferment: boolean;
  isFinalDough: boolean;
}

export interface FlourAuditEntry {
  name: string;
  weightGrams: number;
  scaledWeightGrams: number;
  flourGrams: number;
  scaledFlourGrams: number;
  isPreferment: boolean;
  pctOfTotalFlour: number | null;
}

export interface SaltAuditEntry {
  name: string;
  weightGrams: number;
  scaledWeightGrams: number;
  pctOfTotalFlour: number | null;
}

export interface FormulaSummary {
  percentageBaseMode: PercentageBaseMode;
  showHydrationSetting: boolean | null;
  shouldShowHydration: boolean;
  prefermentGroups: string[];
  totalWeightGrams: number;
  scaledTotalWeightGrams: number;
  totalBaseFlourGrams: number;
  scaledBaseFlourGrams: number;
  baseWeightGrams: number;
  scaledBaseWeightGrams: number;
  hasBaseFlour: boolean;
  hasValidBase: boolean;
  finalDoughFlourGrams: number;
  scaledFinalDoughFlourGrams: number;
  prefermentFlourGrams: number;
  scaledPrefermentFlourGrams: number;
  totalFlourGrams: number;
  scaledTotalFlourGrams: number;
  finalDoughWaterGrams: number;
  scaledFinalDoughWaterGrams: number;
  prefermentWaterGrams: number;
  scaledPrefermentWaterGrams: number;
  totalWaterGrams: number;
  scaledTotalWaterGrams: number;
  finalDoughHydrationPct: number | null;
  totalHydrationPct: number | null;
  prefermentFlourPct: number | null;
  totalSaltGrams: number;
  scaledTotalSaltGrams: number;
  saltFinalDoughPct: number | null;
  saltTotalFlourPct: number | null;
  hasPreferment: boolean;
  scaleFactor: number;
  totalCost: number | null;
  scaledTotalCost: number | null;
  pricedIngredientsCount: number;
  hasPricing: boolean;
  hasCompletePricing: boolean;
  hasGroups: boolean;
  groups: FormulaIngredientGroupSummary[];
  ingredients: ComputedIngredient[];
  hydrationAudit: HydrationAuditEntry[];
  flourAudit: FlourAuditEntry[];
  saltAudit: SaltAuditEntry[];
  undefinedHydrationItems: ComputedIngredient[];
}

export function sanitizePricePerKg(value?: number | null): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isFinite(value) || value < 0) return null;
  return value;
}

export function computeIngredientCost(
  weightGrams: number,
  pricePerKg?: number | null
): number | null {
  const cleanPrice = sanitizePricePerKg(pricePerKg);
  if (cleanPrice === null) return null;
  const cleanWeight = sanitizeWeight(weightGrams);
  return (cleanWeight / 1000) * cleanPrice;
}

export function computeCostPerUnit(
  totalCost: number | null,
  yieldUnits?: number | null
): number | null {
  if (
    totalCost === null ||
    !Number.isFinite(totalCost) ||
    yieldUnits === null ||
    yieldUnits === undefined ||
    !Number.isFinite(yieldUnits) ||
    yieldUnits <= 0
  ) {
    return null;
  }
  return totalCost / yieldUnits;
}

export function sanitizeWeight(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return value;
}

export function computeFormulaSummary(
  ingredients: FormulaIngredientInput[],
  scaleFactor = 1,
  options?: FormulaComputationOptions
): FormulaSummary {
  const safeScale =
    Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;

  const percentageBaseMode = normalizePercentageBaseMode(
    options?.percentageBaseMode ?? DEFAULT_PERCENTAGE_BASE_MODE
  );
  const showHydrationSetting =
    typeof options?.showHydration === "boolean" ? options.showHydration : null;
  const prefermentGroups = normalizePrefermentGroups(options?.prefermentGroups);
  const prefermentGroupSet = new Set(prefermentGroups);

  const normalized = ingredients.map((item, index) => {
    const weightGrams = sanitizeWeight(item.weightGrams);
    const groupName = normalizeGroupName(item.groupName);
    const groupKey = getIngredientGroupKey(groupName);
    const explicitType = normalizeIngredientType(item.ingredientType);
    const isPreferment =
      explicitType === "preferment" ||
      (explicitType === null && Boolean(item.isPreferment));
    const isInPrefermentGroup =
      groupKey !== "__ungrouped__" && prefermentGroupSet.has(groupKey);
    // An ingredient marked as preferment contributes flour via decomposition only (anti-double-count)
    const isBaseFlour = isPreferment ? false : Boolean(item.isBaseFlour);

    const explicitHydrationPct = sanitizeHydrationContributionPct(
      item.hydrationContributionPct
    );
    const effectiveHydrationContributionPct = isPreferment
      ? 0
      : explicitType === "flour" || explicitType === "salt" || explicitType === "yeast"
        ? (explicitHydrationPct ?? 0)
        : explicitHydrationPct !== null
          ? explicitHydrationPct
          : detectDefaultHydrationPct(item.name);

    const effectiveWaterGrams = isPreferment
      ? 0
      : (weightGrams * effectiveHydrationContributionPct) / 100;

    const explicitIsSalt =
      typeof item.isSalt === "boolean" ? item.isSalt : null;
    const effectiveIsSalt = isPreferment
      ? false
      : explicitType !== null
        ? explicitType === "salt"
        : explicitIsSalt !== null
          ? explicitIsSalt
          : detectDefaultIsSalt(item.name);

    const effectiveIngredientType: IngredientType = isPreferment
      ? "preferment"
      : explicitType !== null
        ? explicitType
        : effectiveIsSalt
          ? "salt"
          : isBaseFlour
            ? "flour"
            : isObviousWaterName(item.name) ||
                effectiveHydrationContributionPct > 0
              ? "liquid"
              : "other";

    const isBaseEligible =
      !isPreferment &&
      (percentageBaseMode === "custom_base"
        ? effectiveIngredientType !== "liquid" &&
          effectiveIngredientType !== "salt" &&
          effectiveIngredientType !== "yeast"
        : effectiveIngredientType === "flour" || isBaseFlour);

    const isKnownLiquidWithoutHydration =
      !isPreferment &&
      effectiveHydrationContributionPct === 0 &&
      (effectiveIngredientType === "liquid" ||
        effectiveIngredientType === "dairy" ||
        effectiveIngredientType === "egg" ||
        isKnownLiquidHintName(item.name));

    const basicConcept = matchBasicConcept(item.name);
    const isKnownZeroBasic =
      basicConcept !== null && basicConcept.hydrationPct === 0;
    const isHydrationUndefined =
      !isPreferment &&
      item.name.trim().length > 0 &&
      explicitHydrationPct === null &&
      effectiveIngredientType !== "flour" &&
      effectiveIngredientType !== "salt" &&
      effectiveIngredientType !== "yeast" &&
      !isObviousWaterName(item.name) &&
      !isKnownZeroBasic;

    const prefermentBreakdown = decomposePrefermentIngredient(
      weightGrams,
      {
        isPreferment,
        prefermentType: item.prefermentType,
        prefermentHydrationPct: item.prefermentHydrationPct,
        prefermentFlourGrams: item.prefermentFlourGrams,
        prefermentWaterGrams: item.prefermentWaterGrams,
      },
      safeScale
    );

    return {
      ...item,
      weightGrams,
      pricePerKg: sanitizePricePerKg(item.pricePerKg),
      groupName,
      ingredientType: explicitType,
      effectiveIngredientType,
      isBaseEligible,
      isKnownLiquidWithoutHydration,
      isHydrationUndefined,
      isBaseFlour,
      isPreferment,
      prefermentType: normalizePrefermentType(item.prefermentType),
      prefermentHydrationPct: sanitizeNonNegativeNumber(
        item.prefermentHydrationPct
      ),
      prefermentFlourGrams: sanitizeNonNegativeNumber(
        item.prefermentFlourGrams
      ),
      prefermentWaterGrams: sanitizeNonNegativeNumber(
        item.prefermentWaterGrams
      ),
      hydrationContributionPct: explicitHydrationPct,
      isSalt: explicitIsSalt,
      effectiveHydrationContributionPct,
      effectiveWaterGrams,
      scaledEffectiveWaterGrams: effectiveWaterGrams * safeScale,
      effectiveIsSalt,
      isInPrefermentGroup,
      prefermentBreakdown,
      sortOrder: item.sortOrder ?? index,
    };
  });

  let finalDoughFlourGrams = 0;
  let prefermentFlourGrams = 0;
  let finalDoughWaterGrams = 0;
  let prefermentWaterGrams = 0;
  let totalSaltGrams = 0;
  let totalWeightGrams = 0;
  let hasPreferment = false;

  for (const item of normalized) {
    totalWeightGrams += item.weightGrams;

    if (item.isPreferment && item.prefermentBreakdown) {
      hasPreferment = true;
      prefermentFlourGrams += item.prefermentBreakdown.flourGrams;
      prefermentWaterGrams += item.prefermentBreakdown.waterGrams;
      continue;
    }

    if (item.effectiveIsSalt) {
      totalSaltGrams += item.weightGrams;
    }

    if (item.isInPrefermentGroup) {
      hasPreferment = true;
      if (item.isBaseFlour) {
        prefermentFlourGrams += item.weightGrams;
      }
      if (item.effectiveWaterGrams > 0) {
        prefermentWaterGrams += item.effectiveWaterGrams;
      }
    } else {
      if (item.isBaseFlour) {
        finalDoughFlourGrams += item.weightGrams;
      }
      if (item.effectiveWaterGrams > 0) {
        finalDoughWaterGrams += item.effectiveWaterGrams;
      }
    }
  }

  const totalFlourGrams = finalDoughFlourGrams + prefermentFlourGrams;
  const totalWaterGrams = finalDoughWaterGrams + prefermentWaterGrams;

  const totalBaseFlourGrams = totalFlourGrams;
  const hasBaseFlour = totalBaseFlourGrams > 0;

  const baseWeightGrams =
    percentageBaseMode === "total_weight"
      ? totalWeightGrams
      : totalFlourGrams;
  const hasValidBase = baseWeightGrams > 0;

  const finalDoughHydrationPct =
    finalDoughFlourGrams > 0 && finalDoughWaterGrams > 0
      ? (finalDoughWaterGrams / finalDoughFlourGrams) * 100
      : null;

  const totalHydrationPct =
    totalFlourGrams > 0 && totalWaterGrams > 0
      ? (totalWaterGrams / totalFlourGrams) * 100
      : null;

  const prefermentFlourPct =
    hasPreferment && totalFlourGrams > 0 && prefermentFlourGrams > 0
      ? (prefermentFlourGrams / totalFlourGrams) * 100
      : null;

  const saltFinalDoughPct =
    finalDoughFlourGrams > 0 && totalSaltGrams > 0
      ? (totalSaltGrams / finalDoughFlourGrams) * 100
      : null;

  const saltTotalFlourPct =
    totalFlourGrams > 0 && totalSaltGrams > 0
      ? (totalSaltGrams / totalFlourGrams) * 100
      : null;

  const shouldShowHydration =
    showHydrationSetting === false
      ? false
      : showHydrationSetting === true
        ? totalFlourGrams > 0
        : percentageBaseMode === "total_flour" &&
          totalFlourGrams > 0 &&
          (totalWaterGrams > 0 || hasPreferment);

  // Resolve effective flour & water price/kg in the formula so preferment cost derives from composition
  let baseFlourPricedWeight = 0;
  let baseFlourPricedCost = 0;
  let anyFlourPricedWeight = 0;
  let anyFlourPricedCost = 0;
  let waterPricedWeight = 0;
  let waterPricedCost = 0;

  for (const item of normalized) {
    if (item.isPreferment || item.pricePerKg === null || item.weightGrams <= 0) {
      continue;
    }
    const isFlourItem =
      item.effectiveIngredientType === "flour" || item.isBaseFlour;
    if (isFlourItem) {
      anyFlourPricedWeight += item.weightGrams;
      anyFlourPricedCost += (item.weightGrams / 1000) * item.pricePerKg;
      if (item.isBaseFlour) {
        baseFlourPricedWeight += item.weightGrams;
        baseFlourPricedCost += (item.weightGrams / 1000) * item.pricePerKg;
      }
    }
    const isWaterItem =
      item.effectiveIngredientType === "liquid" &&
      (isObviousWaterName(item.name) ||
        item.effectiveHydrationContributionPct === 100);
    if (isWaterItem) {
      waterPricedWeight += item.weightGrams;
      waterPricedCost += (item.weightGrams / 1000) * item.pricePerKg;
    }
  }

  const effectiveFlourPricePerKg =
    baseFlourPricedWeight > 0
      ? (baseFlourPricedCost / baseFlourPricedWeight) * 1000
      : anyFlourPricedWeight > 0
        ? (anyFlourPricedCost / anyFlourPricedWeight) * 1000
        : null;

  const effectiveWaterPricePerKg =
    waterPricedWeight > 0
      ? (waterPricedCost / waterPricedWeight) * 1000
      : null;

  let pricedIngredientsCount = 0;
  let totalCostSum = 0;
  let scaledTotalCostSum = 0;

  const computed: ComputedIngredient[] = normalized.map((item) => {
    const bakersPct = hasValidBase
      ? (item.weightGrams / baseWeightGrams) * 100
      : null;
    const massPct =
      totalWeightGrams > 0 ? (item.weightGrams / totalWeightGrams) * 100 : null;

    const scaledWeightGrams = item.weightGrams * safeScale;
    let cost: number | null = null;
    let scaledCost: number | null = null;
    let effectivePricePerKg = item.pricePerKg;
    let effectivePriceSource: IngredientPriceSource | null =
      item.priceSource ?? null;
    let prefermentCostDetails: PrefermentCostDetails | null = null;

    if (item.isPreferment && item.prefermentBreakdown) {
      const legacyManualPricePerKg = item.pricePerKg;
      const b = item.prefermentBreakdown;
      const flourCost =
        effectiveFlourPricePerKg !== null
          ? (b.flourGrams / 1000) * effectiveFlourPricePerKg
          : 0;
      const waterCost =
        effectiveWaterPricePerKg !== null
          ? (b.waterGrams / 1000) * effectiveWaterPricePerKg
          : 0;
      const hasDerivedCost =
        effectiveFlourPricePerKg !== null || effectiveWaterPricePerKg !== null;

      prefermentCostDetails = {
        flourGrams: b.flourGrams,
        scaledFlourGrams: b.scaledFlourGrams,
        flourPricePerKg: effectiveFlourPricePerKg,
        flourCost,
        scaledFlourCost: flourCost * safeScale,
        waterGrams: b.waterGrams,
        scaledWaterGrams: b.scaledWaterGrams,
        waterPricePerKg: effectiveWaterPricePerKg,
        waterCost,
        scaledWaterCost: waterCost * safeScale,
        waterWithoutPrice: effectiveWaterPricePerKg === null,
        legacyManualPricePerKg,
      };

      if (hasDerivedCost) {
        cost = flourCost + waterCost;
        scaledCost = cost * safeScale;
        effectivePricePerKg =
          item.weightGrams > 0 ? (cost / item.weightGrams) * 1000 : null;
        effectivePriceSource = "derived";
      } else {
        cost = null;
        scaledCost = null;
        effectivePricePerKg = null;
        effectivePriceSource = null;
      }
    } else {
      cost = computeIngredientCost(item.weightGrams, item.pricePerKg);
      scaledCost = computeIngredientCost(scaledWeightGrams, item.pricePerKg);
    }

    if (cost !== null && scaledCost !== null) {
      pricedIngredientsCount += 1;
      totalCostSum += cost;
      scaledTotalCostSum += scaledCost;
    }

    const isSingleBase100 =
      item.isBaseFlour &&
      bakersPct !== null &&
      Math.abs(bakersPct - 100) < 0.05;

    return {
      ...item,
      pricePerKg: effectivePricePerKg,
      isPriceOverride: item.isPreferment
        ? false
        : Boolean(item.isPriceOverride),
      priceSource: effectivePriceSource,
      catalogPricePerKg: item.isPreferment
        ? null
        : sanitizePricePerKg(item.catalogPricePerKg),
      prefermentCostDetails,
      scaledWeightGrams,
      bakersPct,
      massPct,
      isSingleBase100,
      cost,
      scaledCost,
    };
  });

  const hasPricing = pricedIngredientsCount > 0;
  const hasCompletePricing =
    normalized.length > 0 && pricedIngredientsCount === normalized.length;

  const groupMap = new Map<
    string,
    {
      key: string;
      name: string | null;
      ingredients: ComputedIngredient[];
      subtotalWeightGrams: number;
      scaledSubtotalWeightGrams: number;
      subtotalCostSum: number;
      scaledSubtotalCostSum: number;
      hasPricing: boolean;
      isPrefermentGroup: boolean;
      prefermentFlourGrams: number;
      prefermentWaterGrams: number;
    }
  >();

  for (const item of computed) {
    const key = getIngredientGroupKey(item.groupName);
    let bucket = groupMap.get(key);
    if (!bucket) {
      bucket = {
        key,
        name: item.groupName,
        ingredients: [],
        subtotalWeightGrams: 0,
        scaledSubtotalWeightGrams: 0,
        subtotalCostSum: 0,
        scaledSubtotalCostSum: 0,
        hasPricing: false,
        isPrefermentGroup: key !== "__ungrouped__" && prefermentGroupSet.has(key),
        prefermentFlourGrams: 0,
        prefermentWaterGrams: 0,
      };
      groupMap.set(key, bucket);
    }

    bucket.ingredients.push(item);
    bucket.subtotalWeightGrams += item.weightGrams;
    bucket.scaledSubtotalWeightGrams += item.scaledWeightGrams;

    if (bucket.isPrefermentGroup) {
      if (item.isPreferment && item.prefermentBreakdown) {
        bucket.prefermentFlourGrams += item.prefermentBreakdown.flourGrams;
        bucket.prefermentWaterGrams += item.prefermentBreakdown.waterGrams;
      } else {
        if (item.isBaseFlour) {
          bucket.prefermentFlourGrams += item.weightGrams;
        }
        if (item.effectiveWaterGrams > 0) {
          bucket.prefermentWaterGrams += item.effectiveWaterGrams;
        }
      }
    }

    if (item.cost !== null && item.scaledCost !== null) {
      bucket.hasPricing = true;
      bucket.subtotalCostSum += item.cost;
      bucket.scaledSubtotalCostSum += item.scaledCost;
    }
  }

  const groups: FormulaIngredientGroupSummary[] = Array.from(
    groupMap.values()
  ).map((bucket) => ({
    key: bucket.key,
    name: bucket.name,
    ingredients: bucket.ingredients,
    subtotalWeightGrams: bucket.subtotalWeightGrams,
    scaledSubtotalWeightGrams: bucket.scaledSubtotalWeightGrams,
    subtotalBakersPct: hasValidBase
      ? (bucket.subtotalWeightGrams / baseWeightGrams) * 100
      : null,
    subtotalMassPct:
      totalWeightGrams > 0
        ? (bucket.subtotalWeightGrams / totalWeightGrams) * 100
        : null,
    subtotalCost: bucket.hasPricing ? bucket.subtotalCostSum : null,
    scaledSubtotalCost: bucket.hasPricing ? bucket.scaledSubtotalCostSum : null,
    hasPricing: bucket.hasPricing,
    isPrefermentGroup: bucket.isPrefermentGroup,
    prefermentFlourGrams: bucket.prefermentFlourGrams,
    scaledPrefermentFlourGrams: bucket.prefermentFlourGrams * safeScale,
    prefermentWaterGrams: bucket.prefermentWaterGrams,
    scaledPrefermentWaterGrams: bucket.prefermentWaterGrams * safeScale,
    prefermentHydrationPct:
      bucket.isPrefermentGroup &&
      bucket.prefermentFlourGrams > 0 &&
      bucket.prefermentWaterGrams > 0
        ? (bucket.prefermentWaterGrams / bucket.prefermentFlourGrams) * 100
        : null,
    prefermentPffPct:
      bucket.isPrefermentGroup &&
      totalFlourGrams > 0 &&
      bucket.prefermentFlourGrams > 0
        ? (bucket.prefermentFlourGrams / totalFlourGrams) * 100
        : null,
  }));

  const hasGroups = computed.some((item) => item.groupName !== null);

  const hydrationAudit: HydrationAuditEntry[] = [];
  const flourAudit: FlourAuditEntry[] = [];
  const saltAudit: SaltAuditEntry[] = [];

  for (const item of computed) {
    if (item.isPreferment && item.prefermentBreakdown) {
      if (item.prefermentBreakdown.waterGrams > 0) {
        hydrationAudit.push({
          name: item.name,
          weightGrams: item.weightGrams,
          scaledWeightGrams: item.scaledWeightGrams,
          hydrationPct: item.prefermentBreakdown.hydrationPct,
          waterGrams: item.prefermentBreakdown.waterGrams,
          scaledWaterGrams: item.prefermentBreakdown.scaledWaterGrams,
          isPreferment: true,
          isFinalDough: false,
        });
      }
      if (item.prefermentBreakdown.flourGrams > 0) {
        flourAudit.push({
          name: item.name,
          weightGrams: item.weightGrams,
          scaledWeightGrams: item.scaledWeightGrams,
          flourGrams: item.prefermentBreakdown.flourGrams,
          scaledFlourGrams: item.prefermentBreakdown.scaledFlourGrams,
          isPreferment: true,
          pctOfTotalFlour:
            totalFlourGrams > 0
              ? (item.prefermentBreakdown.flourGrams / totalFlourGrams) * 100
              : null,
        });
      }
      continue;
    }

    if (item.effectiveWaterGrams > 0) {
      hydrationAudit.push({
        name: item.name,
        weightGrams: item.weightGrams,
        scaledWeightGrams: item.scaledWeightGrams,
        hydrationPct: item.effectiveHydrationContributionPct,
        waterGrams: item.effectiveWaterGrams,
        scaledWaterGrams: item.scaledEffectiveWaterGrams,
        isPreferment: item.isInPrefermentGroup,
        isFinalDough: !item.isInPrefermentGroup,
      });
    }

    if (item.isBaseFlour && item.weightGrams > 0) {
      flourAudit.push({
        name: item.name,
        weightGrams: item.weightGrams,
        scaledWeightGrams: item.scaledWeightGrams,
        flourGrams: item.weightGrams,
        scaledFlourGrams: item.scaledWeightGrams,
        isPreferment: item.isInPrefermentGroup,
        pctOfTotalFlour:
          totalFlourGrams > 0 ? (item.weightGrams / totalFlourGrams) * 100 : null,
      });
    }

    if (item.effectiveIsSalt && item.weightGrams > 0) {
      saltAudit.push({
        name: item.name,
        weightGrams: item.weightGrams,
        scaledWeightGrams: item.scaledWeightGrams,
        pctOfTotalFlour:
          totalFlourGrams > 0 ? (item.weightGrams / totalFlourGrams) * 100 : null,
      });
    }
  }

  return {
    percentageBaseMode,
    showHydrationSetting,
    shouldShowHydration,
    prefermentGroups,
    totalWeightGrams,
    scaledTotalWeightGrams: totalWeightGrams * safeScale,
    totalBaseFlourGrams,
    scaledBaseFlourGrams: totalBaseFlourGrams * safeScale,
    baseWeightGrams,
    scaledBaseWeightGrams: baseWeightGrams * safeScale,
    hasBaseFlour,
    hasValidBase,
    finalDoughFlourGrams,
    scaledFinalDoughFlourGrams: finalDoughFlourGrams * safeScale,
    prefermentFlourGrams,
    scaledPrefermentFlourGrams: prefermentFlourGrams * safeScale,
    totalFlourGrams,
    scaledTotalFlourGrams: totalFlourGrams * safeScale,
    finalDoughWaterGrams,
    scaledFinalDoughWaterGrams: finalDoughWaterGrams * safeScale,
    prefermentWaterGrams,
    scaledPrefermentWaterGrams: prefermentWaterGrams * safeScale,
    totalWaterGrams,
    scaledTotalWaterGrams: totalWaterGrams * safeScale,
    finalDoughHydrationPct,
    totalHydrationPct,
    prefermentFlourPct,
    totalSaltGrams,
    scaledTotalSaltGrams: totalSaltGrams * safeScale,
    saltFinalDoughPct,
    saltTotalFlourPct,
    hasPreferment,
    scaleFactor: safeScale,
    totalCost: hasPricing ? totalCostSum : null,
    scaledTotalCost: hasPricing ? scaledTotalCostSum : null,
    pricedIngredientsCount,
    hasPricing,
    hasCompletePricing,
    hasGroups,
    groups,
    ingredients: computed,
    hydrationAudit,
    flourAudit,
    saltAudit,
    undefinedHydrationItems: computed.filter((item) => item.isHydrationUndefined),
  };
}

export function scaleFactorFromTargetWeight(
  currentTotalGrams: number,
  targetTotalGrams: number
): number {
  if (
    !Number.isFinite(currentTotalGrams) ||
    currentTotalGrams <= 0 ||
    !Number.isFinite(targetTotalGrams) ||
    targetTotalGrams <= 0
  ) {
    return 1;
  }
  return targetTotalGrams / currentTotalGrams;
}

export function scaleFactorFromTargetUnits(
  baseUnits: number,
  targetUnits: number
): number {
  if (
    !Number.isFinite(baseUnits) ||
    baseUnits <= 0 ||
    !Number.isFinite(targetUnits) ||
    targetUnits <= 0
  ) {
    return 1;
  }
  return targetUnits / baseUnits;
}

export interface YieldConsistencyResult {
  hasBothValues: boolean;
  yieldUnits: number | null;
  yieldUnitWeightGrams: number | null;
  expectedTotalGrams: number | null;
  actualTotalGrams: number;
  deltaGrams: number | null;
  suggestedUnitWeightGrams: number | null;
  isDivergent: boolean;
}

/**
 * Checks whether manual yield (`yieldUnits × yieldUnitWeightGrams`) matches
 * the formula's total dough weight. Never mutates user values; returns a
 * non-blocking divergence summary and an optional suggested unit weight.
 */
export function computeYieldConsistency(
  yieldInfo: FormulaYield | null | undefined,
  totalWeightGrams: number,
  toleranceGrams = 1
): YieldConsistencyResult {
  const actualTotalGrams = sanitizeWeight(totalWeightGrams);
  const units =
    typeof yieldInfo?.yieldUnits === "number" &&
    Number.isFinite(yieldInfo.yieldUnits) &&
    yieldInfo.yieldUnits > 0
      ? yieldInfo.yieldUnits
      : null;
  const unitWeight =
    typeof yieldInfo?.yieldUnitWeightGrams === "number" &&
    Number.isFinite(yieldInfo.yieldUnitWeightGrams) &&
    yieldInfo.yieldUnitWeightGrams > 0
      ? yieldInfo.yieldUnitWeightGrams
      : null;

  if (units === null || unitWeight === null || actualTotalGrams <= 0) {
    return {
      hasBothValues: false,
      yieldUnits: units,
      yieldUnitWeightGrams: unitWeight,
      expectedTotalGrams: null,
      actualTotalGrams,
      deltaGrams: null,
      suggestedUnitWeightGrams:
        units !== null && actualTotalGrams > 0
          ? actualTotalGrams / units
          : null,
      isDivergent: false,
    };
  }

  const expectedTotalGrams = units * unitWeight;
  const deltaGrams = actualTotalGrams - expectedTotalGrams;
  const isDivergent = Math.abs(deltaGrams) > toleranceGrams;

  return {
    hasBothValues: true,
    yieldUnits: units,
    yieldUnitWeightGrams: unitWeight,
    expectedTotalGrams,
    actualTotalGrams,
    deltaGrams,
    suggestedUnitWeightGrams: actualTotalGrams / units,
    isDivergent,
  };
}

export function hasYieldInfo(yieldInfo?: FormulaYield | null): boolean {
  if (!yieldInfo) return false;
  const hasUnits =
    typeof yieldInfo.yieldUnits === "number" &&
    Number.isFinite(yieldInfo.yieldUnits) &&
    yieldInfo.yieldUnits > 0;
  const hasUnitWeight =
    typeof yieldInfo.yieldUnitWeightGrams === "number" &&
    Number.isFinite(yieldInfo.yieldUnitWeightGrams) &&
    yieldInfo.yieldUnitWeightGrams > 0;
  const hasPanSize =
    typeof yieldInfo.yieldPanSize === "string" &&
    yieldInfo.yieldPanSize.trim().length > 0;
  return hasUnits || hasUnitWeight || hasPanSize;
}

export function formatNumberPt(
  value: number,
  minimumFractionDigits = 0,
  maximumFractionDigits = 1
): string {
  if (!Number.isFinite(value)) return "0";
  const normalized = Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value;
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(normalized);
}

export function formatMultiplier(
  factor: number,
  locale = DEFAULT_LOCALE
): string {
  if (!Number.isFinite(factor) || factor <= 0) return "1x";
  return `${formatNumber(factor, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
    locale,
    useGrouping: true,
  })}x`;
}

export function formatYieldUnits(
  units: number,
  locale = DEFAULT_LOCALE
): string {
  const isPt = locale.toLowerCase().startsWith("pt");
  if (!Number.isFinite(units) || units <= 0) {
    return isPt ? "0 unidades" : "0 units";
  }
  const roundedInt = Math.round(units);
  const isNearInt = Math.abs(units - roundedInt) < 0.05;
  const displayValue = isNearInt ? roundedInt : Number(units.toFixed(1));
  const formatted = formatNumber(displayValue, {
    minimumFractionDigits: 0,
    maximumFractionDigits: isNearInt ? 0 : 1,
    locale,
    useGrouping: true,
  });
  const isSingular = Math.abs(displayValue - 1) < 0.001;
  const label = isPt
    ? isSingular
      ? "unidade"
      : "unidades"
    : isSingular
      ? "unit"
      : "units";
  return `${formatted} ${label}`;
}

export function formatYieldSummary(
  yieldInfo?: FormulaYield | null,
  scaleFactor = 1,
  locale = DEFAULT_LOCALE
): string | null {
  if (!yieldInfo) return null;
  const safeScale =
    Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;
  const isPt = locale.toLowerCase().startsWith("pt");
  const perUnitSuffix = isPt ? "/un" : "/ea";
  const parts: string[] = [];

  if (
    typeof yieldInfo.yieldUnits === "number" &&
    Number.isFinite(yieldInfo.yieldUnits) &&
    yieldInfo.yieldUnits > 0
  ) {
    parts.push(formatYieldUnits(yieldInfo.yieldUnits * safeScale, locale));
  }

  if (
    typeof yieldInfo.yieldUnitWeightGrams === "number" &&
    Number.isFinite(yieldInfo.yieldUnitWeightGrams) &&
    yieldInfo.yieldUnitWeightGrams > 0
  ) {
    parts.push(
      `${formatGrams(yieldInfo.yieldUnitWeightGrams, { locale })}${perUnitSuffix}`
    );
  }

  if (
    typeof yieldInfo.yieldPanSize === "string" &&
    yieldInfo.yieldPanSize.trim().length > 0
  ) {
    parts.push(yieldInfo.yieldPanSize.trim());
  }

  return parts.length > 0 ? parts.join(" · ") : null;
}

export function formatNumber(
  value: number,
  options?: {
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
    locale?: string;
    useGrouping?: boolean;
  }
): string {
  if (!Number.isFinite(value)) return "0";
  const normalized = Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value;
  const locale = options?.locale ?? DEFAULT_LOCALE;
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: options?.minimumFractionDigits ?? 0,
    maximumFractionDigits: options?.maximumFractionDigits ?? 1,
    useGrouping: options?.useGrouping ?? true,
  }).format(normalized);
}

export function formatGrams(
  grams: number,
  options?: { preferKg?: boolean; locale?: string }
): string {
  if (!Number.isFinite(grams)) return "0 g";
  const locale = options?.locale ?? DEFAULT_LOCALE;
  const preferKg = options?.preferKg ?? true;
  const absGrams = Math.abs(grams);
  const roundedInt = Math.round(grams);

  if (preferKg && (absGrams >= 1000 || Math.abs(roundedInt) >= 1000)) {
    const kg = grams / 1000;
    const maxDecimals = Math.abs(kg) >= 10 ? 2 : 3;
    const formattedKg = formatNumber(kg, {
      minimumFractionDigits: 0,
      maximumFractionDigits: maxDecimals,
      locale,
      useGrouping: true,
    });
    return `${formattedKg} kg`;
  }

  if (Math.abs(grams - roundedInt) < 0.05) {
    return `${formatNumber(roundedInt, {
      maximumFractionDigits: 0,
      locale,
      useGrouping: true,
    })} g`;
  }
  if (absGrams < 1 && grams !== 0) {
    return `${formatNumber(Number(grams.toFixed(2)), {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
      locale,
      useGrouping: true,
    })} g`;
  }
  return `${formatNumber(Number(grams.toFixed(1)), {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
    locale,
    useGrouping: true,
  })} g`;
}

export function formatPct(
  pct: number | null,
  locale = DEFAULT_LOCALE
): string {
  if (pct === null || !Number.isFinite(pct)) return "—";
  const formatted = formatNumber(pct, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    locale,
    useGrouping: true,
  });
  return `${formatted}%`;
}

export function formatDelta(
  value: number | null,
  unit: "g" | "%",
  locale = DEFAULT_LOCALE
): string {
  if (value === null || !Number.isFinite(value)) return "—";
  if (Math.abs(value) < 0.05) {
    return unit === "g" ? "0 g" : formatPct(0, locale);
  }
  const sign = value > 0 ? "+" : "-";
  if (unit === "g") {
    return `${sign}${formatGrams(Math.abs(value), { locale })}`;
  }
  return `${sign}${formatPct(Math.abs(value), locale)}`;
}

export function formatCurrency(
  amount: number | null | undefined,
  currency?: string | null,
  locale = DEFAULT_LOCALE
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return "—";
  }
  const meta = getCurrencyMeta(currency);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: meta.code,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatCurrencyDelta(
  delta: number | null | undefined,
  currency?: string | null,
  locale = DEFAULT_LOCALE
): string {
  if (delta === null || delta === undefined || !Number.isFinite(delta)) {
    return "—";
  }
  if (Math.abs(delta) < 0.005) {
    return formatCurrency(0, currency, locale);
  }
  const sign = delta > 0 ? "+" : "-";
  return `${sign}${formatCurrency(Math.abs(delta), currency, locale)}`;
}
