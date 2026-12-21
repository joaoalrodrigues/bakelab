import assert from "node:assert/strict";
import {
  computeIngredientPriceImpact,
  type PriceImpactCatalogItem,
  type PriceImpactRecipeInput,
} from "../price-impact";

function assertClose(actual: number | null, expected: number, eps = 1e-6) {
  assert.notEqual(actual, null, `Expected ${expected}, got null`);
  assert.ok(
    Math.abs((actual as number) - expected) <= eps,
    `Expected ${actual} to be within ${eps} of ${expected}`
  );
}

const baseCatalog: PriceImpactCatalogItem[] = [
  { name: "Farinha T65", pricePerKg: 10 },
  { name: "Água", pricePerKg: 0 },
  { name: "Sal", pricePerKg: 5 },
  { name: "Manteiga", pricePerKg: 50 },
];

// 1. Direct impact + sorting by absolute delta + override exclusion
{
  const recipes: PriceImpactRecipeInput[] = [
    {
      id: "r-small",
      title: "Pão Pequeno",
      currentVersionNumber: 1,
      yieldUnits: 2,
      ingredients: [
        { name: "Farinha T65", weightGrams: 500, isBaseFlour: true },
        { name: "Água", weightGrams: 350, isBaseFlour: false },
        { name: "Sal", weightGrams: 10, isBaseFlour: false },
      ],
    },
    {
      id: "r-large",
      title: "Fornada Grande",
      currentVersionNumber: 3,
      yieldUnits: 10,
      ingredients: [
        { name: "  farinha   t65 ", weightGrams: 2000, isBaseFlour: true },
        { name: "Água", weightGrams: 1400, isBaseFlour: false },
        { name: "Sal", weightGrams: 40, isBaseFlour: false },
      ],
    },
    {
      id: "r-override",
      title: "Receita com Preço Sobrescrito",
      currentVersionNumber: 1,
      yieldUnits: 4,
      ingredients: [
        {
          name: "Farinha T65",
          weightGrams: 1000,
          isBaseFlour: true,
          pricePerKg: 15,
          isPriceOverride: true,
        },
        { name: "Água", weightGrams: 700, isBaseFlour: false },
      ],
    },
    {
      id: "r-unrelated",
      title: "Brioche de Manteiga",
      currentVersionNumber: 1,
      yieldUnits: 6,
      ingredients: [
        { name: "Farinha Especial", weightGrams: 500, isBaseFlour: true, pricePerKg: 12 },
        { name: "Manteiga", weightGrams: 200, isBaseFlour: false },
      ],
    },
  ];

  // Increase Farinha T65 from 10 to 15 (+5/kg)
  const impact = computeIngredientPriceImpact({
    ingredientName: "Farinha T65",
    newPricePerKg: 15,
    recipes,
    catalogItems: baseCatalog,
  });

  assert.equal(impact.normalizedName, "farinha t65");
  assert.equal(impact.previousPricePerKg, 10);
  assert.equal(impact.newPricePerKg, 15);
  assert.equal(impact.affectedRecipes.length, 2);

  // Sorted by absolute delta descending: r-large (+10) before r-small (+2.5)
  assert.equal(impact.affectedRecipes[0].recipeId, "r-large");
  assertClose(impact.affectedRecipes[0].batchCostDelta, 10);
  assertClose(impact.affectedRecipes[0].unitCostDelta, 1);
  assert.equal(impact.affectedRecipes[0].affectsPreferment, false);

  assert.equal(impact.affectedRecipes[1].recipeId, "r-small");
  assertClose(impact.affectedRecipes[1].batchCostDelta, 2.5);
  assertClose(impact.affectedRecipes[1].unitCostDelta, 1.25);
}

// 2. Preferment indirect impact (flour price increase also increases derived Levain cost)
{
  const recipes: PriceImpactRecipeInput[] = [
    {
      id: "r-sourdough",
      title: "Sourdough Clássico",
      currentVersionNumber: 2,
      yieldUnits: 2,
      ingredients: [
        { name: "Farinha T65", weightGrams: 800, isBaseFlour: true },
        { name: "Água", weightGrams: 560, isBaseFlour: false },
        {
          name: "Levain",
          weightGrams: 200,
          isBaseFlour: false,
          isPreferment: true,
          prefermentType: "levain",
          prefermentHydrationPct: 100, // 100g flour + 100g water
        },
        { name: "Sal", weightGrams: 18, isBaseFlour: false },
      ],
    },
  ];

  // Farinha T65: 10 -> 20 (+10/kg)
  // Direct flour = 0.8kg * +10 = +8.0
  // Preferment flour = 0.1kg * +10 = +1.0
  // Total delta = +9.0!
  const impact = computeIngredientPriceImpact({
    ingredientName: "Farinha T65",
    newPricePerKg: 20,
    recipes,
    catalogItems: baseCatalog,
  });

  assert.equal(impact.affectedRecipes.length, 1);
  const item = impact.affectedRecipes[0];
  assert.equal(item.recipeId, "r-sourdough");
  assert.equal(item.affectsPreferment, true);
  // Old: 0.8*10 + 0.1*10 + 0.018*5 = 8 + 1 + 0.09 = 9.09
  // New: 0.8*20 + 0.1*20 + 0.018*5 = 16 + 2 + 0.09 = 18.09
  assertClose(item.oldBatchCost, 9.09);
  assertClose(item.newBatchCost, 18.09);
  assertClose(item.batchCostDelta, 9.0);
  assertClose(item.oldUnitCost, 4.545);
  assertClose(item.newUnitCost, 9.045);
}

// 3. Margin warning when real margin drops below targetMarginPct (with packaging/labor/overhead)
{
  const recipes: PriceImpactRecipeInput[] = [
    {
      id: "r-croissant",
      title: "Croissant Folhado",
      currentVersionNumber: 1,
      yieldUnits: 10,
      economics: {
        packagingCostPerBatch: 10,
        laborCostPerBatch: 20,
        overheadPct: 0,
        targetMarginPct: 60,
        salePricePerUnit: 20,
      },
      ingredients: [
        { name: "Farinha T65", weightGrams: 1000, isBaseFlour: true }, // 10
        { name: "Manteiga", weightGrams: 800, isBaseFlour: false }, // 40 -> total ing = 50, total batch = 80, unit = 8
      ],
    },
  ];

  // Before: unitCost = 8, salePrice = 20 => margin = 60% (meets 60% target)
  // After Manteiga 50 -> 75: ing = 10 + 60 = 70, total batch = 100, unitCost = 10 => margin = 50% < 60%
  const impact = computeIngredientPriceImpact({
    ingredientName: "Manteiga",
    newPricePerKg: 75,
    recipes,
    catalogItems: baseCatalog,
  });

  assert.equal(impact.affectedRecipes.length, 1);
  assert.equal(impact.marginWarningCount, 1);
  const item = impact.affectedRecipes[0];
  assertClose(item.oldBatchCost, 80);
  assertClose(item.newBatchCost, 100);
  assertClose(item.batchCostDelta, 20);
  assertClose(item.batchCostDeltaPct, 25);
  assertClose(item.oldMarginPct, 60);
  assertClose(item.newMarginPct, 50);
  assert.equal(item.isBelowTargetMargin, true);
  assert.equal(item.marginDroppedBelowTarget, true);
}

// 4. Price decrease improves margin (does NOT trigger marginDroppedBelowTarget even if still below target)
{
  const recipes: PriceImpactRecipeInput[] = [
    {
      id: "r-decrease",
      title: "Brioche",
      currentVersionNumber: 1,
      yieldUnits: 10,
      economics: {
        targetMarginPct: 70,
        salePricePerUnit: 10,
      },
      ingredients: [
        { name: "Manteiga", weightGrams: 1000, isBaseFlour: false }, // 50 -> unit 5 -> margin 50%
      ],
    },
  ];

  // Manteiga drops from 50 to 40 -> unit 4 -> margin 60% (still < 70%, but improved!)
  const impact = computeIngredientPriceImpact({
    ingredientName: "Manteiga",
    newPricePerKg: 40,
    recipes,
    catalogItems: baseCatalog,
  });

  assert.equal(impact.affectedRecipes.length, 1);
  const item = impact.affectedRecipes[0];
  assertClose(item.batchCostDelta, -10);
  assertClose(item.batchCostDeltaPct, -20);
  assert.equal(item.isBelowTargetMargin, true);
  assert.equal(item.marginDroppedBelowTarget, false);
  assert.equal(impact.marginWarningCount, 0);
}

// 5. Same price produces zero affected recipes
{
  const recipes: PriceImpactRecipeInput[] = [
    {
      id: "r-same",
      title: "Pão",
      currentVersionNumber: 1,
      yieldUnits: 2,
      ingredients: [{ name: "Farinha T65", weightGrams: 500, isBaseFlour: true }],
    },
  ];

  const impact = computeIngredientPriceImpact({
    ingredientName: "Farinha T65",
    newPricePerKg: 10,
    recipes,
    catalogItems: baseCatalog,
  });

  assert.equal(impact.affectedRecipes.length, 0);
}

console.log("price-impact.test.ts: all assertions passed!");
