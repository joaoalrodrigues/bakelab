import {
  normalizeIngredientType,
  type IngredientType,
  type UserPlan,
} from "./constants";
import {
  normalizeIngredientName,
  sanitizeHydrationContributionPct,
  sanitizePricePerKg,
  type FormulaIngredientInput,
  type IngredientPriceSource,
} from "./formula";

export interface CatalogIngredientItem {
  id: string;
  name: string;
  normalizedName: string;
  pricePerKg: number | null;
  ingredientType?: string | null;
  hydrationContributionPct?: number | null;
  updatedAt: string;
}

export function buildCatalogPriceMap(
  items: Array<{
    name?: string;
    normalizedName?: string;
    pricePerKg?: number | null;
  }>
): Map<string, number> {
  const map = new Map<string, number>();
  for (const item of items) {
    const key =
      item.normalizedName?.trim() ||
      (item.name ? normalizeIngredientName(item.name) : "");
    const cleanPrice = sanitizePricePerKg(item.pricePerKg);
    if (key && cleanPrice !== null) {
      map.set(key, cleanPrice);
    }
  }
  return map;
}

export interface CatalogIngredientDefaults {
  ingredientType: IngredientType | null;
  hydrationContributionPct: number | null;
}

export function buildCatalogDefaultsMap(
  items: Array<{
    name?: string;
    normalizedName?: string;
    ingredientType?: string | null;
    hydrationContributionPct?: number | null;
  }>
): Map<string, CatalogIngredientDefaults> {
  const map = new Map<string, CatalogIngredientDefaults>();
  for (const item of items) {
    const key =
      item.normalizedName?.trim() ||
      (item.name ? normalizeIngredientName(item.name) : "");
    if (!key) continue;
    const ingredientType = normalizeIngredientType(item.ingredientType);
    const hydrationContributionPct = sanitizeHydrationContributionPct(
      item.hydrationContributionPct
    );
    if (ingredientType !== null || hydrationContributionPct !== null) {
      map.set(key, { ingredientType, hydrationContributionPct });
    }
  }
  return map;
}

export function resolveIngredientPrice(
  ingredient: {
    name: string;
    pricePerKg?: number | null;
    isPriceOverride?: boolean;
  },
  catalogMap: ReadonlyMap<string, number>,
  ownerPlan: UserPlan
): {
  effectivePricePerKg: number | null;
  priceSource: IngredientPriceSource | null;
  catalogPricePerKg: number | null;
  isPriceOverride: boolean;
} {
  const manualPrice = sanitizePricePerKg(ingredient.pricePerKg);
  const isPriceOverride = Boolean(ingredient.isPriceOverride);

  if (ownerPlan !== "PRO") {
    return {
      effectivePricePerKg: manualPrice,
      priceSource: manualPrice !== null ? "manual" : null,
      catalogPricePerKg: null,
      isPriceOverride: false,
    };
  }

  const normalized = normalizeIngredientName(ingredient.name);
  const matchedCatalog = normalized ? catalogMap.get(normalized) : undefined;
  const catalogPricePerKg =
    matchedCatalog !== undefined ? sanitizePricePerKg(matchedCatalog) : null;

  if (isPriceOverride) {
    return {
      effectivePricePerKg: manualPrice,
      priceSource: "override",
      catalogPricePerKg,
      isPriceOverride: true,
    };
  }

  if (catalogPricePerKg !== null) {
    return {
      effectivePricePerKg: catalogPricePerKg,
      priceSource: "catalog",
      catalogPricePerKg,
      isPriceOverride: false,
    };
  }

  return {
    effectivePricePerKg: manualPrice,
    priceSource: manualPrice !== null ? "manual" : null,
    catalogPricePerKg: null,
    isPriceOverride: false,
  };
}

export function applyCatalogPricesToIngredients<
  T extends FormulaIngredientInput,
>(
  ingredients: T[],
  catalogMap: ReadonlyMap<string, number>,
  ownerPlan: UserPlan
): Array<
  T & {
    pricePerKg: number | null;
    isPriceOverride: boolean;
    priceSource: IngredientPriceSource | null;
    catalogPricePerKg: number | null;
  }
> {
  return ingredients.map((ing) => {
    const resolved = resolveIngredientPrice(ing, catalogMap, ownerPlan);
    return {
      ...ing,
      pricePerKg: resolved.effectivePricePerKg,
      isPriceOverride: resolved.isPriceOverride,
      priceSource: resolved.priceSource,
      catalogPricePerKg: resolved.catalogPricePerKg,
    };
  });
}
