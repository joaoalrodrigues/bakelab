import {
  computeFormulaSummary,
  normalizeIngredientName,
  sanitizePricePerKg,
  type FormulaIngredientInput,
} from "./formula";
import {
  applyCatalogPricesToIngredients,
  buildCatalogPriceMap,
} from "./ingredient-catalog";
import {
  computeRecipeEconomics,
  type RecipeEconomicsFields,
} from "./pricing";

export interface PriceImpactRecipeInput {
  id: string;
  title: string;
  currentVersionNumber: number;
  yieldUnits: number | null;
  percentageBaseMode?: string | null;
  showHydration?: boolean | null;
  prefermentGroups?: string[] | null;
  economics?: Partial<RecipeEconomicsFields> | null;
  ingredients: FormulaIngredientInput[];
}

export interface PriceImpactCatalogItem {
  name?: string;
  normalizedName?: string;
  pricePerKg?: number | null;
}

export interface RecipePriceImpactItem {
  recipeId: string;
  recipeTitle: string;
  currentVersionNumber: number;
  yieldUnits: number | null;
  oldIngredientCost: number | null;
  newIngredientCost: number | null;
  oldBatchCost: number | null;
  newBatchCost: number | null;
  batchCostDelta: number | null;
  batchCostDeltaPct: number | null;
  oldUnitCost: number | null;
  newUnitCost: number | null;
  unitCostDelta: number | null;
  oldMarginPct: number | null;
  newMarginPct: number | null;
  targetMarginPct: number | null;
  isBelowTargetMargin: boolean;
  marginDroppedBelowTarget: boolean;
  affectsPreferment: boolean;
}

export interface IngredientPriceImpactPreview {
  ingredientName: string;
  normalizedName: string;
  previousPricePerKg: number | null;
  newPricePerKg: number | null;
  affectedRecipes: RecipePriceImpactItem[];
  marginWarningCount: number;
}

const EPSILON = 1e-9;

/**
 * Pure simulation engine: given an ingredient name and a proposed new price/kg,
 * computes which recipes (using their current version) are impacted, excluding
 * ingredients with `isPriceOverride === true`.
 *
 * Also captures indirect preferment cost changes (when flour or water price
 * changes and `computeFormulaSummary` derives preferment cost from composition).
 *
 * Results are sorted by descending absolute batch cost delta.
 */
export function computeIngredientPriceImpact(params: {
  ingredientName: string;
  newPricePerKg: number | null;
  recipes: PriceImpactRecipeInput[];
  catalogItems: PriceImpactCatalogItem[];
}): IngredientPriceImpactPreview {
  const cleanName = params.ingredientName.trim();
  const normalizedName = normalizeIngredientName(cleanName);
  const cleanNewPrice = sanitizePricePerKg(params.newPricePerKg);

  const oldCatalogMap = buildCatalogPriceMap(params.catalogItems);
  const previousPricePerKg = normalizedName
    ? (oldCatalogMap.get(normalizedName) ?? null)
    : null;

  if (!normalizedName) {
    return {
      ingredientName: cleanName,
      normalizedName: "",
      previousPricePerKg: null,
      newPricePerKg: cleanNewPrice,
      affectedRecipes: [],
      marginWarningCount: 0,
    };
  }

  const newCatalogMap = new Map(oldCatalogMap);
  if (cleanNewPrice !== null) {
    newCatalogMap.set(normalizedName, cleanNewPrice);
  } else {
    newCatalogMap.delete(normalizedName);
  }

  const affectedRecipes: RecipePriceImpactItem[] = [];

  for (const recipe of params.recipes) {
    const usesCatalogIngredient = recipe.ingredients.some(
      (ing) =>
        !ing.isPreferment &&
        !ing.isPriceOverride &&
        normalizeIngredientName(ing.name) === normalizedName
    );

    if (!usesCatalogIngredient) {
      continue;
    }

    const formulaOptions = {
      percentageBaseMode: recipe.percentageBaseMode,
      showHydration: recipe.showHydration,
      prefermentGroups: recipe.prefermentGroups,
    };

    const oldIngredients = applyCatalogPricesToIngredients(
      recipe.ingredients,
      oldCatalogMap,
      "PRO"
    );
    const newIngredients = applyCatalogPricesToIngredients(
      recipe.ingredients,
      newCatalogMap,
      "PRO"
    );

    const oldSummary = computeFormulaSummary(oldIngredients, 1, formulaOptions);
    const newSummary = computeFormulaSummary(newIngredients, 1, formulaOptions);

    const affectsPreferment = newSummary.ingredients.some((newIng, idx) => {
      if (!newIng.isPreferment) return false;
      const oldIng = oldSummary.ingredients[idx];
      if (!oldIng) return false;
      if (oldIng.cost === null && newIng.cost === null) return false;
      if (oldIng.cost === null || newIng.cost === null) return true;
      return Math.abs(newIng.cost - oldIng.cost) > EPSILON;
    });

    const econBase = {
      packagingCostPerBatch: recipe.economics?.packagingCostPerBatch ?? null,
      laborCostPerBatch: recipe.economics?.laborCostPerBatch ?? null,
      overheadPct: recipe.economics?.overheadPct ?? null,
      targetMarginPct: recipe.economics?.targetMarginPct ?? null,
      salePricePerUnit: recipe.economics?.salePricePerUnit ?? null,
      yieldUnits: recipe.yieldUnits,
    };

    const oldEcon = computeRecipeEconomics({
      ...econBase,
      ingredientCostPerBatch: oldSummary.totalCost,
    });
    const newEcon = computeRecipeEconomics({
      ...econBase,
      ingredientCostPerBatch: newSummary.totalCost,
    });

    const oldBatchCost = oldEcon.totalBatchCost;
    const newBatchCost = newEcon.totalBatchCost;

    const batchCostDelta =
      oldBatchCost !== null && newBatchCost !== null
        ? newBatchCost - oldBatchCost
        : null;

    // Skip if there is no actual cost change (e.g. same price submitted)
    const hasCostChange =
      (oldBatchCost === null) !== (newBatchCost === null) ||
      (batchCostDelta !== null && Math.abs(batchCostDelta) > EPSILON);

    if (!hasCostChange) {
      continue;
    }

    const batchCostDeltaPct =
      oldBatchCost !== null && oldBatchCost > 0 && batchCostDelta !== null
        ? (batchCostDelta / oldBatchCost) * 100
        : null;

    const oldUnitCost = oldEcon.unitCost;
    const newUnitCost = newEcon.unitCost;
    const unitCostDelta =
      oldUnitCost !== null && newUnitCost !== null
        ? newUnitCost - oldUnitCost
        : null;

    const oldMarginPct = oldEcon.realMarginPct;
    const newMarginPct = newEcon.realMarginPct;
    const targetMarginPct = newEcon.targetMarginPct;
    const isBelowTargetMargin = newEcon.isBelowTargetMargin;

    const marginDroppedBelowTarget = Boolean(
      isBelowTargetMargin &&
        targetMarginPct !== null &&
        (oldMarginPct === null ||
          oldMarginPct >= targetMarginPct - EPSILON ||
          (newMarginPct !== null && newMarginPct < oldMarginPct - EPSILON))
    );

    affectedRecipes.push({
      recipeId: recipe.id,
      recipeTitle: recipe.title,
      currentVersionNumber: recipe.currentVersionNumber,
      yieldUnits: recipe.yieldUnits,
      oldIngredientCost: oldSummary.totalCost,
      newIngredientCost: newSummary.totalCost,
      oldBatchCost,
      newBatchCost,
      batchCostDelta,
      batchCostDeltaPct,
      oldUnitCost,
      newUnitCost,
      unitCostDelta,
      oldMarginPct,
      newMarginPct,
      targetMarginPct,
      isBelowTargetMargin,
      marginDroppedBelowTarget,
      affectsPreferment,
    });
  }

  affectedRecipes.sort((a, b) => {
    const absA = Math.abs(a.batchCostDelta ?? a.newBatchCost ?? a.oldBatchCost ?? 0);
    const absB = Math.abs(b.batchCostDelta ?? b.newBatchCost ?? b.oldBatchCost ?? 0);
    if (Math.abs(absB - absA) > EPSILON) {
      return absB - absA;
    }
    return a.recipeTitle.localeCompare(b.recipeTitle);
  });

  const marginWarningCount = affectedRecipes.filter(
    (item) => item.marginDroppedBelowTarget
  ).length;

  return {
    ingredientName: cleanName,
    normalizedName,
    previousPricePerKg,
    newPricePerKg: cleanNewPrice,
    affectedRecipes,
    marginWarningCount,
  };
}
