import {
  DEFAULT_CURRENCY,
  DEFAULT_LOCALE,
  normalizeCurrency,
  normalizeIngredientType,
  normalizePercentageBaseMode,
  normalizePrefermentType,
  type CurrencyCode,
  type IngredientType,
  type PercentageBaseMode,
  type PrefermentType,
} from "./constants";
import {
  computeFormulaSummary,
  normalizeIngredientName,
  normalizePrefermentGroups,
  scaleFactorFromTargetUnits,
  type FormulaIngredientInput,
} from "./formula";
import { isObviousWaterName } from "./ingredient-defaults";

export type ProductionPlanMode = "separate_preferments" | "decompose_to_raw";

export interface PlannerRecipeSource {
  id: string;
  title: string;
  category: string;
  currentVersionNumber: number;
  yieldUnits: number | null;
  yieldUnitWeightGrams: number | null;
  yieldPanSize: string | null;
  percentageBaseMode: PercentageBaseMode;
  showHydration: boolean | null;
  prefermentGroups: string[];
  ingredients: Array<FormulaIngredientInput & { id?: string }>;
}

export interface PlannerItemInput {
  id?: string;
  recipeId: string;
  versionNumber?: number | null;
  scaleFactor?: number | null;
  targetUnits?: number | null;
  sortOrder?: number;
  recipe: PlannerRecipeSource;
}

export interface SavedProductionPlanItem {
  id: string;
  recipeId: string;
  versionNumber: number | null;
  scaleFactor: number;
  targetUnits: number | null;
  sortOrder: number;
}

export interface SavedProductionPlan {
  id: string;
  name: string;
  scheduledFor: string | null;
  notes: string | null;
  checkedKeys: string[];
  items: SavedProductionPlanItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ConsolidatedRecipeBreakdown {
  recipeId: string;
  title: string;
  category: string;
  versionNumber: number;
  scaleFactor: number;
  targetUnits: number | null;
  yieldUnits: number | null;
  effectiveUnits: number | null;
  totalWeightGrams: number;
  estimatedCost: number | null;
  hasPricing: boolean;
  hasCompletePricing: boolean;
  hasPreferment: boolean;
}

export interface ConsolidatedIngredientSource {
  recipeId: string;
  recipeTitle: string;
  weightGrams: number;
  fromPreferment?: boolean;
}

export interface ConsolidatedIngredientItem {
  key: string;
  name: string;
  normalizedName: string;
  ingredientType: IngredientType;
  totalWeightGrams: number;
  estimatedCost: number | null;
  hasPricing: boolean;
  hasCompletePricing: boolean;
  sources: ConsolidatedIngredientSource[];
}

export interface ConsolidatedPrefermentSubIngredient {
  name: string;
  weightGrams: number;
}

export interface ConsolidatedPrefermentItem {
  key: string;
  name: string;
  normalizedName: string;
  prefermentType: PrefermentType | null;
  totalWeightGrams: number;
  flourGrams: number;
  waterGrams: number;
  otherGrams: number;
  hydrationPct: number | null;
  estimatedCost: number | null;
  hasPricing: boolean;
  subIngredients: ConsolidatedPrefermentSubIngredient[];
  sources: ConsolidatedIngredientSource[];
}

export interface ConsolidateProductionPlanOptions {
  mode: ProductionPlanMode;
  locale?: string;
  currency?: CurrencyCode | string;
}

export interface ConsolidatedProductionPlan {
  mode: ProductionPlanMode;
  recipes: ConsolidatedRecipeBreakdown[];
  preferments: ConsolidatedPrefermentItem[];
  ingredients: ConsolidatedIngredientItem[];
  totalRecipes: number;
  totalUnits: number | null;
  totalWeightGrams: number;
  totalEstimatedCost: number | null;
  hasPricing: boolean;
  hasCompletePricing: boolean;
  hasPreferments: boolean;
}

export function buildIngredientChecklistKey(normalizedName: string): string {
  return `ing:${normalizedName}`;
}

export function buildPrefermentChecklistKey(normalizedName: string): string {
  return `pref:${normalizedName}`;
}

export function resolveItemScaleFactor(item: {
  scaleFactor?: number | null;
  targetUnits?: number | null;
  recipe: Pick<PlannerRecipeSource, "yieldUnits">;
}): number {
  const baseUnits = item.recipe.yieldUnits;
  if (
    typeof item.targetUnits === "number" &&
    Number.isFinite(item.targetUnits) &&
    item.targetUnits > 0 &&
    typeof baseUnits === "number" &&
    Number.isFinite(baseUnits) &&
    baseUnits > 0
  ) {
    return scaleFactorFromTargetUnits(baseUnits, item.targetUnits);
  }

  if (
    typeof item.scaleFactor === "number" &&
    Number.isFinite(item.scaleFactor) &&
    item.scaleFactor > 0
  ) {
    return item.scaleFactor;
  }

  return 1;
}

function isPtLocale(locale?: string): boolean {
  return (locale ?? DEFAULT_LOCALE).toLowerCase().startsWith("pt");
}

function pickBetterIngredientType(
  current: IngredientType,
  candidate: IngredientType
): IngredientType {
  if (current === "other" && candidate !== "other") return candidate;
  return current;
}

export function consolidateProductionPlan(
  items: PlannerItemInput[],
  options: ConsolidateProductionPlanOptions
): ConsolidatedProductionPlan {
  const mode: ProductionPlanMode =
    options.mode === "decompose_to_raw"
      ? "decompose_to_raw"
      : "separate_preferments";
  const pt = isPtLocale(options.locale);

  const ingredientBuckets = new Map<
    string,
    {
      key: string;
      name: string;
      normalizedName: string;
      ingredientType: IngredientType;
      totalWeightGrams: number;
      estimatedCostSum: number;
      pricedCount: number;
      totalCount: number;
      sources: ConsolidatedIngredientSource[];
    }
  >();

  const prefermentBuckets = new Map<
    string,
    {
      key: string;
      name: string;
      normalizedName: string;
      prefermentType: PrefermentType | null;
      totalWeightGrams: number;
      flourGrams: number;
      waterGrams: number;
      otherGrams: number;
      estimatedCostSum: number;
      hasPricing: boolean;
      subIngredients: Map<string, { name: string; weightGrams: number }>;
      sources: ConsolidatedIngredientSource[];
    }
  >();

  const addIngredientContribution = (params: {
    name: string;
    ingredientType: IngredientType;
    weightGrams: number;
    cost: number | null;
    recipeId: string;
    recipeTitle: string;
    fromPreferment?: boolean;
  }) => {
    if (!Number.isFinite(params.weightGrams) || params.weightGrams <= 0) {
      return;
    }
    const normalizedName = normalizeIngredientName(params.name);
    if (!normalizedName) return;

    const existing = ingredientBuckets.get(normalizedName);
    if (!existing) {
      ingredientBuckets.set(normalizedName, {
        key: buildIngredientChecklistKey(normalizedName),
        name: params.name.trim(),
        normalizedName,
        ingredientType: params.ingredientType,
        totalWeightGrams: params.weightGrams,
        estimatedCostSum: params.cost !== null ? params.cost : 0,
        pricedCount: params.cost !== null ? 1 : 0,
        totalCount: 1,
        sources: [
          {
            recipeId: params.recipeId,
            recipeTitle: params.recipeTitle,
            weightGrams: params.weightGrams,
            ...(params.fromPreferment ? { fromPreferment: true } : {}),
          },
        ],
      });
      return;
    }

    existing.ingredientType = pickBetterIngredientType(
      existing.ingredientType,
      params.ingredientType
    );
    existing.totalWeightGrams += params.weightGrams;
    existing.totalCount += 1;
    if (params.cost !== null) {
      existing.estimatedCostSum += params.cost;
      existing.pricedCount += 1;
    }

    const existingSource = existing.sources.find(
      (s) =>
        s.recipeId === params.recipeId &&
        Boolean(s.fromPreferment) === Boolean(params.fromPreferment)
    );
    if (existingSource) {
      existingSource.weightGrams += params.weightGrams;
    } else {
      existing.sources.push({
        recipeId: params.recipeId,
        recipeTitle: params.recipeTitle,
        weightGrams: params.weightGrams,
        ...(params.fromPreferment ? { fromPreferment: true } : {}),
      });
    }
  };

  const addPrefermentContribution = (params: {
    name: string;
    prefermentType: PrefermentType | null;
    weightGrams: number;
    flourGrams: number;
    waterGrams: number;
    otherGrams: number;
    cost: number | null;
    recipeId: string;
    recipeTitle: string;
    subIngredients?: Array<{ name: string; weightGrams: number }>;
  }) => {
    if (!Number.isFinite(params.weightGrams) || params.weightGrams <= 0) {
      return;
    }
    const normalizedName = normalizeIngredientName(params.name);
    if (!normalizedName) return;

    let bucket = prefermentBuckets.get(normalizedName);
    if (!bucket) {
      bucket = {
        key: buildPrefermentChecklistKey(normalizedName),
        name: params.name.trim(),
        normalizedName,
        prefermentType: params.prefermentType,
        totalWeightGrams: 0,
        flourGrams: 0,
        waterGrams: 0,
        otherGrams: 0,
        estimatedCostSum: 0,
        hasPricing: false,
        subIngredients: new Map(),
        sources: [],
      };
      prefermentBuckets.set(normalizedName, bucket);
    }

    if (!bucket.prefermentType && params.prefermentType) {
      bucket.prefermentType = params.prefermentType;
    }
    bucket.totalWeightGrams += params.weightGrams;
    bucket.flourGrams += params.flourGrams;
    bucket.waterGrams += params.waterGrams;
    bucket.otherGrams += params.otherGrams;
    if (params.cost !== null) {
      bucket.estimatedCostSum += params.cost;
      bucket.hasPricing = true;
    }

    if (params.subIngredients) {
      for (const sub of params.subIngredients) {
        const subKey = normalizeIngredientName(sub.name);
        if (!subKey || sub.weightGrams <= 0) continue;
        const prev = bucket.subIngredients.get(subKey);
        if (prev) {
          prev.weightGrams += sub.weightGrams;
        } else {
          bucket.subIngredients.set(subKey, {
            name: sub.name.trim(),
            weightGrams: sub.weightGrams,
          });
        }
      }
    }

    const existingSource = bucket.sources.find(
      (s) => s.recipeId === params.recipeId
    );
    if (existingSource) {
      existingSource.weightGrams += params.weightGrams;
    } else {
      bucket.sources.push({
        recipeId: params.recipeId,
        recipeTitle: params.recipeTitle,
        weightGrams: params.weightGrams,
      });
    }
  };

  const recipes: ConsolidatedRecipeBreakdown[] = [];
  let totalWeightGrams = 0;
  let totalEstimatedCostSum = 0;
  let recipesWithPricing = 0;
  let recipesWithCompletePricing = 0;
  let totalUnitsSum = 0;
  let hasAnyUnits = false;

  for (const item of items) {
    const scaleFactor = resolveItemScaleFactor(item);
    const summary = computeFormulaSummary(item.recipe.ingredients, scaleFactor, {
      percentageBaseMode: normalizePercentageBaseMode(
        item.recipe.percentageBaseMode
      ),
      showHydration: item.recipe.showHydration,
      prefermentGroups: normalizePrefermentGroups(item.recipe.prefermentGroups),
    });

    const effectiveUnits =
      typeof item.recipe.yieldUnits === "number" && item.recipe.yieldUnits > 0
        ? item.recipe.yieldUnits * scaleFactor
        : typeof item.targetUnits === "number" && item.targetUnits > 0
          ? item.targetUnits
          : null;

    if (effectiveUnits !== null) {
      hasAnyUnits = true;
      totalUnitsSum += effectiveUnits;
    }

    totalWeightGrams += summary.scaledTotalWeightGrams;
    if (summary.scaledTotalCost !== null) {
      totalEstimatedCostSum += summary.scaledTotalCost;
      recipesWithPricing += 1;
    }
    if (summary.hasCompletePricing) {
      recipesWithCompletePricing += 1;
    }

    recipes.push({
      recipeId: item.recipe.id,
      title: item.recipe.title,
      category: item.recipe.category,
      versionNumber: item.versionNumber ?? item.recipe.currentVersionNumber,
      scaleFactor,
      targetUnits:
        typeof item.targetUnits === "number" && item.targetUnits > 0
          ? item.targetUnits
          : null,
      yieldUnits: item.recipe.yieldUnits,
      effectiveUnits,
      totalWeightGrams: summary.scaledTotalWeightGrams,
      estimatedCost: summary.scaledTotalCost,
      hasPricing: summary.hasPricing,
      hasCompletePricing: summary.hasCompletePricing,
      hasPreferment: summary.hasPreferment,
    });

    // Identify recipe's base flours and water targets for decomposing single-row preferments
    const baseFlours = summary.ingredients.filter(
      (ing) => !ing.isPreferment && ing.isBaseFlour && ing.scaledWeightGrams > 0
    );
    const anyFlours =
      baseFlours.length > 0
        ? baseFlours
        : summary.ingredients.filter(
            (ing) =>
              !ing.isPreferment &&
              ing.effectiveIngredientType === "flour" &&
              ing.scaledWeightGrams > 0
          );
    const totalFlourTargetWeight = anyFlours.reduce(
      (acc, ing) => acc + ing.scaledWeightGrams,
      0
    );

    const waterTarget = summary.ingredients.find(
      (ing) =>
        !ing.isPreferment &&
        ing.effectiveIngredientType === "liquid" &&
        (isObviousWaterName(ing.name) ||
          ing.effectiveHydrationContributionPct === 100)
    );

    // Handle preferment groups first (groups marked in prefermentGroups)
    for (const group of summary.groups) {
      if (!group.isPrefermentGroup) continue;
      const groupName =
        group.name ?? (pt ? "Pré-fermento" : "Preferment");
      const subIngredients = group.ingredients.map((ing) => ({
        name: ing.name,
        weightGrams: ing.scaledWeightGrams,
      }));
      const otherGrams = Math.max(
        0,
        group.scaledSubtotalWeightGrams -
          group.scaledPrefermentFlourGrams -
          group.scaledPrefermentWaterGrams
      );

      addPrefermentContribution({
        name: groupName,
        prefermentType: normalizePrefermentType(groupName),
        weightGrams: group.scaledSubtotalWeightGrams,
        flourGrams: group.scaledPrefermentFlourGrams,
        waterGrams: group.scaledPrefermentWaterGrams,
        otherGrams,
        cost: group.scaledSubtotalCost,
        recipeId: item.recipe.id,
        recipeTitle: item.recipe.title,
        subIngredients,
      });
    }

    for (const ing of summary.ingredients) {
      // Single-row preferment ingredient
      if (ing.isPreferment && ing.prefermentBreakdown) {
        const b = ing.prefermentBreakdown;
        const details = ing.prefermentCostDetails;

        addPrefermentContribution({
          name: ing.name,
          prefermentType: ing.prefermentType,
          weightGrams: ing.scaledWeightGrams,
          flourGrams: b.scaledFlourGrams,
          waterGrams: b.scaledWaterGrams,
          otherGrams: b.scaledOtherGrams,
          cost: ing.scaledCost,
          recipeId: item.recipe.id,
          recipeTitle: item.recipe.title,
        });

        if (mode === "decompose_to_raw") {
          // Fold preferment flour proportionally into the recipe's flour(s), or generic flour
          if (b.scaledFlourGrams > 0) {
            if (anyFlours.length > 0 && totalFlourTargetWeight > 0) {
              for (const flourIng of anyFlours) {
                const share = flourIng.scaledWeightGrams / totalFlourTargetWeight;
                const portionGrams = b.scaledFlourGrams * share;
                const portionCost =
                  flourIng.pricePerKg !== null
                    ? (portionGrams / 1000) * flourIng.pricePerKg
                    : details && details.flourPricePerKg !== null
                      ? (portionGrams / 1000) * details.flourPricePerKg
                      : null;

                addIngredientContribution({
                  name: flourIng.name,
                  ingredientType: "flour",
                  weightGrams: portionGrams,
                  cost: portionCost,
                  recipeId: item.recipe.id,
                  recipeTitle: item.recipe.title,
                  fromPreferment: true,
                });
              }
            } else {
              addIngredientContribution({
                name: pt ? "Farinha (pré-fermento)" : "Flour (preferment)",
                ingredientType: "flour",
                weightGrams: b.scaledFlourGrams,
                cost:
                  details && details.flourPricePerKg !== null
                    ? details.scaledFlourCost
                    : null,
                recipeId: item.recipe.id,
                recipeTitle: item.recipe.title,
                fromPreferment: true,
              });
            }
          }

          // Fold preferment water into recipe's water ingredient, or generic Water/Água
          if (b.scaledWaterGrams > 0) {
            const waterName = waterTarget
              ? waterTarget.name
              : pt
                ? "Água"
                : "Water";
            const waterCost =
              waterTarget && waterTarget.pricePerKg !== null
                ? (b.scaledWaterGrams / 1000) * waterTarget.pricePerKg
                : details && details.waterPricePerKg !== null
                  ? details.scaledWaterCost
                  : null;

            addIngredientContribution({
              name: waterName,
              ingredientType: "liquid",
              weightGrams: b.scaledWaterGrams,
              cost: waterCost,
              recipeId: item.recipe.id,
              recipeTitle: item.recipe.title,
              fromPreferment: true,
            });
          }

          // Fold any remaining non-flour/non-water preferment mass
          if (b.scaledOtherGrams > 0.05) {
            addIngredientContribution({
              name: ing.name,
              ingredientType: "preferment",
              weightGrams: b.scaledOtherGrams,
              cost: null,
              recipeId: item.recipe.id,
              recipeTitle: item.recipe.title,
              fromPreferment: true,
            });
          }
        }
        continue;
      }

      // Ingredients inside a preferment group:
      // In separate_preferments mode they are listed in `preferments`;
      // in decompose_to_raw mode they are folded into the raw shopping list.
      if (ing.isInPrefermentGroup && mode === "separate_preferments") {
        continue;
      }

      addIngredientContribution({
        name: ing.name,
        ingredientType:
          normalizeIngredientType(ing.effectiveIngredientType) ?? "other",
        weightGrams: ing.scaledWeightGrams,
        cost: ing.scaledCost,
        recipeId: item.recipe.id,
        recipeTitle: item.recipe.title,
        fromPreferment: ing.isInPrefermentGroup ? true : undefined,
      });
    }
  }

  const preferments: ConsolidatedPrefermentItem[] = Array.from(
    prefermentBuckets.values()
  )
    .map((bucket) => ({
      key: bucket.key,
      name: bucket.name,
      normalizedName: bucket.normalizedName,
      prefermentType: bucket.prefermentType,
      totalWeightGrams: bucket.totalWeightGrams,
      flourGrams: bucket.flourGrams,
      waterGrams: bucket.waterGrams,
      otherGrams: bucket.otherGrams,
      hydrationPct:
        bucket.flourGrams > 0
          ? (bucket.waterGrams / bucket.flourGrams) * 100
          : null,
      estimatedCost: bucket.hasPricing ? bucket.estimatedCostSum : null,
      hasPricing: bucket.hasPricing,
      subIngredients: Array.from(bucket.subIngredients.values()).sort(
        (a, b) => b.weightGrams - a.weightGrams
      ),
      sources: bucket.sources,
    }))
    .sort((a, b) => {
      const diff = b.totalWeightGrams - a.totalWeightGrams;
      if (Math.abs(diff) > 0.01) return diff;
      return a.normalizedName.localeCompare(b.normalizedName);
    });

  const ingredients: ConsolidatedIngredientItem[] = Array.from(
    ingredientBuckets.values()
  )
    .map((bucket) => ({
      key: bucket.key,
      name: bucket.name,
      normalizedName: bucket.normalizedName,
      ingredientType: bucket.ingredientType,
      totalWeightGrams: bucket.totalWeightGrams,
      estimatedCost: bucket.pricedCount > 0 ? bucket.estimatedCostSum : null,
      hasPricing: bucket.pricedCount > 0,
      hasCompletePricing:
        bucket.totalCount > 0 && bucket.pricedCount === bucket.totalCount,
      sources: bucket.sources,
    }))
    .sort((a, b) => {
      const diff = b.totalWeightGrams - a.totalWeightGrams;
      if (Math.abs(diff) > 0.01) return diff;
      return a.normalizedName.localeCompare(b.normalizedName);
    });

  const hasPricing = recipesWithPricing > 0;
  const hasCompletePricing =
    recipes.length > 0 && recipesWithCompletePricing === recipes.length;

  return {
    mode,
    recipes,
    preferments,
    ingredients,
    totalRecipes: recipes.length,
    totalUnits: hasAnyUnits ? totalUnitsSum : null,
    totalWeightGrams,
    totalEstimatedCost: hasPricing ? totalEstimatedCostSum : null,
    hasPricing,
    hasCompletePricing,
    hasPreferments: preferments.length > 0,
  };
}

function escapeCsvCell(value: string, delimiter: string): string {
  const needsQuotes =
    value.includes(delimiter) ||
    value.includes('"') ||
    value.includes("\n") ||
    value.includes("\r");
  if (!needsQuotes) return value;
  return `"${value.replace(/"/g, '""')}"`;
}

function formatCsvNumber(
  value: number,
  decimals: number,
  pt: boolean
): string {
  const fixed = value.toFixed(decimals);
  return pt ? fixed.replace(".", ",") : fixed;
}

export interface BuildProductionPlanCsvOptions {
  planName?: string;
  locale?: string;
  currency?: CurrencyCode | string;
  checkedKeys?: ReadonlySet<string> | string[];
}

/**
 * Generates a UTF-8 BOM CSV string for the consolidated shopping list.
 * Uses `;` for Portuguese locales (Excel pt-BR friendly) and `,` for English.
 */
export interface PlannerChecklistStats {
  totalItems: number;
  checkedItems: number;
  pendingItems: number;
  pendingPreferments: number;
  pendingIngredients: number;
  progressPct: number;
}

export function computePlannerChecklistStats(
  consolidated: Pick<ConsolidatedProductionPlan, "preferments" | "ingredients">,
  mode: ProductionPlanMode,
  checkedKeys: Iterable<string>
): PlannerChecklistStats {
  const checkedSet =
    checkedKeys instanceof Set ? checkedKeys : new Set(checkedKeys);
  const activePreferments =
    mode === "separate_preferments" ? consolidated.preferments : [];
  let checkedPreferments = 0;
  for (const p of activePreferments) {
    if (checkedSet.has(p.key)) checkedPreferments += 1;
  }
  let checkedIngredients = 0;
  for (const ing of consolidated.ingredients) {
    if (checkedSet.has(ing.key)) checkedIngredients += 1;
  }
  const totalItems = activePreferments.length + consolidated.ingredients.length;
  const checkedItems = checkedPreferments + checkedIngredients;
  const pendingPreferments = activePreferments.length - checkedPreferments;
  const pendingIngredients = consolidated.ingredients.length - checkedIngredients;
  const pendingItems = pendingPreferments + pendingIngredients;
  const progressPct =
    totalItems > 0 ? Math.round((checkedItems / totalItems) * 100) : 0;

  return {
    totalItems,
    checkedItems,
    pendingItems,
    pendingPreferments,
    pendingIngredients,
    progressPct,
  };
}

export function buildProductionPlanCsv(
  consolidated: ConsolidatedProductionPlan,
  options?: BuildProductionPlanCsvOptions
): string {
  const pt = isPtLocale(options?.locale);
  const delimiter = pt ? ";" : ",";
  const currency = normalizeCurrency(options?.currency ?? DEFAULT_CURRENCY);
  const checkedSet =
    options?.checkedKeys instanceof Set
      ? options.checkedKeys
      : new Set(options?.checkedKeys ?? []);

  const row = (cells: string[]) =>
    cells.map((cell) => escapeCsvCell(cell, delimiter)).join(delimiter);

  const lines: string[] = [];

  if (options?.planName?.trim()) {
    lines.push(
      row([pt ? "Plano" : "Plan", options.planName.trim()])
    );
  }

  lines.push(
    row(
      pt
        ? [
            "Seção",
            "Item",
            "Peso (g)",
            "Peso (kg)",
            `Custo estimado (${currency})`,
            "Conferido",
            "Receitas",
          ]
        : [
            "Section",
            "Item",
            "Weight (g)",
            "Weight (kg)",
            `Estimated Cost (${currency})`,
            "Checked",
            "Recipes",
          ]
    )
  );

  if (
    consolidated.mode === "separate_preferments" &&
    consolidated.preferments.length > 0
  ) {
    for (const pref of consolidated.preferments) {
      const checked = checkedSet.has(pref.key);
      const recipesLabel = pref.sources
        .map((s) => s.recipeTitle)
        .join(" / ");
      lines.push(
        row([
          pt ? "Pré-fermento" : "Preferment",
          pref.name,
          formatCsvNumber(pref.totalWeightGrams, 1, pt),
          formatCsvNumber(pref.totalWeightGrams / 1000, 3, pt),
          pref.estimatedCost !== null
            ? formatCsvNumber(pref.estimatedCost, 2, pt)
            : "",
          checked ? (pt ? "Sim" : "Yes") : pt ? "Não" : "No",
          recipesLabel,
        ])
      );
    }
  }

  for (const ing of consolidated.ingredients) {
    const checked = checkedSet.has(ing.key);
    const recipesLabel = Array.from(
      new Set(ing.sources.map((s) => s.recipeTitle))
    ).join(" / ");
    lines.push(
      row([
        pt ? "Ingrediente" : "Ingredient",
        ing.name,
        formatCsvNumber(ing.totalWeightGrams, 1, pt),
        formatCsvNumber(ing.totalWeightGrams / 1000, 3, pt),
        ing.estimatedCost !== null
          ? formatCsvNumber(ing.estimatedCost, 2, pt)
          : "",
        checked ? (pt ? "Sim" : "Yes") : pt ? "Não" : "No",
        recipesLabel,
      ])
    );
  }

  lines.push(
    row([
      pt ? "Total" : "Total",
      pt
        ? `${consolidated.totalRecipes} receita(s)`
        : `${consolidated.totalRecipes} recipe(s)`,
      formatCsvNumber(consolidated.totalWeightGrams, 1, pt),
      formatCsvNumber(consolidated.totalWeightGrams / 1000, 3, pt),
      consolidated.totalEstimatedCost !== null
        ? formatCsvNumber(consolidated.totalEstimatedCost, 2, pt)
        : "",
      "",
      "",
    ])
  );

  return `\uFEFF${lines.join("\r\n")}`;
}
