import assert from "node:assert/strict";
import {
  computeCostPerUnit,
  computeFormulaSummary,
  scaleFactorFromTargetWeight,
  scaleFactorFromTargetUnits,
  formatCurrency,
  formatCurrencyDelta,
  formatGrams,
  formatPct,
  formatYieldUnits,
  formatYieldSummary,
  hasYieldInfo,
} from "../formula";
import {
  DEFAULT_CURRENCY,
  DEFAULT_USER_PLAN,
  isDemoPlanSwitcherEnabled,
  normalizeCurrency,
  normalizeUserPlan,
} from "../constants";
import {
  applyCatalogPricesToIngredients,
  buildCatalogPriceMap,
  resolveIngredientPrice,
} from "../ingredient-catalog";
import { diffVersions, type VersionSnapshot } from "../diff";

// 1. Baker's percentage with multiple base flours
const summary = computeFormulaSummary([
  { name: "Farinha T65", weightGrams: 400, isBaseFlour: true },
  { name: "Farinha Integral", weightGrams: 100, isBaseFlour: true },
  { name: "Água", weightGrams: 375, isBaseFlour: false },
  { name: "Sal", weightGrams: 10, isBaseFlour: false },
  { name: "Levain", weightGrams: 100, isBaseFlour: false },
]);

assert.equal(summary.totalBaseFlourGrams, 500);
assert.equal(summary.totalWeightGrams, 985);
assert.equal(summary.ingredients[0].bakersPct, 80);
assert.equal(summary.ingredients[1].bakersPct, 20);
assert.equal(summary.ingredients[2].bakersPct, 75);
assert.equal(summary.ingredients[3].bakersPct, 2);
assert.equal(summary.ingredients[4].bakersPct, 20);

// 2. Proportional scaling preserves baker's percentages
const factor = scaleFactorFromTargetWeight(summary.totalWeightGrams, 1970);
assert.equal(factor, 2);
const scaled = computeFormulaSummary(summary.ingredients, factor);
assert.equal(scaled.scaledTotalWeightGrams, 1970);
assert.equal(scaled.ingredients[2].scaledWeightGrams, 750);
assert.equal(scaled.ingredients[2].bakersPct, 75);

// 3. Formatting helpers
assert.equal(formatGrams(500), "500 g");
assert.equal(formatGrams(12.34), "12.3 g");
assert.equal(formatPct(75), "75.0%");
assert.equal(formatPct(null), "—");

// 4. Version diff engine
const v1: VersionSnapshot = {
  id: "v1",
  versionNumber: 1,
  title: "Campagne Rústico",
  category: "Pães",
  commitMessage: "Versão inicial 72% hidratação",
  instructions: "Misturar farinha e água.\nAutólise 40 min.\nAssar 240°C.",
  createdAt: new Date("2026-01-01"),
  ingredients: [
    { name: "Farinha T65", weightGrams: 500, isBaseFlour: true },
    { name: "Água", weightGrams: 360, isBaseFlour: false },
    { name: "Sal", weightGrams: 10, isBaseFlour: false },
  ],
};

const v2: VersionSnapshot = {
  id: "v2",
  versionNumber: 2,
  title: "Campagne Rústico",
  category: "Pães",
  commitMessage: "Subir hidratação para 76% e adicionar gergelim",
  instructions:
    "Misturar farinha e água.\nAutólise 60 min.\nAdicionar gergelim na 1ª dobra.\nAssar 240°C.",
  createdAt: new Date("2026-01-05"),
  ingredients: [
    { name: "Farinha T65", weightGrams: 500, isBaseFlour: true },
    { name: "Água", weightGrams: 380, isBaseFlour: false },
    { name: "Sal", weightGrams: 10, isBaseFlour: false },
    { name: "Gergelim Tostado", weightGrams: 25, isBaseFlour: false },
  ],
};

const diff = diffVersions(v1, v2);
assert.equal(diff.totalWeightDelta, 45);
assert.equal(diff.ingredientStats.added, 1);
assert.equal(diff.ingredientStats.modified, 1);
assert.equal(diff.ingredientStats.unchanged, 2);
assert.equal(diff.instructionStats.addedLines, 2);
assert.equal(diff.instructionStats.removedLines, 1);
assert.equal(diff.yieldDiff.changed, false);

// 5. Yield scaling & formatting helpers
assert.equal(scaleFactorFromTargetUnits(12, 24), 2);
assert.equal(scaleFactorFromTargetUnits(10, 5), 0.5);
assert.equal(scaleFactorFromTargetUnits(0, 10), 1);
assert.equal(scaleFactorFromTargetUnits(10, -2), 1);

const scaledByUnits = computeFormulaSummary(
  summary.ingredients,
  scaleFactorFromTargetUnits(12, 18)
);
assert.equal(scaledByUnits.scaleFactor, 1.5);
assert.equal(scaledByUnits.scaledTotalWeightGrams, 1477.5);
assert.equal(scaledByUnits.ingredients[2].bakersPct, 75);

assert.equal(hasYieldInfo(null), false);
assert.equal(hasYieldInfo({}), false);
assert.equal(hasYieldInfo({ yieldPanSize: "   " }), false);
assert.equal(hasYieldInfo({ yieldUnits: 12 }), true);
assert.equal(hasYieldInfo({ yieldPanSize: "forma de bolo inglês 22 cm" }), true);

assert.equal(formatYieldUnits(1), "1 unidade");
assert.equal(formatYieldUnits(12), "12 unidades");
assert.equal(formatYieldUnits(1.5), "1.5 unidades");

assert.equal(
  formatYieldSummary({
    yieldUnits: 12,
    yieldUnitWeightGrams: 80,
    yieldPanSize: "forma de bolo inglês 22 cm",
  }),
  "12 unidades · 80 g/un · forma de bolo inglês 22 cm"
);
assert.equal(
  formatYieldSummary(
    { yieldUnits: 12, yieldUnitWeightGrams: 80 },
    1.5
  ),
  "18 unidades · 80 g/un"
);
assert.equal(formatYieldSummary({}), null);

// 6. Yield diff across versions (old formula without yield -> new with yield -> updated)
const vWithYield: VersionSnapshot = {
  ...v2,
  versionNumber: 3,
  yieldUnits: 12,
  yieldUnitWeightGrams: 80,
  yieldPanSize: "forma de bolo inglês 22 cm",
};

const yieldAddedDiff = diffVersions(v1, vWithYield);
assert.equal(yieldAddedDiff.yieldDiff.changed, true);
assert.equal(yieldAddedDiff.yieldDiff.unitsChanged, true);
assert.equal(yieldAddedDiff.yieldDiff.unitWeightChanged, true);
assert.equal(yieldAddedDiff.yieldDiff.panSizeChanged, true);
assert.equal(yieldAddedDiff.yieldDiff.left.yieldUnits, null);
assert.equal(yieldAddedDiff.yieldDiff.right.yieldUnits, 12);
assert.equal(yieldAddedDiff.yieldDiff.deltaUnits, null);

const vYieldUpdated: VersionSnapshot = {
  ...vWithYield,
  versionNumber: 4,
  yieldUnits: 16,
  yieldUnitWeightGrams: 75,
  yieldPanSize: null,
};

const yieldUpdatedDiff = diffVersions(vWithYield, vYieldUpdated);
assert.equal(yieldUpdatedDiff.yieldDiff.changed, true);
assert.equal(yieldUpdatedDiff.yieldDiff.deltaUnits, 4);
assert.equal(yieldUpdatedDiff.yieldDiff.deltaUnitWeightGrams, -5);
assert.equal(yieldUpdatedDiff.yieldDiff.panSizeChanged, true);
assert.equal(yieldUpdatedDiff.yieldDiff.right.yieldPanSize, null);

// 7. Cost calculations (partial, full, scaled, per unit) & currency formatting
const pricedSummary = computeFormulaSummary(
  [
    { name: "Farinha T65", weightGrams: 500, pricePerKg: 24, isBaseFlour: true },
    { name: "Água", weightGrams: 350, pricePerKg: 0, isBaseFlour: false },
    { name: "Manteiga", weightGrams: 100, pricePerKg: 120, isBaseFlour: false },
  ],
  2
);
assert.equal(pricedSummary.hasPricing, true);
assert.equal(pricedSummary.hasCompletePricing, true);
assert.equal(pricedSummary.ingredients[0].cost, 12);
assert.equal(pricedSummary.ingredients[1].cost, 0);
assert.equal(pricedSummary.ingredients[2].cost, 12);
assert.equal(pricedSummary.totalCost, 24);
assert.equal(pricedSummary.scaledTotalCost, 48);
assert.equal(computeCostPerUnit(pricedSummary.totalCost, 12), 2);
assert.equal(computeCostPerUnit(pricedSummary.totalCost, null), null);

const partialSummary = computeFormulaSummary([
  { name: "Farinha", weightGrams: 500, pricePerKg: 20, isBaseFlour: true },
  { name: "Água", weightGrams: 350, pricePerKg: null, isBaseFlour: false },
]);
assert.equal(partialSummary.hasPricing, true);
assert.equal(partialSummary.hasCompletePricing, false);
assert.equal(partialSummary.pricedIngredientsCount, 1);
assert.equal(partialSummary.totalCost, 10);

const unpricedSummary = computeFormulaSummary([
  { name: "Farinha", weightGrams: 500, isBaseFlour: true },
]);
assert.equal(unpricedSummary.hasPricing, false);
assert.equal(unpricedSummary.totalCost, null);

assert.equal(normalizeCurrency(undefined), DEFAULT_CURRENCY);
assert.equal(normalizeCurrency("sek"), "SEK");
assert.equal(normalizeCurrency("BRL"), "BRL");
assert.equal(normalizeCurrency("INVALID"), "SEK");
assert.ok(formatCurrency(42.5, "SEK").includes("kr"));
assert.ok(formatCurrency(42.5, "BRL").includes("R$"));
assert.equal(formatCurrency(null, "SEK"), "—");
assert.ok(formatCurrencyDelta(10, "SEK").startsWith("+"));
assert.ok(formatCurrencyDelta(-5, "SEK").startsWith("-"));

// 8. Cost diff between versions (price-only change detected as modified)
const vCost1: VersionSnapshot = {
  ...vWithYield,
  versionNumber: 5,
  yieldUnits: 12,
  ingredients: [
    { name: "Farinha T65", weightGrams: 500, pricePerKg: 20, isBaseFlour: true },
    { name: "Manteiga", weightGrams: 100, pricePerKg: 100, isBaseFlour: false },
  ],
};
const vCost2: VersionSnapshot = {
  ...vCost1,
  versionNumber: 6,
  ingredients: [
    { name: "Farinha T65", weightGrams: 500, pricePerKg: 24, isBaseFlour: true },
    { name: "Manteiga", weightGrams: 100, pricePerKg: 100, isBaseFlour: false },
  ],
};

const costDiff = diffVersions(vCost1, vCost2);
assert.equal(costDiff.hasAnyCost, true);
assert.equal(costDiff.costChanged, true);
assert.equal(costDiff.totalCostLeft, 20);
assert.equal(costDiff.totalCostRight, 22);
assert.equal(costDiff.totalCostDelta, 2);
assert.ok(
  costDiff.costPerUnitLeft !== null &&
    costDiff.costPerUnitRight !== null &&
    Math.abs((costDiff.costPerUnitDelta ?? 0) - 2 / 12) < 0.0001
);
assert.equal(costDiff.ingredientStats.modified, 1);
assert.equal(costDiff.ingredientStats.unchanged, 1);
assert.equal(costDiff.ingredientRows[0].priceChanged, true);
assert.equal(costDiff.ingredientRows[0].deltaCost, 2);

// 9. User plan normalization & PRO ingredient catalog precedence
assert.equal(normalizeUserPlan(undefined), DEFAULT_USER_PLAN);
assert.equal(normalizeUserPlan("free"), "FREE");
assert.equal(normalizeUserPlan("pro"), "PRO");
assert.equal(normalizeUserPlan("OTHER"), "FREE");

const catalogMap = buildCatalogPriceMap([
  { name: "Farinha T65", pricePerKg: 28 },
  { name: "  Manteiga  Sem Sal ", pricePerKg: 120 },
]);

// FREE user ignores catalog and uses recipe price
const freeResolved = resolveIngredientPrice(
  { name: "Farinha T65", pricePerKg: 20, isPriceOverride: false },
  catalogMap,
  "FREE"
);
assert.equal(freeResolved.effectivePricePerKg, 20);
assert.equal(freeResolved.priceSource, "manual");

// PRO user uses catalog by default (even if snapshot had an older price)
const proCatalogResolved = resolveIngredientPrice(
  { name: "  farinha   t65 ", pricePerKg: 20, isPriceOverride: false },
  catalogMap,
  "PRO"
);
assert.equal(proCatalogResolved.effectivePricePerKg, 28);
assert.equal(proCatalogResolved.priceSource, "catalog");
assert.equal(proCatalogResolved.catalogPricePerKg, 28);

// PRO user can manually override a recipe ingredient
const proOverrideResolved = resolveIngredientPrice(
  { name: "Farinha T65", pricePerKg: 45, isPriceOverride: true },
  catalogMap,
  "PRO"
);
assert.equal(proOverrideResolved.effectivePricePerKg, 45);
assert.equal(proOverrideResolved.priceSource, "override");
assert.equal(proOverrideResolved.catalogPricePerKg, 28);

// PRO user falls back to manual price when ingredient isn't in catalog
const proUnmatchedResolved = resolveIngredientPrice(
  { name: "Cardamomo", pricePerKg: 300, isPriceOverride: false },
  catalogMap,
  "PRO"
);
assert.equal(proUnmatchedResolved.effectivePricePerKg, 300);
assert.equal(proUnmatchedResolved.priceSource, "manual");
assert.equal(proUnmatchedResolved.catalogPricePerKg, null);

const resolvedList = applyCatalogPricesToIngredients(
  [
    { name: "Farinha T65", weightGrams: 500, pricePerKg: 20, isBaseFlour: true },
    { name: "Manteiga sem sal", weightGrams: 100, pricePerKg: 95, isPriceOverride: true, isBaseFlour: false },
  ],
  catalogMap,
  "PRO"
);
assert.equal(resolvedList[0].pricePerKg, 28);
assert.equal(resolvedList[0].priceSource, "catalog");
assert.equal(resolvedList[1].pricePerKg, 95);
assert.equal(resolvedList[1].priceSource, "override");

// 10. Environment guard for demo plan switcher
const mutableEnv = process.env as Record<string, string | undefined>;
const prevNodeEnv = mutableEnv.NODE_ENV;
const prevAllowDemo = mutableEnv.ALLOW_DEMO_PLAN_SWITCHER;
try {
  mutableEnv.NODE_ENV = "development";
  delete mutableEnv.ALLOW_DEMO_PLAN_SWITCHER;
  assert.equal(isDemoPlanSwitcherEnabled(), true);

  mutableEnv.NODE_ENV = "production";
  delete mutableEnv.ALLOW_DEMO_PLAN_SWITCHER;
  assert.equal(isDemoPlanSwitcherEnabled(), false);

  mutableEnv.NODE_ENV = "production";
  mutableEnv.ALLOW_DEMO_PLAN_SWITCHER = "true";
  assert.equal(isDemoPlanSwitcherEnabled(), true);
} finally {
  mutableEnv.NODE_ENV = prevNodeEnv;
  if (prevAllowDemo === undefined) {
    delete mutableEnv.ALLOW_DEMO_PLAN_SWITCHER;
  } else {
    mutableEnv.ALLOW_DEMO_PLAN_SWITCHER = prevAllowDemo;
  }
}

console.log("All formula & diff tests passed!");
