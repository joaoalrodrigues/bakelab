import assert from "node:assert/strict";
import {
  EXPORT_SCHEMA_VERSION,
  sanitizeExportFilename,
  serializeBackupExportJson,
  serializeCatalogExportCsv,
  serializeCatalogExportJson,
  serializeRecipeExportJson,
  serializeRecipeIngredientsCsv,
  toCsv,
  UTF8_BOM,
} from "../export";

function run() {
  // 1. toCsv: UTF-8 BOM + RFC 4180 escaping + custom delimiter
  const csvDefault = toCsv(
    ["Name", "Notes"],
    [
      ["Farinha T65", 'Crosta "crocante", miolo aberto'],
      ["Água", "Linha 1\nLinha 2"],
    ]
  );
  assert.ok(csvDefault.startsWith(UTF8_BOM));
  assert.ok(csvDefault.includes('"Crosta ""crocante"", miolo aberto"'));
  assert.ok(csvDefault.includes('"Linha 1\nLinha 2"'));
  assert.ok(csvDefault.endsWith("\r\n"));

  const csvSemicolon = toCsv(
    ["Ingrediente", "Peso"],
    [["Açúcar; refinado", "100,5"]],
    ";"
  );
  assert.ok(csvSemicolon.startsWith(UTF8_BOM));
  assert.ok(csvSemicolon.includes('"Açúcar; refinado";100,5'));

  // 2. sanitizeExportFilename
  assert.equal(
    sanitizeExportFilename("Pão de Fermentação Natural (75%)!"),
    "pao-de-fermentacao-natural-75"
  );
  assert.equal(sanitizeExportFilename("   ", "fallback"), "fallback");

  // 3. Recipe JSON & CSV serialization (scale + optional costs)
  const sampleRecipe = {
    id: "rec-1",
    title: "Pão Campagne",
    category: "sourdough",
    contentLocale: "pt",
    isPublic: false,
    currentVersionNumber: 2,
    createdAt: "2026-01-01T10:00:00.000Z",
    updatedAt: "2026-02-01T10:00:00.000Z",
    pricing: {
      packagingCostPerBatch: 5,
      laborCostPerBatch: 20,
      overheadPct: 10,
      targetMarginPct: 40,
      salePricePerUnit: 35,
    },
  };

  const sampleVersion = {
    id: "ver-2",
    versionNumber: 2,
    title: "Pão Campagne",
    category: "sourdough",
    commitMessage: "Ajuste de hidratação para 75%",
    instructions: "Autólise 1h, 4 dobras, 14h geladeira.",
    yieldUnits: 2,
    yieldUnitWeightGrams: 885,
    yieldPanSize: null,
    percentageBaseMode: "total_flour",
    showHydration: true,
    prefermentGroups: [],
    createdAt: "2026-02-01T10:00:00.000Z",
    ingredients: [
      {
        id: "ing-1",
        name: "Farinha de trigo",
        weightGrams: 1000,
        pricePerKg: 12,
        isBaseFlour: true,
        groupName: "Massa",
      },
      {
        id: "ing-2",
        name: "Água",
        weightGrams: 750,
        pricePerKg: 0,
        isBaseFlour: false,
        groupName: "Massa",
      },
      {
        id: "ing-3",
        name: "Sal",
        weightGrams: 20,
        pricePerKg: 5,
        isBaseFlour: false,
        groupName: "Massa",
      },
    ],
  };

  const jsonNoCost = JSON.parse(
    serializeRecipeExportJson(sampleRecipe, sampleVersion, {
      scaleFactor: 2,
      includeCosts: false,
      currency: "BRL",
      exportedAt: "2026-03-01T00:00:00.000Z",
    })
  );
  assert.equal(jsonNoCost.schemaVersion, EXPORT_SCHEMA_VERSION);
  assert.equal(jsonNoCost.scaleFactor, 2);
  assert.equal(jsonNoCost.version.summary.totalWeightGrams, 1770);
  assert.equal(jsonNoCost.version.summary.scaledTotalWeightGrams, 3540);
  assert.equal(jsonNoCost.version.summary.totalHydrationPct, 75);
  assert.equal(jsonNoCost.version.summary.totalCost, undefined);
  assert.equal(jsonNoCost.recipe.pricing, undefined);
  assert.equal(jsonNoCost.version.ingredients[0].pricePerKg, undefined);

  const jsonWithCost = JSON.parse(
    serializeRecipeExportJson(sampleRecipe, sampleVersion, {
      scaleFactor: 2,
      includeCosts: true,
      currency: "BRL",
    })
  );
  assert.equal(jsonWithCost.version.summary.totalCost, 12.1);
  assert.equal(jsonWithCost.version.summary.scaledTotalCost, 24.2);
  assert.equal(jsonWithCost.recipe.pricing.salePricePerUnit, 35);
  assert.equal(jsonWithCost.version.ingredients[0].scaledCost, 24);

  const csvPtWithCost = serializeRecipeIngredientsCsv(
    sampleRecipe,
    sampleVersion,
    {
      scaleFactor: 1.5,
      includeCosts: true,
      currency: "BRL",
      locale: "pt",
    }
  );
  assert.ok(csvPtWithCost.startsWith(UTF8_BOM));
  assert.ok(csvPtWithCost.includes("Peso Escalado 1,5x (g)"));
  assert.ok(csvPtWithCost.includes("Preço/kg (BRL)"));
  assert.ok(csvPtWithCost.includes("Farinha de trigo"));
  assert.ok(csvPtWithCost.includes("TOTAL (v2)"));

  const csvEnNoCost = serializeRecipeIngredientsCsv(
    sampleRecipe,
    sampleVersion,
    {
      scaleFactor: 1,
      includeCosts: false,
      currency: "USD",
      locale: "en",
    }
  );
  assert.ok(csvEnNoCost.startsWith(UTF8_BOM));
  assert.ok(csvEnNoCost.includes("Baker's %"));
  assert.equal(csvEnNoCost.includes("Price/kg"), false);

  // 4. Catalog CSV & JSON
  const catalogItems = [
    {
      id: "cat-1",
      name: "Farinha T65",
      normalizedName: "farinha t65",
      pricePerKg: 14.5,
      ingredientType: "flour",
      hydrationContributionPct: 0,
      updatedAt: "2026-02-10T12:00:00.000Z",
    },
    {
      id: "cat-2",
      name: "Leite integral",
      normalizedName: "leite integral",
      pricePerKg: 6.2,
      ingredientType: "dairy",
      hydrationContributionPct: 87,
      updatedAt: "2026-02-11T12:00:00.000Z",
    },
  ];

  const catalogCsv = serializeCatalogExportCsv(catalogItems, {
    currency: "BRL",
    locale: "pt",
  });
  assert.ok(catalogCsv.startsWith(UTF8_BOM));
  assert.ok(catalogCsv.includes("Farinha T65;farinha t65;flour;14,5;0;"));

  const catalogJson = JSON.parse(
    serializeCatalogExportJson(catalogItems, {
      currency: "BRL",
      exportedAt: "2026-03-01T00:00:00.000Z",
    })
  );
  assert.equal(catalogJson.schemaVersion, EXPORT_SCHEMA_VERSION);
  assert.equal(catalogJson.count, 2);
  assert.equal(catalogJson.items[0].pricePerKg, 14.5);

  // 5. Full backup JSON
  const backupJson = JSON.parse(
    serializeBackupExportJson({
      user: {
        id: "u1",
        name: "Ana Padeira",
        username: "anapadeira",
        email: "ana@example.com",
        currency: "BRL",
        plan: "PRO",
        locale: "pt",
        bakeryName: "Forno da Ana",
      },
      recipes: [
        {
          ...sampleRecipe,
          versions: [sampleVersion],
          bakeLogs: [],
        },
      ],
      catalog: catalogItems,
      exportedAt: "2026-03-01T00:00:00.000Z",
    })
  );
  assert.equal(backupJson.schemaVersion, EXPORT_SCHEMA_VERSION);
  assert.equal(backupJson.counts.recipes, 1);
  assert.equal(backupJson.counts.versions, 1);
  assert.equal(backupJson.counts.catalogItems, 2);
  assert.equal(backupJson.user.bakeryName, "Forno da Ana");

  console.log("All export serializer tests passed!");
}

run();
