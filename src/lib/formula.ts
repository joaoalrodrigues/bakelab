import { getCurrencyMeta } from "./constants";

export interface FormulaYield {
  yieldUnits?: number | null;
  yieldUnitWeightGrams?: number | null;
  yieldPanSize?: string | null;
}

export type IngredientPriceSource = "catalog" | "override" | "manual";

export interface FormulaIngredientInput {
  id?: string;
  name: string;
  weightGrams: number;
  pricePerKg?: number | null;
  isPriceOverride?: boolean;
  priceSource?: IngredientPriceSource | null;
  catalogPricePerKg?: number | null;
  groupName?: string | null;
  isBaseFlour: boolean;
  sortOrder?: number;
}

export function normalizeIngredientName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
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

export interface ComputedIngredient extends FormulaIngredientInput {
  pricePerKg: number | null;
  groupName: string | null;
  scaledWeightGrams: number;
  bakersPct: number | null;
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
  subtotalCost: number | null;
  scaledSubtotalCost: number | null;
  hasPricing: boolean;
}

export interface FormulaSummary {
  totalWeightGrams: number;
  scaledTotalWeightGrams: number;
  totalBaseFlourGrams: number;
  scaledBaseFlourGrams: number;
  hasBaseFlour: boolean;
  scaleFactor: number;
  totalCost: number | null;
  scaledTotalCost: number | null;
  pricedIngredientsCount: number;
  hasPricing: boolean;
  hasCompletePricing: boolean;
  hasGroups: boolean;
  groups: FormulaIngredientGroupSummary[];
  ingredients: ComputedIngredient[];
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
  scaleFactor = 1
): FormulaSummary {
  const safeScale =
    Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;

  const normalized = ingredients.map((item, index) => ({
    ...item,
    weightGrams: sanitizeWeight(item.weightGrams),
    pricePerKg: sanitizePricePerKg(item.pricePerKg),
    groupName: normalizeGroupName(item.groupName),
    sortOrder: item.sortOrder ?? index,
  }));

  const totalBaseFlourGrams = normalized.reduce(
    (sum, item) => (item.isBaseFlour ? sum + item.weightGrams : sum),
    0
  );

  const totalWeightGrams = normalized.reduce(
    (sum, item) => sum + item.weightGrams,
    0
  );

  const hasBaseFlour = totalBaseFlourGrams > 0;

  let pricedIngredientsCount = 0;
  let totalCostSum = 0;
  let scaledTotalCostSum = 0;

  const computed: ComputedIngredient[] = normalized.map((item) => {
    const bakersPct = hasBaseFlour
      ? (item.weightGrams / totalBaseFlourGrams) * 100
      : null;

    const scaledWeightGrams = item.weightGrams * safeScale;
    const cost = computeIngredientCost(item.weightGrams, item.pricePerKg);
    const scaledCost = computeIngredientCost(scaledWeightGrams, item.pricePerKg);

    if (cost !== null && scaledCost !== null) {
      pricedIngredientsCount += 1;
      totalCostSum += cost;
      scaledTotalCostSum += scaledCost;
    }

    return {
      ...item,
      isPriceOverride: Boolean(item.isPriceOverride),
      priceSource: item.priceSource ?? null,
      catalogPricePerKg: sanitizePricePerKg(item.catalogPricePerKg),
      scaledWeightGrams,
      bakersPct,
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
      };
      groupMap.set(key, bucket);
    }

    bucket.ingredients.push(item);
    bucket.subtotalWeightGrams += item.weightGrams;
    bucket.scaledSubtotalWeightGrams += item.scaledWeightGrams;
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
    subtotalBakersPct: hasBaseFlour
      ? (bucket.subtotalWeightGrams / totalBaseFlourGrams) * 100
      : null,
    subtotalCost: bucket.hasPricing ? bucket.subtotalCostSum : null,
    scaledSubtotalCost: bucket.hasPricing ? bucket.scaledSubtotalCostSum : null,
    hasPricing: bucket.hasPricing,
  }));

  const hasGroups = computed.some((item) => item.groupName !== null);

  return {
    totalWeightGrams,
    scaledTotalWeightGrams: totalWeightGrams * safeScale,
    totalBaseFlourGrams,
    scaledBaseFlourGrams: totalBaseFlourGrams * safeScale,
    hasBaseFlour,
    scaleFactor: safeScale,
    totalCost: hasPricing ? totalCostSum : null,
    scaledTotalCost: hasPricing ? scaledTotalCostSum : null,
    pricedIngredientsCount,
    hasPricing,
    hasCompletePricing,
    hasGroups,
    groups,
    ingredients: computed,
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

export function formatYieldUnits(units: number): string {
  if (!Number.isFinite(units) || units <= 0) return "0 unidades";
  const roundedInt = Math.round(units);
  const displayValue =
    Math.abs(units - roundedInt) < 0.05
      ? roundedInt
      : Number(units.toFixed(1));
  const label = Math.abs(displayValue - 1) < 0.001 ? "unidade" : "unidades";
  return `${displayValue} ${label}`;
}

export function formatYieldSummary(
  yieldInfo?: FormulaYield | null,
  scaleFactor = 1
): string | null {
  if (!yieldInfo) return null;
  const safeScale =
    Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;
  const parts: string[] = [];

  if (
    typeof yieldInfo.yieldUnits === "number" &&
    Number.isFinite(yieldInfo.yieldUnits) &&
    yieldInfo.yieldUnits > 0
  ) {
    parts.push(formatYieldUnits(yieldInfo.yieldUnits * safeScale));
  }

  if (
    typeof yieldInfo.yieldUnitWeightGrams === "number" &&
    Number.isFinite(yieldInfo.yieldUnitWeightGrams) &&
    yieldInfo.yieldUnitWeightGrams > 0
  ) {
    parts.push(`${formatGrams(yieldInfo.yieldUnitWeightGrams)}/un`);
  }

  if (
    typeof yieldInfo.yieldPanSize === "string" &&
    yieldInfo.yieldPanSize.trim().length > 0
  ) {
    parts.push(yieldInfo.yieldPanSize.trim());
  }

  return parts.length > 0 ? parts.join(" · ") : null;
}

export function formatGrams(grams: number): string {
  if (!Number.isFinite(grams)) return "0 g";
  const roundedInt = Math.round(grams);
  if (Math.abs(grams - roundedInt) < 0.05) {
    return `${roundedInt} g`;
  }
  if (Math.abs(grams) < 1 && grams !== 0) {
    return `${Number(grams.toFixed(2))} g`;
  }
  return `${Number(grams.toFixed(1))} g`;
}

export function formatPct(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return "—";
  return `${pct.toFixed(1)}%`;
}

export function formatDelta(value: number | null, unit: "g" | "%"): string {
  if (value === null || !Number.isFinite(value)) return "—";
  if (Math.abs(value) < 0.05) return `0 ${unit === "g" ? "g" : "%"}`.trim();
  const sign = value > 0 ? "+" : "";
  if (unit === "g") {
    const roundedInt = Math.round(value);
    if (Math.abs(value - roundedInt) < 0.05) {
      return `${sign}${roundedInt} g`;
    }
    return `${sign}${Number(value.toFixed(1))} g`;
  }
  return `${sign}${value.toFixed(1)}%`;
}

export function formatCurrency(
  amount: number | null | undefined,
  currency?: string | null
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return "—";
  }
  const meta = getCurrencyMeta(currency);
  return new Intl.NumberFormat(meta.locale, {
    style: "currency",
    currency: meta.code,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatCurrencyDelta(
  delta: number | null | undefined,
  currency?: string | null
): string {
  if (delta === null || delta === undefined || !Number.isFinite(delta)) {
    return "—";
  }
  if (Math.abs(delta) < 0.005) {
    return formatCurrency(0, currency);
  }
  const sign = delta > 0 ? "+" : "-";
  return `${sign}${formatCurrency(Math.abs(delta), currency)}`;
}
