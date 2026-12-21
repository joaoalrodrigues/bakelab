import assert from "node:assert/strict";
import {
  computeRecipeEconomics,
  MAX_OVERHEAD_PCT,
  MAX_TARGET_MARGIN_PCT,
  validateRecipeEconomicsFields,
} from "../pricing";

function assertClose(actual: number | null, expected: number, eps = 1e-6) {
  assert.notEqual(actual, null, `Expected ${expected}, got null`);
  assert.ok(
    Math.abs((actual as number) - expected) <= eps,
    `Expected ${actual} to be within ${eps} of ${expected}`
  );
}

// 1. Standard complete economics calculation
{
  const res = computeRecipeEconomics({
    ingredientCostPerBatch: 40,
    packagingCostPerBatch: 10,
    laborCostPerBatch: 30,
    overheadPct: 25,
    yieldUnits: 10,
    targetMarginPct: 60,
    salePricePerUnit: 25,
  });

  // direct = 40 + 10 + 30 = 80; overhead = 20; total = 100; unit = 10
  assert.equal(res.hasIngredientCost, true);
  assertClose(res.directCostPerBatch, 80);
  assertClose(res.overheadCostPerBatch, 20);
  assertClose(res.totalBatchCost, 100);
  assert.equal(res.yieldUnits, 10);
  assertClose(res.unitCost, 10);

  // targetMargin = 60% => CMV = 40%, suggested price = 10 / 0.4 = 25
  assertClose(res.equivalentTargetCmvPct, 40);
  assertClose(res.suggestedSalePricePerUnit, 25);

  // salePrice = 25 => realMargin = 60%, realCMV = 40%, markup = 2.5x
  assertClose(res.realMarginPct, 60);
  assertClose(res.realCmvPct, 40);
  assertClose(res.markupMultiplier, 2.5);
  assertClose(res.netProfitPerUnit, 15);
  assertClose(res.netProfitPerBatch, 150);
  assertClose(res.revenuePerBatch, 250);
  assert.equal(res.isBelowTargetMargin, false);
  assert.equal(res.isNegativeProfit, false);
}

// 2. Null ingredientCostPerBatch yields null derived costs
{
  const res = computeRecipeEconomics({
    ingredientCostPerBatch: null,
    packagingCostPerBatch: 5,
    laborCostPerBatch: 10,
    overheadPct: 10,
    yieldUnits: 4,
    targetMarginPct: 50,
    salePricePerUnit: 20,
  });

  assert.equal(res.hasIngredientCost, false);
  assert.equal(res.directCostPerBatch, null);
  assert.equal(res.overheadCostPerBatch, null);
  assert.equal(res.totalBatchCost, null);
  assert.equal(res.unitCost, null);
  assert.equal(res.suggestedSalePricePerUnit, null);
  assert.equal(res.realMarginPct, null);
  assert.equal(res.realCmvPct, null);
  assert.equal(res.markupMultiplier, null);
  assert.equal(res.netProfitPerUnit, null);
  assert.equal(res.netProfitPerBatch, null);
  // Revenue can still be computed from salePrice * yieldUnits
  assertClose(res.revenuePerBatch, 80);
  assert.equal(res.isBelowTargetMargin, false);
  assert.equal(res.isNegativeProfit, false);
}

// 3. Null, zero, or negative yieldUnits handled safely
for (const badYield of [null, undefined, 0, -5, Number.NaN]) {
  const res = computeRecipeEconomics({
    ingredientCostPerBatch: 50,
    yieldUnits: badYield,
    targetMarginPct: 50,
    salePricePerUnit: 20,
  });

  assert.equal(res.yieldUnits, null);
  assertClose(res.totalBatchCost, 50);
  assert.equal(res.unitCost, null);
  assert.equal(res.suggestedSalePricePerUnit, null);
  assert.equal(res.realMarginPct, null);
  assert.equal(res.realCmvPct, null);
  assert.equal(res.markupMultiplier, null);
  assert.equal(res.netProfitPerUnit, null);
  assert.equal(res.netProfitPerBatch, null);
  assert.equal(res.revenuePerBatch, null);
}

// 4. Target margin >= 100% or < 0% is ignored safely (no division by zero or negative price)
for (const badMargin of [100, 120, -10, Number.POSITIVE_INFINITY]) {
  const res = computeRecipeEconomics({
    ingredientCostPerBatch: 40,
    yieldUnits: 4,
    targetMarginPct: badMargin,
    salePricePerUnit: 20,
  });

  assert.equal(res.targetMarginPct, null);
  assert.equal(res.suggestedSalePricePerUnit, null);
  assert.equal(res.equivalentTargetCmvPct, null);
  assert.equal(res.isBelowTargetMargin, false);
  assertClose(res.realMarginPct, 50);
}

// 5. Negative profit (sale price below unit cost)
{
  const res = computeRecipeEconomics({
    ingredientCostPerBatch: 100,
    yieldUnits: 5,
    targetMarginPct: 50,
    salePricePerUnit: 16,
  });

  // unitCost = 20, salePrice = 16 => profit = -4/unit, -20/batch, margin = -25%, CMV = 125%
  assertClose(res.unitCost, 20);
  assertClose(res.netProfitPerUnit, -4);
  assertClose(res.netProfitPerBatch, -20);
  assertClose(res.realMarginPct, -25);
  assertClose(res.realCmvPct, 125);
  assertClose(res.markupMultiplier, 0.8);
  assert.equal(res.isNegativeProfit, true);
  assert.equal(res.isBelowTargetMargin, true);
}

// 6. Margin below target but still profitable
{
  const res = computeRecipeEconomics({
    ingredientCostPerBatch: 100,
    yieldUnits: 10,
    targetMarginPct: 60,
    salePricePerUnit: 20,
  });

  // unitCost = 10, salePrice = 20 => realMargin = 50% < 60% target, profit = +10/unit
  assertClose(res.realMarginPct, 50);
  assertClose(res.netProfitPerUnit, 10);
  assert.equal(res.isNegativeProfit, false);
  assert.equal(res.isBelowTargetMargin, true);
}

// 7. Zero unit cost (free ingredients) does not produce Infinity markup
{
  const res = computeRecipeEconomics({
    ingredientCostPerBatch: 0,
    yieldUnits: 2,
    targetMarginPct: 50,
    salePricePerUnit: 10,
  });

  assertClose(res.unitCost, 0);
  assertClose(res.suggestedSalePricePerUnit, 0);
  assertClose(res.realMarginPct, 100);
  assertClose(res.realCmvPct, 0);
  assert.equal(res.markupMultiplier, null);
  assertClose(res.netProfitPerUnit, 10);
}

// 8. Validation helper checks
{
  assert.equal(
    validateRecipeEconomicsFields({
      packagingCostPerBatch: 0,
      laborCostPerBatch: 12.5,
      overheadPct: MAX_OVERHEAD_PCT,
      targetMarginPct: MAX_TARGET_MARGIN_PCT,
      salePricePerUnit: 35,
    }),
    null
  );

  assert.deepEqual(
    validateRecipeEconomicsFields({ packagingCostPerBatch: -1 }),
    { field: "packagingCostPerBatch", code: "INVALID_NON_NEGATIVE" }
  );

  assert.deepEqual(
    validateRecipeEconomicsFields({ overheadPct: 501 }),
    { field: "overheadPct", code: "OVERHEAD_OUT_OF_RANGE" }
  );

  assert.deepEqual(
    validateRecipeEconomicsFields({ targetMarginPct: 96 }),
    { field: "targetMarginPct", code: "TARGET_MARGIN_OUT_OF_RANGE" }
  );
}

console.log("pricing.test.ts: all assertions passed!");
