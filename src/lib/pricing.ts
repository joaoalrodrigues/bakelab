export const MAX_OVERHEAD_PCT = 500;
export const MAX_TARGET_MARGIN_PCT = 95;

export interface RecipeEconomicsFields {
  packagingCostPerBatch: number | null;
  laborCostPerBatch: number | null;
  overheadPct: number | null;
  targetMarginPct: number | null;
  salePricePerUnit: number | null;
}

export interface RecipeEconomicsInput {
  ingredientCostPerBatch: number | null;
  packagingCostPerBatch?: number | null;
  laborCostPerBatch?: number | null;
  overheadPct?: number | null;
  targetMarginPct?: number | null;
  salePricePerUnit?: number | null;
  yieldUnits?: number | null;
}

export interface RecipeEconomicsSummary {
  hasIngredientCost: boolean;
  ingredientCostPerBatch: number | null;
  packagingCostPerBatch: number;
  laborCostPerBatch: number;
  overheadPct: number;
  directCostPerBatch: number | null;
  overheadCostPerBatch: number | null;
  totalBatchCost: number | null;
  yieldUnits: number | null;
  unitCost: number | null;
  targetMarginPct: number | null;
  suggestedSalePricePerUnit: number | null;
  equivalentTargetCmvPct: number | null;
  salePricePerUnit: number | null;
  realMarginPct: number | null;
  realCmvPct: number | null;
  markupMultiplier: number | null;
  netProfitPerUnit: number | null;
  netProfitPerBatch: number | null;
  revenuePerBatch: number | null;
  isBelowTargetMargin: boolean;
  isNegativeProfit: boolean;
}

function sanitizeNonNegative(value?: number | null): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isFinite(value) || value < 0) return null;
  return value;
}

function sanitizePositive(value?: number | null): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isFinite(value) || value <= 0) return null;
  return value;
}

function sanitizeTargetMarginPct(value?: number | null): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isFinite(value) || value < 0 || value >= 100) return null;
  return value;
}

/**
 * Pure financial calculation engine for recipe pricing, CMV, margin, markup,
 * and net profit. Handles edge cases safely (null yieldUnits, margin >= 100%,
 * zero costs, negative profit).
 */
export function computeRecipeEconomics(
  input: RecipeEconomicsInput
): RecipeEconomicsSummary {
  const ingredientCostPerBatch = sanitizeNonNegative(
    input.ingredientCostPerBatch
  );
  const hasIngredientCost = ingredientCostPerBatch !== null;

  const packagingCostPerBatch =
    sanitizeNonNegative(input.packagingCostPerBatch) ?? 0;
  const laborCostPerBatch = sanitizeNonNegative(input.laborCostPerBatch) ?? 0;
  const overheadPct = sanitizeNonNegative(input.overheadPct) ?? 0;

  const directCostPerBatch = hasIngredientCost
    ? ingredientCostPerBatch + packagingCostPerBatch + laborCostPerBatch
    : null;

  const overheadCostPerBatch =
    directCostPerBatch !== null
      ? directCostPerBatch * (overheadPct / 100)
      : null;

  const totalBatchCost =
    directCostPerBatch !== null && overheadCostPerBatch !== null
      ? directCostPerBatch + overheadCostPerBatch
      : null;

  const yieldUnits = sanitizePositive(input.yieldUnits);

  const unitCost =
    totalBatchCost !== null && yieldUnits !== null
      ? totalBatchCost / yieldUnits
      : null;

  const targetMarginPct = sanitizeTargetMarginPct(input.targetMarginPct);

  const equivalentTargetCmvPct =
    targetMarginPct !== null ? 100 - targetMarginPct : null;

  const suggestedSalePricePerUnit =
    unitCost !== null && targetMarginPct !== null
      ? unitCost / (1 - targetMarginPct / 100)
      : null;

  const salePricePerUnit = sanitizePositive(input.salePricePerUnit);

  const realMarginPct =
    salePricePerUnit !== null && unitCost !== null
      ? ((salePricePerUnit - unitCost) / salePricePerUnit) * 100
      : null;

  const realCmvPct =
    salePricePerUnit !== null && unitCost !== null
      ? (unitCost / salePricePerUnit) * 100
      : null;

  const markupMultiplier =
    salePricePerUnit !== null && unitCost !== null && unitCost > 0
      ? salePricePerUnit / unitCost
      : null;

  const netProfitPerUnit =
    salePricePerUnit !== null && unitCost !== null
      ? salePricePerUnit - unitCost
      : null;

  const netProfitPerBatch =
    netProfitPerUnit !== null && yieldUnits !== null
      ? netProfitPerUnit * yieldUnits
      : null;

  const revenuePerBatch =
    salePricePerUnit !== null && yieldUnits !== null
      ? salePricePerUnit * yieldUnits
      : null;

  const isBelowTargetMargin =
    realMarginPct !== null &&
    targetMarginPct !== null &&
    realMarginPct < targetMarginPct - 1e-9;

  const isNegativeProfit =
    netProfitPerUnit !== null && netProfitPerUnit < -1e-9;

  return {
    hasIngredientCost,
    ingredientCostPerBatch,
    packagingCostPerBatch,
    laborCostPerBatch,
    overheadPct,
    directCostPerBatch,
    overheadCostPerBatch,
    totalBatchCost,
    yieldUnits,
    unitCost,
    targetMarginPct,
    suggestedSalePricePerUnit,
    equivalentTargetCmvPct,
    salePricePerUnit,
    realMarginPct,
    realCmvPct,
    markupMultiplier,
    netProfitPerUnit,
    netProfitPerBatch,
    revenuePerBatch,
    isBelowTargetMargin,
    isNegativeProfit,
  };
}

export interface EconomicsValidationError {
  field: keyof RecipeEconomicsFields;
  code:
    | "INVALID_NON_NEGATIVE"
    | "OVERHEAD_OUT_OF_RANGE"
    | "TARGET_MARGIN_OUT_OF_RANGE";
}

export function validateRecipeEconomicsFields(
  payload: Partial<RecipeEconomicsFields>
): EconomicsValidationError | null {
  const nonNegativeFields: Array<
    "packagingCostPerBatch" | "laborCostPerBatch" | "salePricePerUnit"
  > = ["packagingCostPerBatch", "laborCostPerBatch", "salePricePerUnit"];

  for (const field of nonNegativeFields) {
    const val = payload[field];
    if (val !== undefined && val !== null) {
      if (!Number.isFinite(val) || val < 0) {
        return { field, code: "INVALID_NON_NEGATIVE" };
      }
    }
  }

  if (payload.overheadPct !== undefined && payload.overheadPct !== null) {
    if (
      !Number.isFinite(payload.overheadPct) ||
      payload.overheadPct < 0 ||
      payload.overheadPct > MAX_OVERHEAD_PCT
    ) {
      return { field: "overheadPct", code: "OVERHEAD_OUT_OF_RANGE" };
    }
  }

  if (
    payload.targetMarginPct !== undefined &&
    payload.targetMarginPct !== null
  ) {
    if (
      !Number.isFinite(payload.targetMarginPct) ||
      payload.targetMarginPct < 0 ||
      payload.targetMarginPct > MAX_TARGET_MARGIN_PCT
    ) {
      return {
        field: "targetMarginPct",
        code: "TARGET_MARGIN_OUT_OF_RANGE",
      };
    }
  }

  return null;
}
