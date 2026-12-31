import assert from "node:assert/strict";
import {
  computeCostPerUnit,
  computeFormulaSummary,
  computeYieldConsistency,
  decomposePrefermentIngredient,
  detectDefaultHydrationPct,
  detectDefaultIsSalt,
  scaleFactorFromTargetWeight,
  scaleFactorFromTargetUnits,
  formatCurrency,
  formatCurrencyDelta,
  formatDelta,
  formatGrams,
  formatMultiplier,
  formatPct,
  formatYieldUnits,
  formatYieldSummary,
  hasYieldInfo,
} from "../formula";
import {
  canUseCostFeatures,
  DEFAULT_CURRENCY,
  DEFAULT_USER_PLAN,
  normalizeCurrency,
  normalizeUserPlan,
} from "../constants";
import {
  appendRowToEditorGroup,
  appendRowToSectionId,
  buildInitialEditorSections,
  groupEditorRows,
  groupRowsBySectionMeta,
  moveEditorGroup,
  moveRowWithinGroup,
  moveRowWithinSectionId,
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

// 3. Formatting helpers (pt-BR comma decimal + automatic kg conversion)
assert.equal(formatGrams(500), "500 g");
assert.equal(formatGrams(741.5), "741,5 g");
assert.equal(formatGrams(12.34), "12,3 g");
assert.equal(formatGrams(0.25), "0,25 g");
assert.equal(formatGrams(1000), "1 kg");
assert.equal(formatGrams(1186), "1,186 kg");
assert.equal(formatGrams(1250, { preferKg: true }), "1,25 kg");
assert.equal(formatGrams(1250, { preferKg: false }), "1.250 g");
assert.equal(formatGrams(1250, { preferKg: false, locale: "en-US" }), "1,250 g");
assert.equal(formatGrams(1500), "1,5 kg");
assert.equal(formatGrams(11860), "11,86 kg");
assert.equal(formatPct(75), "75,0%");
assert.equal(formatPct(100), "100,0%");
assert.equal(formatPct(null), "—");
assert.equal(formatMultiplier(0.5), "0,5x");
assert.equal(formatMultiplier(1), "1x");
assert.equal(formatMultiplier(1.5), "1,5x");
assert.equal(formatMultiplier(1.25), "1,25x");
assert.equal(formatDelta(45, "g"), "+45 g");
assert.equal(formatDelta(-12.5, "g"), "-12,5 g");
assert.equal(formatDelta(1500, "g"), "+1,5 kg");
assert.equal(formatDelta(5, "%"), "+5,0%");
assert.equal(formatDelta(0, "%"), "0,0%");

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
assert.equal(formatYieldUnits(1.5), "1,5 unidades");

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
assert.ok(
  formatCurrency(42.5, "SEK").includes("SEK") ||
    formatCurrency(42.5, "SEK").includes("kr")
);
assert.ok(formatCurrency(42.5, "BRL", "pt-BR").includes("R$"));
assert.ok(formatCurrency(42.5, "BRL", "en-US").includes("42.50"));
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

// 10. Ingredient groups: baker's % on total base flour + group subtotals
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

// 14. Auto-detection safeguards (water & salt)
assert.equal(detectDefaultHydrationPct("Água Filtrada"), 100);
assert.equal(detectDefaultHydrationPct("Agua morna"), 100);
assert.equal(detectDefaultHydrationPct("Gelo"), 100);
assert.equal(detectDefaultHydrationPct("Leite Integral"), 0);
assert.equal(detectDefaultHydrationPct("Ovos Gelados"), 0);
assert.equal(detectDefaultHydrationPct("Água de flor de laranjeira"), 0);

assert.equal(detectDefaultIsSalt("Sal Marinho"), true);
assert.equal(detectDefaultIsSalt("Flor de Sal"), true);
assert.equal(detectDefaultIsSalt("Sal Fino"), true);
assert.equal(detectDefaultIsSalt("Manteiga Extra Sem Sal"), false);
assert.equal(detectDefaultIsSalt("Manteiga Sem Sal (p/ Noisette)"), false);
assert.equal(detectDefaultIsSalt("Unsalted Butter"), false);

// 15. Campagne with Levain (100g @ 100% hydration) — acceptance criterion #1
const campagneWithoutPreferment = computeFormulaSummary([
  { name: "Farinha de Trigo T65", weightGrams: 350, isBaseFlour: true },
  { name: "Farinha Integral", weightGrams: 100, isBaseFlour: true },
  { name: "Farinha de Centeio", weightGrams: 50, isBaseFlour: true },
  { name: "Água Filtrada", weightGrams: 385, isBaseFlour: false },
  { name: "Levain Líquido (100%)", weightGrams: 100, isBaseFlour: false },
  { name: "Mel Silvestre", weightGrams: 10, isBaseFlour: false },
  { name: "Sal Marinho", weightGrams: 10, isBaseFlour: false },
]);

// Backwards compatibility: without preferment flag, numbers match legacy math
assert.equal(campagneWithoutPreferment.hasPreferment, false);
assert.equal(campagneWithoutPreferment.totalFlourGrams, 500);
assert.equal(campagneWithoutPreferment.finalDoughHydrationPct, 77);
assert.equal(campagneWithoutPreferment.totalHydrationPct, 77);
assert.equal(campagneWithoutPreferment.saltTotalFlourPct, 2);
assert.equal(campagneWithoutPreferment.ingredients[6].bakersPct, 2);

const campagneWithLevain = computeFormulaSummary([
  { name: "Farinha de Trigo T65", weightGrams: 350, isBaseFlour: true },
  { name: "Farinha Integral", weightGrams: 100, isBaseFlour: true },
  { name: "Farinha de Centeio", weightGrams: 50, isBaseFlour: true },
  { name: "Água Filtrada", weightGrams: 385, isBaseFlour: false },
  {
    name: "Levain Líquido (100%)",
    weightGrams: 100,
    isBaseFlour: false,
    isPreferment: true,
    prefermentType: "levain",
    prefermentHydrationPct: 100,
  },
  { name: "Mel Silvestre", weightGrams: 10, isBaseFlour: false },
  { name: "Sal Marinho", weightGrams: 10, isBaseFlour: false },
]);

assert.equal(campagneWithLevain.hasPreferment, true);
assert.equal(campagneWithLevain.shouldShowHydration, true);
assert.equal(campagneWithLevain.finalDoughFlourGrams, 500);
assert.equal(campagneWithLevain.prefermentFlourGrams, 50);
assert.equal(campagneWithLevain.totalFlourGrams, 550);
assert.equal(campagneWithLevain.finalDoughWaterGrams, 385);
assert.equal(campagneWithLevain.prefermentWaterGrams, 50);
assert.equal(campagneWithLevain.totalWaterGrams, 435);
assert.equal(formatPct(campagneWithLevain.finalDoughHydrationPct), "77,0%");
assert.equal(formatPct(campagneWithLevain.totalHydrationPct), "79,1%");
assert.equal(formatPct(campagneWithLevain.saltFinalDoughPct), "2,0%");
assert.equal(formatPct(campagneWithLevain.saltTotalFlourPct), "1,8%");
assert.equal(formatPct(campagneWithLevain.prefermentFlourPct), "9,1%");
assert.equal(formatPct(campagneWithLevain.ingredients[6].bakersPct), "1,8%");
assert.equal(campagneWithLevain.ingredients[4].prefermentBreakdown?.flourGrams, 50);
assert.equal(campagneWithLevain.ingredients[4].prefermentBreakdown?.waterGrams, 50);

// Scaling preserves all hydration, salt, PFF, baker's %, and mass %
const scaledCampagne = computeFormulaSummary(campagneWithLevain.ingredients, 2);
assert.equal(scaledCampagne.scaledTotalFlourGrams, 1100);
assert.equal(scaledCampagne.scaledPrefermentFlourGrams, 100);
assert.equal(scaledCampagne.scaledTotalWaterGrams, 870);
assert.equal(formatPct(scaledCampagne.finalDoughHydrationPct), "77,0%");
assert.equal(formatPct(scaledCampagne.totalHydrationPct), "79,1%");
assert.equal(formatPct(scaledCampagne.saltTotalFlourPct), "1,8%");
assert.equal(scaledCampagne.ingredients[4].prefermentBreakdown?.scaledFlourGrams, 100);
assert.equal(scaledCampagne.ingredients[4].prefermentBreakdown?.scaledWaterGrams, 100);

// 16. Preferment by explicit composition (grams) including sponge with non-water/flour extras
const bigaDecomp = decomposePrefermentIngredient(150, {
  isPreferment: true,
  prefermentType: "biga",
  prefermentHydrationPct: 50,
});
assert.ok(bigaDecomp);
assert.equal(bigaDecomp.flourGrams, 100);
assert.equal(bigaDecomp.waterGrams, 50);
assert.equal(bigaDecomp.hydrationPct, 50);

const spongeDecomp = decomposePrefermentIngredient(
  165,
  {
    isPreferment: true,
    prefermentType: "esponja",
    prefermentFlourGrams: 100,
    prefermentWaterGrams: 60,
  },
  2
);
assert.ok(spongeDecomp);
assert.equal(spongeDecomp.mode, "composition");
assert.equal(spongeDecomp.flourGrams, 100);
assert.equal(spongeDecomp.waterGrams, 60);
assert.equal(spongeDecomp.otherGrams, 5);
assert.equal(spongeDecomp.scaledFlourGrams, 200);
assert.equal(spongeDecomp.scaledWaterGrams, 120);
assert.equal(spongeDecomp.hydrationPct, 60);

// 17. Preferment via named section (Poolish) — unified math with final dough
const poolishSummary = computeFormulaSummary(
  [
    { name: "Farinha T65", weightGrams: 150, groupName: "Poolish", isBaseFlour: true },
    { name: "Água", weightGrams: 150, groupName: "Poolish", isBaseFlour: false },
    { name: "Fermento Biológico", weightGrams: 0.5, groupName: "Poolish", isBaseFlour: false },
    { name: "Farinha T65", weightGrams: 350, groupName: "Massa Final", isBaseFlour: true },
    { name: "Água", weightGrams: 235, groupName: "Massa Final", isBaseFlour: false },
    { name: "Sal", weightGrams: 10, groupName: "Massa Final", isBaseFlour: false },
  ],
  1,
  { prefermentGroups: ["Poolish"] }
);

assert.equal(poolishSummary.hasPreferment, true);
assert.equal(poolishSummary.finalDoughFlourGrams, 350);
assert.equal(poolishSummary.prefermentFlourGrams, 150);
assert.equal(poolishSummary.totalFlourGrams, 500);
assert.equal(poolishSummary.finalDoughWaterGrams, 235);
assert.equal(poolishSummary.prefermentWaterGrams, 150);
assert.equal(poolishSummary.totalWaterGrams, 385);
assert.equal(formatPct(poolishSummary.finalDoughHydrationPct), "67,1%");
assert.equal(formatPct(poolishSummary.totalHydrationPct), "77,0%");
assert.equal(formatPct(poolishSummary.prefermentFlourPct), "30,0%");
assert.equal(formatPct(poolishSummary.saltTotalFlourPct), "2,0%");
assert.equal(poolishSummary.groups[0].isPrefermentGroup, true);
assert.equal(formatPct(poolishSummary.groups[0].prefermentHydrationPct), "100,0%");
assert.equal(formatPct(poolishSummary.groups[0].prefermentPffPct), "30,0%");

// 18. Financier: custom_base (wheat + almond flour) & total_weight — acceptance criterion #2
const financierIngredients = [
  { name: "Farinha de Trigo T45", weightGrams: 75, isBaseFlour: true },
  { name: "Farinha de Amêndoas", weightGrams: 110, isBaseFlour: true },
  { name: "Açúcar de Confeiteiro", weightGrams: 190, isBaseFlour: false },
  { name: "Claras de Ovo", weightGrams: 180, isBaseFlour: false },
  { name: "Manteiga Sem Sal (p/ Noisette)", weightGrams: 165, isBaseFlour: false },
  { name: "Mel de Florada", weightGrams: 20, isBaseFlour: false },
  { name: "Flor de Sal", weightGrams: 1.5, isBaseFlour: false },
];

const financierCustomBase = computeFormulaSummary(financierIngredients, 1, {
  percentageBaseMode: "custom_base",
});
assert.equal(financierCustomBase.baseWeightGrams, 185);
assert.equal(financierCustomBase.totalWeightGrams, 741.5);
assert.equal(financierCustomBase.shouldShowHydration, false);
assert.equal(formatPct(financierCustomBase.ingredients[0].bakersPct), "40,5%");
assert.equal(formatPct(financierCustomBase.ingredients[1].bakersPct), "59,5%");
assert.equal(formatPct(financierCustomBase.ingredients[2].bakersPct), "102,7%");
assert.equal(formatPct(financierCustomBase.ingredients[3].bakersPct), "97,3%");
assert.equal(formatPct(financierCustomBase.ingredients[0].massPct), "10,1%");
assert.equal(formatPct(financierCustomBase.ingredients[1].massPct), "14,8%");
// Ensure "Manteiga Sem Sal" is NOT counted as salt (only Flor de Sal = 1.5g)
assert.equal(financierCustomBase.totalSaltGrams, 1.5);

const financierTotalWeight = computeFormulaSummary(
  financierIngredients.map((i) => ({ ...i, isBaseFlour: false })),
  1,
  { percentageBaseMode: "total_weight" }
);
assert.equal(financierTotalWeight.hasValidBase, true);
assert.equal(financierTotalWeight.baseWeightGrams, 741.5);
assert.equal(financierTotalWeight.shouldShowHydration, false);
const totalWeightPctSum = financierTotalWeight.ingredients.reduce(
  (acc, item) => acc + (item.bakersPct ?? 0),
  0
);
assert.ok(Math.abs(totalWeightPctSum - 100) < 0.001);

// 19. Explicit liquid hydration contribution (milk at 87%)
const milkBread = computeFormulaSummary([
  { name: "Farinha Forte", weightGrams: 500, isBaseFlour: true },
  { name: "Leite Integral", weightGrams: 300, isBaseFlour: false, hydrationContributionPct: 87 },
  { name: "Sal Fino", weightGrams: 10, isBaseFlour: false },
]);
assert.equal(milkBread.totalWaterGrams, 261);
assert.equal(formatPct(milkBread.totalHydrationPct), "52,2%");
assert.equal(milkBread.shouldShowHydration, true);

// 20. Version diff detects preferment & percentage base mode changes
const vPrefLeft: VersionSnapshot = {
  ...v1,
  versionNumber: 9,
  percentageBaseMode: "total_flour",
  ingredients: [
    { name: "Farinha T65", weightGrams: 500, isBaseFlour: true },
    { name: "Água", weightGrams: 385, isBaseFlour: false },
    { name: "Levain", weightGrams: 100, isBaseFlour: false, isPreferment: false },
    { name: "Sal", weightGrams: 10, isBaseFlour: false },
  ],
};
const vPrefRight: VersionSnapshot = {
  ...vPrefLeft,
  versionNumber: 10,
  percentageBaseMode: "total_flour",
  ingredients: [
    { name: "Farinha T65", weightGrams: 500, isBaseFlour: true },
    { name: "Água", weightGrams: 385, isBaseFlour: false },
    {
      name: "Levain",
      weightGrams: 100,
      isBaseFlour: false,
      isPreferment: true,
      prefermentType: "levain",
      prefermentHydrationPct: 100,
    },
    { name: "Sal", weightGrams: 10, isBaseFlour: false },
  ],
};
const prefDiff = diffVersions(vPrefLeft, vPrefRight);
assert.equal(prefDiff.prefermentChanged, true);
assert.equal(prefDiff.baseFlourLeft, 500);
assert.equal(prefDiff.baseFlourRight, 550);
assert.equal(formatPct(prefDiff.totalHydrationLeft), "77,0%");
assert.equal(formatPct(prefDiff.totalHydrationRight), "79,1%");

// 21. Multilingual PRO catalog & Free defaults + audit breakdown
import {
  inferFreeDefaultIngredient,
  inferProDefaultIngredient,
  isKnownLiquidHintName,
} from "../ingredient-defaults";

// Free defaults now share the Basic System Catalog (staples), while extended items stay manual
const freeWater = inferFreeDefaultIngredient("Água Filtrada");
assert.equal(freeWater.ingredientType, "liquid");
assert.equal(freeWater.hydrationContributionPct, 100);
assert.equal(freeWater.source, "basic_catalog");

const freeMilk = inferFreeDefaultIngredient("Leite Integral");
assert.equal(freeMilk.ingredientType, "dairy");
assert.equal(freeMilk.hydrationContributionPct, 87);
assert.equal(freeMilk.source, "basic_catalog");

const freeCocoa = inferFreeDefaultIngredient("Cacau em pó");
assert.equal(freeCocoa.ingredientType, "other");
assert.equal(freeCocoa.hydrationContributionPct, 0);
assert.equal(freeCocoa.source, "basic_catalog");

const freeCoconutMilk = inferFreeDefaultIngredient("Leite de coco");
assert.equal(freeCoconutMilk.ingredientType, "other");
assert.equal(freeCoconutMilk.hydrationContributionPct, 0);
assert.equal(freeCoconutMilk.source, "free_default");
assert.equal(isKnownLiquidHintName("Leite de coco"), true);

const proCoconutMilk = inferProDefaultIngredient("Leite de coco");
assert.equal(proCoconutMilk.ingredientType, "dairy");
assert.equal(proCoconutMilk.hydrationContributionPct, 70);
assert.equal(proCoconutMilk.source, "pro_default");

// PRO catalog: PT & EN synonyms + user catalog override precedence
const proMilkPt = inferProDefaultIngredient("Leite Integral");
assert.equal(proMilkPt.ingredientType, "dairy");
assert.equal(proMilkPt.hydrationContributionPct, 87);

const proMilkEn = inferProDefaultIngredient("Whole Milk");
assert.equal(proMilkEn.ingredientType, "dairy");
assert.equal(proMilkEn.hydrationContributionPct, 87);

const proButter = inferProDefaultIngredient("Manteiga Sem Sal");
assert.equal(proButter.ingredientType, "fat");
assert.equal(proButter.hydrationContributionPct, 16);

const proUnknown = inferProDefaultIngredient("Cardamomo em pó");
assert.equal(proUnknown.ingredientType, "other");
assert.equal(proUnknown.hydrationContributionPct, 0);
assert.equal(proUnknown.isUnknown, true);

const proOverridden = inferProDefaultIngredient("Leite Integral", {
  ingredientType: "dairy",
  hydrationContributionPct: 90,
});
assert.equal(proOverridden.source, "catalog");
assert.equal(proOverridden.hydrationContributionPct, 90);

// Acceptance Criterion 1: 500g flour + 150g water + 200g milk@87% + 10g salt + 100g levain@100%
const auditSummary = computeFormulaSummary([
  { name: "Farinha", weightGrams: 500, ingredientType: "flour", isBaseFlour: true },
  { name: "Água", weightGrams: 150, ingredientType: "liquid", hydrationContributionPct: 100, isBaseFlour: false },
  { name: "Leite", weightGrams: 200, ingredientType: "dairy", hydrationContributionPct: 87, isBaseFlour: false },
  { name: "Sal", weightGrams: 10, ingredientType: "salt", isBaseFlour: false },
  {
    name: "Levain",
    weightGrams: 100,
    ingredientType: "preferment",
    isBaseFlour: false,
    isPreferment: true,
    prefermentType: "levain",
    prefermentHydrationPct: 100,
  },
]);

assert.equal(auditSummary.totalFlourGrams, 550);
assert.equal(auditSummary.totalWaterGrams, 374);
assert.equal(formatPct(auditSummary.totalHydrationPct), "68,0%");
assert.equal(formatPct(auditSummary.finalDoughHydrationPct), "64,8%");
assert.equal(formatPct(auditSummary.saltTotalFlourPct), "1,8%");
assert.equal(auditSummary.hydrationAudit.length, 3);
assert.equal(auditSummary.flourAudit.length, 2);
assert.equal(auditSummary.saltAudit.length, 1);

// 22. Derived preferment cost (from composition: flour + water) + scaling + legacy migration
const derivedCostSummary = computeFormulaSummary(
  [
    {
      name: "Farinha T65",
      weightGrams: 500,
      pricePerKg: 12,
      ingredientType: "flour",
      isBaseFlour: true,
    },
    {
      name: "Água",
      weightGrams: 350,
      pricePerKg: null,
      ingredientType: "liquid",
      isBaseFlour: false,
    },
    {
      name: "Levain",
      weightGrams: 100,
      pricePerKg: 99, // legacy manual price must be overridden by derived cost on read
      ingredientType: "preferment",
      isBaseFlour: false,
      isPreferment: true,
      prefermentType: "levain",
      prefermentHydrationPct: 100,
    },
  ],
  2
);

const levainRow = derivedCostSummary.ingredients[2];
assert.equal(levainRow.priceSource, "derived");
assert.ok(Math.abs((levainRow.cost ?? 0) - 0.6) < 0.0001);
assert.ok(Math.abs((levainRow.scaledCost ?? 0) - 1.2) < 0.0001);
assert.equal(levainRow.prefermentCostDetails?.waterWithoutPrice, true);
assert.equal(levainRow.prefermentCostDetails?.legacyManualPricePerKg, 99);
// Total cost: 500g * 12/1000 = 6.00 + 0.60 = 6.60 (scaled 2x = 13.20)
assert.ok(Math.abs((derivedCostSummary.totalCost ?? 0) - 6.6) < 0.0001);
assert.ok(Math.abs((derivedCostSummary.scaledTotalCost ?? 0) - 13.2) < 0.0001);

// Diff records transition from legacy manual price on preferment to derived cost
const vLegacyPrefCost: VersionSnapshot = {
  ...v1,
  versionNumber: 11,
  ingredients: [
    { name: "Farinha T65", weightGrams: 500, pricePerKg: 12, isBaseFlour: true },
    {
      name: "Levain",
      weightGrams: 100,
      pricePerKg: 50,
      isBaseFlour: false,
      isPreferment: true,
      prefermentType: "levain",
      prefermentHydrationPct: 100,
    },
  ],
};
const vDerivedPrefCost: VersionSnapshot = {
  ...vLegacyPrefCost,
  versionNumber: 12,
  ingredients: [
    { name: "Farinha T65", weightGrams: 500, pricePerKg: 12, isBaseFlour: true },
    {
      name: "Levain",
      weightGrams: 100,
      pricePerKg: null,
      isBaseFlour: false,
      isPreferment: true,
      prefermentType: "levain",
      prefermentHydrationPct: 100,
    },
  ],
};
const prefCostDiff = diffVersions(vLegacyPrefCost, vDerivedPrefCost);
assert.equal(prefCostDiff.ingredientRows[1].prefermentCostModeChanged, true);
assert.equal(prefCostDiff.ingredientRows[1].status, "modified");

// 23. Stable section entities preserve section & rows even when name is cleared
const hydratedInput: Array<{
  id: string;
  name: string;
  groupName: string;
  sectionId?: string | null;
}> = [
  { id: "1", name: "Farinha", groupName: "Massa" },
  { id: "2", name: "Leite", groupName: "Massa" },
  { id: "3", name: "Açúcar", groupName: "Recheio" },
];
const hydrated = buildInitialEditorSections(hydratedInput, ["massa"]);
assert.equal(hydrated.sections.length, 2);
assert.equal(hydrated.sections[0].isPreferment, true);
const massaId = hydrated.sections[0].id;
const recheioId = hydrated.sections[1].id;

// Simulate clearing all letters from "Massa" name -> section & items remain attached to massaId!
const clearedSections = hydrated.sections.map((s) =>
  s.id === massaId ? { ...s, name: "" } : s
);
const clearedRows = hydrated.rows.map((r) =>
  r.sectionId === massaId ? { ...r, groupName: "" } : r
);
const groupedWhileEmpty = groupRowsBySectionMeta(clearedRows, clearedSections);
assert.equal(groupedWhileEmpty[0].id, massaId);
assert.equal(groupedWhileEmpty[0].items.length, 2);

// Moving last item out of Recheio keeps Recheio as an empty section
const rowsAfterMove = clearedRows.map((r) =>
  r.sectionId === recheioId ? { ...r, sectionId: massaId, groupName: "" } : r
);
const groupedWithEmptySection = groupRowsBySectionMeta(
  rowsAfterMove,
  clearedSections
);
assert.equal(groupedWithEmptySection.length, 2);
assert.equal(groupedWithEmptySection[1].id, recheioId);
assert.equal(groupedWithEmptySection[1].items.length, 0);

const appendedBySec = appendRowToSectionId(hydrated.rows, massaId, {
  id: "4",
  name: "Sal",
  groupName: "Massa",
  sectionId: massaId,
});
assert.equal(appendedBySec[2].id, "4");

const movedInSec = moveRowWithinSectionId(hydrated.rows, 0, 1);
assert.equal(movedInSec[0].id, "2");
assert.equal(movedInSec[1].id, "1");

// 24. P0.2: Safe preferment inference (PT/EN) without substring false positives
{
  const positives: Array<[string, string, number]> = [
    ["Levain", "levain", 100],
    ["Levain líquido", "levain", 100],
    ["Levain duro", "levain", 50],
    ["Massa madre", "levain", 100],
    ["Fermento natural", "levain", 100],
    ["Sourdough starter", "levain", 100],
    ["Stiff starter", "levain", 50],
    ["Starter", "levain", 100],
    ["Poolish", "poolish", 100],
    ["Biga", "biga", 50],
    ["Esponja", "esponja", 65],
    ["Sponge", "esponja", 65],
  ];
  for (const [name, expectedPrefType, expectedHydr] of positives) {
    const freeMatch = inferFreeDefaultIngredient(name);
    const proMatch = inferProDefaultIngredient(name);
    assert.equal(freeMatch.ingredientType, "preferment", `Free should infer preferment for "${name}"`);
    assert.equal(freeMatch.prefermentType, expectedPrefType, `Free prefermentType for "${name}"`);
    assert.equal(freeMatch.hydrationContributionPct, expectedHydr, `Free default hydration for "${name}"`);
    assert.equal(freeMatch.isDefaultHydration, true, `Free should flag default hydration for "${name}"`);
    assert.equal(proMatch.ingredientType, "preferment", `PRO should infer preferment for "${name}"`);
    assert.equal(proMatch.prefermentType, expectedPrefType, `PRO prefermentType for "${name}"`);
    assert.equal(proMatch.hydrationContributionPct, expectedHydr, `PRO default hydration for "${name}"`);
  }

  // False positives and near-neighbors must NOT be inferred as preferment
  const nonPreferments = [
    "Sponge cake",
    "Bolo esponja",
    "Pão de levain",
    "Pão com levain",
    "Farinha para poolish",
    "Flour for biga",
    "Farinha de trigo para levain",
    "Sourdough bread",
    "Aroma de levain",
    "Levain desidratado",
    "Dried sourdough starter",
    "Pão de ló",
    "Essência de massa madre",
  ];
  for (const name of nonPreferments) {
    assert.notEqual(
      inferFreeDefaultIngredient(name).ingredientType,
      "preferment",
      `Free false positive preferment for "${name}"`
    );
    assert.notEqual(
      inferProDefaultIngredient(name).ingredientType,
      "preferment",
      `PRO false positive preferment for "${name}"`
    );
  }
  // Flour-for-preferment names still infer as flour
  assert.equal(inferFreeDefaultIngredient("Farinha para poolish").ingredientType, "flour");
  assert.equal(inferProDefaultIngredient("Farinha de trigo para levain").ingredientType, "flour");
  assert.equal(inferFreeDefaultIngredient("Flour for biga").ingredientType, "flour");

  // Full reference formula (500 flour + 150 water + 200 milk@87% + 10 salt + 100 levain@100%)
  // Costs: flour 30 kr/kg (15.00), water 0, milk 7 kr/kg (1.40), salt 20 kr/kg (0.20) => 16.60 + levain 1.50
  const levainInferred = inferFreeDefaultIngredient("Levain");
  const refSummary = computeFormulaSummary([
    { name: "Farinha", weightGrams: 500, pricePerKg: 30, ingredientType: "flour", isBaseFlour: true },
    { name: "Água", weightGrams: 150, pricePerKg: 0, ingredientType: "liquid", hydrationContributionPct: 100, isBaseFlour: false },
    { name: "Leite", weightGrams: 200, pricePerKg: 7, ingredientType: "dairy", hydrationContributionPct: 87, isBaseFlour: false },
    { name: "Sal", weightGrams: 10, pricePerKg: 20, ingredientType: "salt", isBaseFlour: false },
    {
      name: "Levain",
      weightGrams: 100,
      ingredientType: levainInferred.ingredientType,
      isPreferment: true,
      prefermentType: levainInferred.prefermentType,
      prefermentHydrationPct: levainInferred.hydrationContributionPct,
      isBaseFlour: false,
    },
  ]);
  assert.equal(refSummary.totalFlourGrams, 550);
  assert.equal(refSummary.totalWeightGrams, 960);
  assert.equal(formatPct(refSummary.totalHydrationPct), "68,0%");
  assert.equal(formatPct(refSummary.saltTotalFlourPct), "1,8%");
  const directIngredientsCost = refSummary.ingredients
    .filter((i) => !i.isPreferment)
    .reduce((acc, i) => acc + (i.cost ?? 0), 0);
  assert.ok(Math.abs(directIngredientsCost - 16.6) < 0.0001);
  assert.ok(Math.abs((refSummary.ingredients[4].cost ?? 0) - 1.5) < 0.0001);
}

// 25. P0.3: Unknown ingredient warns about undefined water fraction (Free & PRO)
{
  const freeUnknown = inferFreeDefaultIngredient("Pasta de pistache");
  assert.equal(freeUnknown.isUnknown, true);
  const proUnknown2 = inferProDefaultIngredient("Pasta de pistache");
  assert.equal(proUnknown2.isUnknown, true);

  const partialCheck = computeFormulaSummary([
    { name: "Farinha", weightGrams: 500, ingredientType: "flour", isBaseFlour: true },
    { name: "Água gelada", weightGrams: 350, ingredientType: "liquid", hydrationContributionPct: null, isBaseFlour: false },
    { name: "Açúcar", weightGrams: 20, ingredientType: "sugar", hydrationContributionPct: null, isBaseFlour: false },
    { name: "Pasta de pistache", weightGrams: 40, ingredientType: "other", hydrationContributionPct: null, isBaseFlour: false },
    { name: "Leite integral", weightGrams: 50, ingredientType: "dairy", hydrationContributionPct: null, isBaseFlour: false },
  ]);
  // Obvious water ("Água gelada") resolves to 100% and is NOT flagged undefined
  assert.equal(partialCheck.ingredients[1].effectiveHydrationContributionPct, 100);
  assert.equal(partialCheck.ingredients[1].isHydrationUndefined, false);
  // Known dry basic concept ("Açúcar") is NOT flagged undefined
  assert.equal(partialCheck.ingredients[2].isHydrationUndefined, false);
  // Unknown ingredient & milk without saved hydration% ARE flagged undefined
  assert.equal(partialCheck.ingredients[3].isHydrationUndefined, true);
  assert.equal(partialCheck.ingredients[4].isHydrationUndefined, true);
  assert.equal(partialCheck.undefinedHydrationItems.length, 2);
  assert.equal(partialCheck.totalWeightGrams, 960);

  // Explicit 0% clears the undefined warning
  const clearedCheck = computeFormulaSummary([
    { name: "Farinha", weightGrams: 500, ingredientType: "flour", isBaseFlour: true },
    { name: "Água", weightGrams: 350, ingredientType: "liquid", hydrationContributionPct: 100, isBaseFlour: false },
    { name: "Pasta de pistache", weightGrams: 40, ingredientType: "other", hydrationContributionPct: 0, isBaseFlour: false },
  ]);
  assert.equal(clearedCheck.ingredients[2].isHydrationUndefined, false);
  assert.equal(clearedCheck.undefinedHydrationItems.length, 0);
}

// 26. P0.4: Yield consistency validation against total dough weight
{
  const exact = computeYieldConsistency({ yieldUnits: 2, yieldUnitWeightGrams: 480 }, 960);
  assert.equal(exact.hasBothValues, true);
  assert.equal(exact.isDivergent, false);
  assert.equal(exact.deltaGrams, 0);

  const divergent = computeYieldConsistency({ yieldUnits: 2, yieldUnitWeightGrams: 480 }, 970);
  assert.equal(divergent.hasBothValues, true);
  assert.equal(divergent.isDivergent, true);
  assert.equal(divergent.expectedTotalGrams, 960);
  assert.equal(divergent.deltaGrams, 10);
  assert.equal(divergent.suggestedUnitWeightGrams, 485);

  const roundingTolerance = computeYieldConsistency({ yieldUnits: 3, yieldUnitWeightGrams: 289 }, 866);
  assert.equal(roundingTolerance.isDivergent, false);

  const incomplete = computeYieldConsistency({ yieldUnits: 2, yieldUnitWeightGrams: null }, 970);
  assert.equal(incomplete.hasBothValues, false);
  assert.equal(incomplete.isDivergent, false);
  assert.equal(incomplete.suggestedUnitWeightGrams, 485);
}

// 27. P1.7: Legacy water rows (e.g. "Água gelada" with null hydration%) stay coherent
// between displayed row %, total hydration math, audit entries, and partial warning.
{
  const legacyCroissant = computeFormulaSummary([
    { name: "Farinha", weightGrams: 500, ingredientType: "flour", isBaseFlour: true },
    { name: "Água gelada", weightGrams: 150, ingredientType: "liquid", hydrationContributionPct: null, isBaseFlour: false },
    { name: "Cold water", weightGrams: 100, ingredientType: null, hydrationContributionPct: null, isBaseFlour: false },
    { name: "Água de flor de laranjeira", weightGrams: 10, ingredientType: "liquid", hydrationContributionPct: null, isBaseFlour: false },
    { name: "Infusão especial", weightGrams: 20, ingredientType: "liquid", hydrationContributionPct: null, isBaseFlour: false },
    { name: "Sal", weightGrams: 10, ingredientType: "salt", isBaseFlour: false },
  ]);

  const chilledWater = legacyCroissant.ingredients[1];
  const coldWaterEn = legacyCroissant.ingredients[2];
  const orangeBlossom = legacyCroissant.ingredients[3];
  const unknownInfusion = legacyCroissant.ingredients[4];

  assert.equal(chilledWater.effectiveHydrationContributionPct, 100);
  assert.equal(chilledWater.effectiveWaterGrams, 150);
  assert.equal(chilledWater.isHydrationUndefined, false);

  assert.equal(coldWaterEn.effectiveHydrationContributionPct, 100);
  assert.equal(coldWaterEn.effectiveWaterGrams, 100);
  assert.equal(coldWaterEn.isHydrationUndefined, false);

  // Aromatic water is explicitly recognized at 0% (not silently 100%)
  assert.equal(orangeBlossom.effectiveHydrationContributionPct, 0);
  assert.equal(orangeBlossom.effectiveWaterGrams, 0);
  assert.equal(orangeBlossom.isHydrationUndefined, false);

  // Unknown liquid without explicit hydration% IS flagged undefined
  assert.equal(unknownInfusion.effectiveHydrationContributionPct, 0);
  assert.equal(unknownInfusion.isHydrationUndefined, true);

  // Total hydration matches the exact sum of displayed row effective water contributions
  assert.equal(legacyCroissant.totalWaterGrams, 250);
  assert.equal(formatPct(legacyCroissant.totalHydrationPct), "50,0%");
  const auditChilled = legacyCroissant.hydrationAudit.find(
    (entry) => entry.name === "Água gelada"
  );
  assert.ok(auditChilled);
  assert.equal(auditChilled.hydrationPct, 100);
  assert.equal(auditChilled.waterGrams, 150);
  assert.deepEqual(
    legacyCroissant.undefinedHydrationItems.map((i) => i.name),
    ["Infusão especial"]
  );
}

console.log("All formula & diff tests passed!");
