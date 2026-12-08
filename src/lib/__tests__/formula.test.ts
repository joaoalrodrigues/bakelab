import assert from "node:assert/strict";
import {
  computeFormulaSummary,
  scaleFactorFromTargetWeight,
  formatGrams,
  formatPct,
} from "../formula";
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

console.log("All formula & diff tests passed!");
