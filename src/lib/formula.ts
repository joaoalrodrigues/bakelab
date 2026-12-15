export interface FormulaYield {
  yieldUnits?: number | null;
  yieldUnitWeightGrams?: number | null;
  yieldPanSize?: string | null;
}

export interface FormulaIngredientInput {
  id?: string;
  name: string;
  weightGrams: number;
  isBaseFlour: boolean;
  sortOrder?: number;
}

export interface ComputedIngredient extends FormulaIngredientInput {
  scaledWeightGrams: number;
  bakersPct: number | null;
}

export interface FormulaSummary {
  totalWeightGrams: number;
  scaledTotalWeightGrams: number;
  totalBaseFlourGrams: number;
  scaledBaseFlourGrams: number;
  hasBaseFlour: boolean;
  scaleFactor: number;
  ingredients: ComputedIngredient[];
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

  const computed: ComputedIngredient[] = normalized.map((item) => {
    const bakersPct = hasBaseFlour
      ? (item.weightGrams / totalBaseFlourGrams) * 100
      : null;

    return {
      ...item,
      scaledWeightGrams: item.weightGrams * safeScale,
      bakersPct,
    };
  });

  return {
    totalWeightGrams,
    scaledTotalWeightGrams: totalWeightGrams * safeScale,
    totalBaseFlourGrams,
    scaledBaseFlourGrams: totalBaseFlourGrams * safeScale,
    hasBaseFlour,
    scaleFactor: safeScale,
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
