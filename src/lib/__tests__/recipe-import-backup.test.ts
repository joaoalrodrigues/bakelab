import assert from "node:assert/strict";
import { serializeBackupExportJson } from "../export";
import { computeFormulaSummary, formatGrams, formatPct } from "../formula";
import {
  backupRecipeToImportDraft,
  validateBackupJson,
} from "../recipe-import/backup-validator";
import { parseRecipeText } from "../recipe-import/parser";

function runRegressionGates() {
  // 1. Mandatory 68,0% hydration check
  const summary = computeFormulaSummary([
    {
      name: "Farinha de trigo",
      weightGrams: 500,
      isBaseFlour: true,
      ingredientType: "flour",
      hydrationContributionPct: 0,
    },
    {
      name: "Água",
      weightGrams: 150,
      isBaseFlour: false,
      ingredientType: "liquid",
      hydrationContributionPct: 100,
    },
    {
      name: "Leite",
      weightGrams: 200,
      isBaseFlour: false,
      ingredientType: "dairy",
      hydrationContributionPct: 87,
    },
    {
      name: "Sal",
      weightGrams: 10,
      isBaseFlour: false,
      ingredientType: "salt",
      hydrationContributionPct: 0,
    },
    {
      name: "Levain",
      weightGrams: 100,
      isBaseFlour: false,
      ingredientType: "preferment",
      isPreferment: true,
      prefermentHydrationPct: 100,
    },
  ]);

  assert.equal(formatPct(summary.totalHydrationPct, "pt-BR"), "68,0%");
  assert.equal(formatGrams(summary.totalFlourGrams, { locale: "pt-BR" }), "550 g");
  assert.equal(formatPct(summary.saltTotalFlourPct, "pt-BR"), "1,8%");
  assert.equal(formatGrams(summary.totalWeightGrams, { locale: "pt-BR" }), "960 g");

  // 2. Mandatory carrot cake parser regression check
  const cake = parseRecipeText(
    [
      "Bolo de cenoura",
      "Rendimento: 12 fatias",
      "Massa:",
      "3 cenouras médias (300 g)",
      "4 ovos",
      "1 xícara de óleo",
      "2 xícaras de açúcar",
      "2 1/2 xícaras de farinha de trigo",
      "1 colher de sopa de fermento químico",
      "Cobertura:",
      "1 xícara de açúcar",
      "1/2 xícara de chocolate em pó",
      "1 colher de sopa de manteiga",
      "Bata no liquidificador a cenoura, os ovos e o óleo. Misture aos secos e asse a 180 °C por 40 minutos.",
    ].join("\n"),
    { plan: "PRO", fallbackLocale: "pt" }
  );
  assert.equal(cake.title, "Bolo de cenoura");
  assert.equal(cake.yieldUnits, 12);
  assert.deepEqual(cake.groups, ["Massa", "Cobertura"]);
  assert.equal(cake.ingredients[0].weightGrams, 300);
  assert.equal(cake.ingredients[4].weightGrams, 300);
}

function runBackupRoundTripTests() {
  const backupJson = serializeBackupExportJson({
    user: {
      id: "u1",
      name: "Ana Padeira",
      username: "ana",
      email: "ana@example.com",
      currency: "SEK",
      plan: "PRO",
      locale: "pt",
      bakeryName: "Forno da Ana",
    },
    recipes: [
      {
        id: "r1",
        title: "Pão Campagne Teste",
        category: "Fermentação Natural",
        contentLocale: "pt",
        isPublic: true,
        currentVersionNumber: 2,
        createdAt: "2026-12-01T10:00:00.000Z",
        updatedAt: "2026-12-15T10:00:00.000Z",
        versions: [
          {
            id: "v1",
            versionNumber: 1,
            title: "Pão Campagne Teste",
            category: "Fermentação Natural",
            commitMessage: "v1",
            instructions: "Versão antiga",
            yieldUnits: 1,
            yieldUnitWeightGrams: 900,
            yieldPanSize: null,
            percentageBaseMode: "total_flour",
            showHydration: true,
            prefermentGroups: [],
            createdAt: "2026-12-01T10:00:00.000Z",
            ingredients: [
              {
                name: "Farinha de trigo",
                weightGrams: 500,
                isBaseFlour: true,
                ingredientType: "flour",
                hydrationContributionPct: 0,
              },
            ],
          },
          {
            id: "v2",
            versionNumber: 2,
            title: "Pão Campagne Teste",
            category: "Fermentação Natural",
            commitMessage: "Ajuste hidratação",
            instructions: "Misture e asse a 240 °C.",
            yieldUnits: 2,
            yieldUnitWeightGrams: 480,
            yieldPanSize: null,
            percentageBaseMode: "total_flour",
            showHydration: true,
            prefermentGroups: [],
            createdAt: "2026-12-15T10:00:00.000Z",
            ingredients: [
              {
                name: "Farinha de trigo",
                weightGrams: 500,
                groupName: "Massa",
                isBaseFlour: true,
                ingredientType: "flour",
                hydrationContributionPct: 0,
              },
              {
                name: "Água",
                weightGrams: 150,
                groupName: "Massa",
                isBaseFlour: false,
                ingredientType: "liquid",
                hydrationContributionPct: 100,
              },
              {
                name: "Leite",
                weightGrams: 200,
                groupName: "Massa",
                isBaseFlour: false,
                ingredientType: "dairy",
                hydrationContributionPct: 87,
              },
              {
                name: "Sal",
                weightGrams: 10,
                groupName: "Massa",
                isBaseFlour: false,
                ingredientType: "salt",
                hydrationContributionPct: 0,
              },
              {
                name: "Levain",
                weightGrams: 100,
                groupName: "Massa",
                isBaseFlour: false,
                ingredientType: "preferment",
                isPreferment: true,
                prefermentHydrationPct: 100,
              },
            ],
          },
        ],
        bakeLogs: [],
      },
    ],
    catalog: [],
    exportedAt: "2026-12-22T12:00:00.000Z",
  });

  const result = validateBackupJson(backupJson, {
    existingTitles: ["pao campagne teste"],
    fallbackLocale: "pt",
  });

  assert.equal(result.ok, true);
  assert.equal(result.schemaVersion, 1);
  assert.equal(result.isLegacyVersionless, false);
  assert.equal(result.recipes.length, 1);

  const rec = result.recipes[0];
  assert.equal(rec.title, "Pão Campagne Teste");
  assert.equal(rec.category, "sourdough");
  assert.equal(rec.versionCount, 2);
  assert.equal(rec.ingredientCount, 5);
  assert.equal(rec.originalIsPublic, true);
  assert.equal(rec.isDuplicate, true);
  assert.equal(formatGrams(rec.computedTotalWeightGrams, { locale: "pt-BR" }), "960 g");
  assert.equal(formatPct(rec.computedTotalHydrationPct, "pt-BR"), "68,0%");

  // Converts cleanly into the shared RecipeImportReview draft format
  const reviewDraft = backupRecipeToImportDraft(rec);
  assert.equal(reviewDraft.source, "backup");
  assert.equal(reviewDraft.ingredients.length, 5);
  assert.deepEqual(reviewDraft.groups, ["Massa"]);
}

function runLegacyAndErrorTests() {
  // Legacy backup without `schemaVersion` is accepted as v1
  const legacyJson = JSON.stringify({
    recipes: [
      {
        title: "Brioche Legado",
        category: "breads",
        isPublic: false,
        versions: [
          {
            versionNumber: 1,
            instructions: "Sovar bem.",
            ingredients: [
              { name: "Farinha", weightGrams: 500, isBaseFlour: true, ingredientType: "flour" },
            ],
          },
        ],
      },
    ],
  });
  const legacyResult = validateBackupJson(legacyJson);
  assert.equal(legacyResult.ok, true);
  assert.equal(legacyResult.isLegacyVersionless, true);
  assert.equal(legacyResult.schemaVersion, 1);

  // Unknown future schemaVersion is rejected strictly (no partial import)
  const unknownVer = validateBackupJson(
    JSON.stringify({ schemaVersion: 99, recipes: [] })
  );
  assert.equal(unknownVer.ok, false);
  assert.equal(unknownVer.code, "unsupported_version");

  // Corrupted JSON is rejected cleanly
  const badJson = validateBackupJson("{not valid json");
  assert.equal(badJson.ok, false);
  assert.equal(badJson.code, "invalid_json");

  // Missing recipes array rejected cleanly
  const wrongFormat = validateBackupJson(
    JSON.stringify({ schemaVersion: 1, hello: "world" })
  );
  assert.equal(wrongFormat.ok, false);
  assert.equal(wrongFormat.code, "missing_recipes");

  // Invalid recipe entry rejects the whole file (zero partial silent import)
  const partialBad = validateBackupJson(
    JSON.stringify({
      schemaVersion: 1,
      recipes: [
        {
          title: "Valid Recipe",
          versions: [
            {
              versionNumber: 1,
              ingredients: [{ name: "Farinha", weightGrams: 500 }],
            },
          ],
        },
        {
          title: "",
          versions: [],
        },
      ],
    })
  );
  assert.equal(partialBad.ok, false);
  assert.equal(partialBad.code, "invalid_recipe_entry");
}

runRegressionGates();
runBackupRoundTripTests();
runLegacyAndErrorTests();

console.log("All backup JSON import tests (incl. 68,0% hydration & carrot cake) passed!");
