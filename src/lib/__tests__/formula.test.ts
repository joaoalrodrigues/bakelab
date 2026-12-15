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
  canUseCostFeatures,
  DEFAULT_CURRENCY,
  DEFAULT_USER_PLAN,
  isDemoPlanSwitcherEnabled,
  normalizeCurrency,
  normalizeUserPlan,
} from "../constants";
import {
  appendRowToEditorGroup,
  groupEditorRows,
  moveEditorGroup,
  moveRowWithinGroup,
  renameEditorGroup,
  ungroupEditorSection,
} from "../editor-groups";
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

// 11. Ingredient groups: baker's % on total base flour + group subtotals
const groupedSummary = computeFormulaSummary(
  [
    {
      name: "Farinha T65",
      weightGrams: 100,
      pricePerKg: 20,
      groupName: "Pré-fermento",
      isBaseFlour: true,
    },
    {
      name: "Água",
      weightGrams: 100,
      pricePerKg: 0,
      groupName: "Pré-fermento",
      isBaseFlour: false,
    },
    {
      name: "Farinha T65",
      weightGrams: 400,
      pricePerKg: 20,
      groupName: "Massa",
      isBaseFlour: true,
    },
    {
      name: "Açúcar",
      weightGrams: 50,
      pricePerKg: 30,
      groupName: "Massa",
      isBaseFlour: false,
    },
    {
      name: "Açúcar",
      weightGrams: 100,
      pricePerKg: 30,
      groupName: "Recheio",
      isBaseFlour: false,
    },
    {
      name: "Canela",
      weightGrams: 10,
      pricePerKg: 200,
      groupName: "  recheio ",
      isBaseFlour: false,
    },
    {
      name: "Ovo para pincelar",
      weightGrams: 50,
      pricePerKg: 60,
      groupName: null,
      isBaseFlour: false,
    },
  ],
  2
);

// Total base flour across Pré-fermento (100g) + Massa (400g) = 500g
assert.equal(groupedSummary.totalBaseFlourGrams, 500);
assert.equal(groupedSummary.totalWeightGrams, 810);
assert.equal(groupedSummary.scaledTotalWeightGrams, 1620);
assert.equal(groupedSummary.hasGroups, true);
assert.equal(groupedSummary.groups.length, 4);

// Group 0: Pré-fermento (200g / 500g = 40%)
assert.equal(groupedSummary.groups[0].name, "Pré-fermento");
assert.equal(groupedSummary.groups[0].subtotalWeightGrams, 200);
assert.equal(groupedSummary.groups[0].scaledSubtotalWeightGrams, 400);
assert.equal(groupedSummary.groups[0].subtotalBakersPct, 40);
assert.equal(groupedSummary.groups[0].subtotalCost, 2);
assert.equal(groupedSummary.groups[0].scaledSubtotalCost, 4);

// Group 1: Massa (450g / 500g = 90%)
assert.equal(groupedSummary.groups[1].name, "Massa");
assert.equal(groupedSummary.groups[1].subtotalWeightGrams, 450);
assert.equal(groupedSummary.groups[1].subtotalBakersPct, 90);
assert.equal(groupedSummary.groups[1].subtotalCost, 9.5);

// Group 2: Recheio merges "Recheio" and "  recheio " (110g / 500g = 22%)
assert.equal(groupedSummary.groups[2].name, "Recheio");
assert.equal(groupedSummary.groups[2].ingredients.length, 2);
assert.equal(groupedSummary.groups[2].subtotalWeightGrams, 110);
assert.equal(groupedSummary.groups[2].subtotalBakersPct, 22);
assert.equal(groupedSummary.groups[2].subtotalCost, 5);

// Group 3: Ungrouped item
assert.equal(groupedSummary.groups[3].name, null);
assert.equal(groupedSummary.groups[3].subtotalWeightGrams, 50);
assert.equal(groupedSummary.groups[3].subtotalBakersPct, 10);

// Flat formula without groups preserves hasGroups = false
assert.equal(summary.hasGroups, false);
assert.equal(summary.groups.length, 1);
assert.equal(summary.groups[0].name, null);

// 12. Version diff with groups (same name in 2 groups + moved group)
const vGroup1: VersionSnapshot = {
  ...vCost1,
  versionNumber: 7,
  ingredients: [
    { name: "Farinha T65", weightGrams: 500, groupName: "Massa", isBaseFlour: true },
    { name: "Açúcar", weightGrams: 50, groupName: "Massa", isBaseFlour: false },
    { name: "Açúcar", weightGrams: 100, groupName: "Recheio", isBaseFlour: false },
    { name: "Manteiga", weightGrams: 80, groupName: null, isBaseFlour: false },
  ],
};

const vGroup2: VersionSnapshot = {
  ...vGroup1,
  versionNumber: 8,
  ingredients: [
    { name: "Farinha T65", weightGrams: 500, groupName: "Massa", isBaseFlour: true },
    { name: "Açúcar", weightGrams: 60, groupName: "Massa", isBaseFlour: false },
    { name: "Açúcar", weightGrams: 100, groupName: "Recheio", isBaseFlour: false },
    { name: "Manteiga", weightGrams: 80, groupName: "Recheio", isBaseFlour: false },
  ],
};

const groupDiff = diffVersions(vGroup1, vGroup2);
assert.equal(groupDiff.hasAnyGroup, true);
assert.equal(groupDiff.groupsChanged, true);
assert.deepEqual(groupDiff.leftGroups, ["Massa", "Recheio"]);
assert.deepEqual(groupDiff.rightGroups, ["Massa", "Recheio"]);

// Açúcar in Massa was modified (+10g), Açúcar in Recheio stayed unchanged!
const sugarMassaRow = groupDiff.ingredientRows.find(
  (r) => r.name === "Açúcar" && r.right?.groupName === "Massa"
);
const sugarRecheioRow = groupDiff.ingredientRows.find(
  (r) => r.name === "Açúcar" && r.right?.groupName === "Recheio"
);
const butterRow = groupDiff.ingredientRows.find((r) => r.name === "Manteiga");

assert.ok(sugarMassaRow);
assert.equal(sugarMassaRow.status, "modified");
assert.equal(sugarMassaRow.deltaGrams, 10);
assert.equal(sugarMassaRow.groupChanged, false);

assert.ok(sugarRecheioRow);
assert.equal(sugarRecheioRow.status, "unchanged");
assert.equal(sugarRecheioRow.groupChanged, false);

// Manteiga moved from null (Sem grupo) -> Recheio
assert.ok(butterRow);
assert.equal(butterRow.status, "modified");
assert.equal(butterRow.groupChanged, true);
assert.equal(butterRow.left?.groupName, null);
assert.equal(butterRow.right?.groupName, "Recheio");

// Old ungrouped formulas report hasAnyGroup = false
assert.equal(diff.hasAnyGroup, false);
assert.equal(diff.groupsChanged, false);

// 13. PRO cost capability helper & editor group manipulation helpers
assert.equal(canUseCostFeatures(undefined), false);
assert.equal(canUseCostFeatures("FREE"), false);
assert.equal(canUseCostFeatures("pro"), true);
assert.equal(canUseCostFeatures("PRO"), true);

const editorRows = [
  { id: "1", name: "Farinha", groupName: "Massa" },
  { id: "2", name: "Água", groupName: "Massa" },
  { id: "3", name: "Açúcar", groupName: "Recheio" },
  { id: "4", name: "Sal", groupName: "" },
];

const sections = groupEditorRows(editorRows);
assert.equal(sections.length, 3);
assert.equal(sections[0].name, "Massa");
assert.equal(sections[0].items.length, 2);
assert.equal(sections[1].name, "Recheio");
assert.equal(sections[2].name, null);

const renamed = renameEditorGroup(editorRows, "massa", "Massa Principal");
assert.equal(renamed[0].groupName, "Massa Principal");
assert.equal(renamed[1].groupName, "Massa Principal");
assert.equal(renamed[2].groupName, "Recheio");

const appended = appendRowToEditorGroup(editorRows, "massa", {
  id: "5",
  name: "Fermento",
  groupName: "Massa",
});
assert.equal(appended[2].id, "5");
assert.equal(appended.length, 5);

const movedGroup = moveEditorGroup(editorRows, "recheio", -1);
assert.equal(movedGroup[0].id, "3");
assert.equal(movedGroup[1].id, "1");

const movedItem = moveRowWithinGroup(editorRows, 0, 1);
assert.equal(movedItem[0].id, "2");
assert.equal(movedItem[1].id, "1");

const ungrouped = ungroupEditorSection(editorRows, "recheio");
assert.equal(ungrouped[2].groupName, "");

console.log("All formula & diff tests passed!");
