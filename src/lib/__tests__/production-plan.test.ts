import assert from "node:assert/strict";
import {
  buildIngredientChecklistKey,
  buildPrefermentChecklistKey,
  buildProductionPlanCsv,
  computePlannerChecklistStats,
  consolidateProductionPlan,
  resolveItemScaleFactor,
  type PlannerItemInput,
  type PlannerRecipeSource,
} from "../production-plan";

function makeSourdoughRecipe(): PlannerRecipeSource {
  return {
    id: "rec-sourdough",
    title: "Pão Campagne",
    category: "sourdough",
    currentVersionNumber: 2,
    yieldUnits: 2,
    yieldUnitWeightGrams: 950,
    yieldPanSize: null,
    percentageBaseMode: "total_flour",
    showHydration: true,
    prefermentGroups: [],
    ingredients: [
      {
        name: "Farinha de Trigo",
        weightGrams: 1000,
        pricePerKg: 10,
        ingredientType: "flour",
        isBaseFlour: true,
      },
      {
        name: "Água",
        weightGrams: 700,
        pricePerKg: 0,
        ingredientType: "liquid",
        hydrationContributionPct: 100,
        isBaseFlour: false,
      },
      {
        name: "Levain Natural",
        weightGrams: 200,
        ingredientType: "preferment",
        isBaseFlour: false,
        isPreferment: true,
        prefermentType: "levain",
        prefermentHydrationPct: 100,
      },
      {
        name: "Sal Marinho",
        weightGrams: 22,
        pricePerKg: 8,
        ingredientType: "salt",
        isBaseFlour: false,
        isSalt: true,
      },
    ],
  };
}

function makeFocacciaRecipe(): PlannerRecipeSource {
  return {
    id: "rec-focaccia",
    title: "Focaccia Alecrim",
    category: "breads",
    currentVersionNumber: 1,
    yieldUnits: 4,
    yieldUnitWeightGrams: 450,
    yieldPanSize: "40x30cm",
    percentageBaseMode: "total_flour",
    showHydration: true,
    prefermentGroups: ["Poolish"],
    ingredients: [
      {
        name: "Farinha de Trigo",
        weightGrams: 200,
        pricePerKg: 10,
        groupName: "Poolish",
        ingredientType: "flour",
        isBaseFlour: true,
      },
      {
        name: "Água",
        weightGrams: 200,
        pricePerKg: 0,
        groupName: "Poolish",
        ingredientType: "liquid",
        hydrationContributionPct: 100,
        isBaseFlour: false,
      },
      {
        name: "farinha de trigo",
        weightGrams: 800,
        pricePerKg: 10,
        groupName: "Massa",
        ingredientType: "flour",
        isBaseFlour: true,
      },
      {
        name: "Água",
        weightGrams: 550,
        pricePerKg: 0,
        groupName: "Massa",
        ingredientType: "liquid",
        hydrationContributionPct: 100,
        isBaseFlour: false,
      },
      {
        name: "Azeite Extra Virgem",
        weightGrams: 60,
        pricePerKg: 80,
        groupName: "Massa",
        ingredientType: "fat",
        isBaseFlour: false,
      },
      {
        name: "Sal Marinho",
        weightGrams: 20,
        pricePerKg: 8,
        groupName: "Massa",
        ingredientType: "salt",
        isBaseFlour: false,
        isSalt: true,
      },
    ],
  };
}

function run() {
  const sourdough = makeSourdoughRecipe();
  const focaccia = makeFocacciaRecipe();

  // 1. Scale factor resolution: targetUnits overrides scaleFactor when yieldUnits is set
  assert.equal(
    resolveItemScaleFactor({
      recipe: sourdough,
      targetUnits: 6,
      scaleFactor: 1,
    }),
    3
  );
  // Falls back to scaleFactor when targetUnits is omitted
  assert.equal(
    resolveItemScaleFactor({
      recipe: sourdough,
      scaleFactor: 2.5,
      targetUnits: null,
    }),
    2.5
  );
  // Falls back to scaleFactor when recipe has no yieldUnits
  assert.equal(
    resolveItemScaleFactor({
      recipe: { yieldUnits: null },
      scaleFactor: 1.5,
      targetUnits: 10,
    }),
    1.5
  );

  // 2. Mode: separate_preferments
  const items: PlannerItemInput[] = [
    {
      recipeId: sourdough.id,
      recipe: sourdough,
      targetUnits: 4, // yieldUnits=2 -> scaleFactor=2
    },
    {
      recipeId: focaccia.id,
      recipe: focaccia,
      scaleFactor: 0.5, // yieldUnits=4 -> effectiveUnits=2
    },
  ];

  const sep = consolidateProductionPlan(items, {
    mode: "separate_preferments",
    locale: "pt",
    currency: "BRL",
  });

  assert.equal(sep.totalRecipes, 2);
  assert.equal(sep.totalUnits, 6); // 4 + 2
  assert.equal(sep.hasPreferments, true);
  assert.equal(sep.preferments.length, 2);

  // Check Levain preferment (200g * 2 = 400g -> 200g flour + 200g water)
  const levain = sep.preferments.find((p) => p.normalizedName === "levain natural");
  assert.ok(levain);
  assert.equal(levain.key, buildPrefermentChecklistKey("levain natural"));
  assert.equal(levain.totalWeightGrams, 400);
  assert.equal(levain.flourGrams, 200);
  assert.equal(levain.waterGrams, 200);
  assert.equal(levain.hydrationPct, 100);
  // Flour cost for levain: 0.2kg * 10 = 2.00
  assert.ok(levain.estimatedCost !== null);
  assert.ok(Math.abs(levain.estimatedCost - 2) < 0.001);

  // Check Poolish preferment group ((200+200) * 0.5 = 200g)
  const poolish = sep.preferments.find((p) => p.normalizedName === "poolish");
  assert.ok(poolish);
  assert.equal(poolish.totalWeightGrams, 200);
  assert.equal(poolish.flourGrams, 100);
  assert.equal(poolish.waterGrams, 100);
  assert.equal(poolish.subIngredients.length, 2);

  // Check consolidated non-preferment ingredients:
  // Farinha de Trigo: 1000*2 (sourdough) + 800*0.5 (focaccia Massa) = 2400g
  const flourSep = sep.ingredients.find(
    (i) => i.normalizedName === "farinha de trigo"
  );
  assert.ok(flourSep);
  assert.equal(flourSep.key, buildIngredientChecklistKey("farinha de trigo"));
  assert.equal(flourSep.totalWeightGrams, 2400);
  assert.equal(flourSep.sources.length, 2);
  assert.ok(flourSep.estimatedCost !== null);
  assert.ok(Math.abs(flourSep.estimatedCost - 24) < 0.001);

  // Sal Marinho: 22*2 + 20*0.5 = 54g
  const saltSep = sep.ingredients.find((i) => i.normalizedName === "sal marinho");
  assert.ok(saltSep);
  assert.equal(saltSep.totalWeightGrams, 54);

  // Total weight: sourdough (1922*2=3844) + focaccia (1830*0.5=915) = 4759g
  assert.equal(sep.totalWeightGrams, 4759);

  // Total cost:
  // Sourdough (scale 2): flour 2kg*10=20 + water 0 + levain (0.2kg*10=2) + salt (0.044kg*8=0.352) = 22.352
  // Focaccia (scale 0.5): flour 0.5kg*10=5 + water 0 + azeite (0.03kg*80=2.4) + salt (0.01kg*8=0.08) = 7.48
  // Total = 29.832
  assert.ok(sep.totalEstimatedCost !== null);
  assert.ok(Math.abs(sep.totalEstimatedCost - 29.832) < 0.001);
  assert.equal(sep.hasPricing, true);
  assert.equal(sep.hasCompletePricing, true);

  // 3. Mode: decompose_to_raw
  const raw = consolidateProductionPlan(items, {
    mode: "decompose_to_raw",
    locale: "pt",
    currency: "BRL",
  });

  assert.equal(raw.totalWeightGrams, 4759);
  assert.ok(raw.totalEstimatedCost !== null);
  assert.ok(Math.abs(raw.totalEstimatedCost - 29.832) < 0.001);

  // Farinha de Trigo in decompose_to_raw:
  // Sourdough: 2000g (base) + 200g (from levain) = 2200g
  // Focaccia: 100g (from Poolish) + 400g (Massa) = 500g
  // Total flour = 2700g
  const flourRaw = raw.ingredients.find(
    (i) => i.normalizedName === "farinha de trigo"
  );
  assert.ok(flourRaw);
  assert.equal(flourRaw.totalWeightGrams, 2700);
  assert.ok(flourRaw.estimatedCost !== null);
  assert.ok(Math.abs(flourRaw.estimatedCost - 27) < 0.001);

  // Água in decompose_to_raw:
  // Sourdough: 1400g + 200g (from levain) = 1600g
  // Focaccia: 100g (Poolish) + 275g (Massa) = 375g
  // Total water = 1975g
  const waterRaw = raw.ingredients.find((i) => i.normalizedName === "água");
  assert.ok(waterRaw);
  assert.equal(waterRaw.totalWeightGrams, 1975);

  // Sum of all raw ingredient weights should equal total batch weight
  const sumRawWeights = raw.ingredients.reduce(
    (acc, ing) => acc + ing.totalWeightGrams,
    0
  );
  assert.ok(Math.abs(sumRawWeights - 4759) < 0.01);

  // 4. CSV generation (PT uses ; and comma decimals + UTF-8 BOM)
  const csvPt = buildProductionPlanCsv(sep, {
    planName: "Fornada Sábado; Especial",
    locale: "pt",
    currency: "BRL",
    checkedKeys: [flourSep.key],
  });
  assert.ok(csvPt.startsWith("\uFEFF"));
  assert.ok(csvPt.includes('"Fornada Sábado; Especial"'));
  assert.ok(csvPt.includes("Seção;Item;Peso (g);Peso (kg);Custo estimado (BRL);Conferido;Receitas"));
  assert.ok(csvPt.includes("Pré-fermento;Levain Natural;400,0;0,400;2,00;Não;Pão Campagne"));
  assert.ok(csvPt.includes("Ingrediente;Farinha de Trigo;2400,0;2,400;24,00;Sim;Pão Campagne / Focaccia Alecrim"));

  // CSV generation (EN uses , and dot decimals + UTF-8 BOM)
  const csvEn = buildProductionPlanCsv(raw, {
    planName: "Saturday Bake",
    locale: "en",
    currency: "USD",
    checkedKeys: new Set([waterRaw.key]),
  });
  assert.ok(csvEn.startsWith("\uFEFF"));
  assert.ok(csvEn.includes("Section,Item,Weight (g),Weight (kg),Estimated Cost (USD),Checked,Recipes"));
  assert.ok(csvEn.includes("Ingredient,Farinha de Trigo,2700.0,2.700,27.00,No,Pão Campagne / Focaccia Alecrim"));
  assert.ok(csvEn.includes("Ingredient,Água,1975.0,1.975,0.00,Yes,Pão Campagne / Focaccia Alecrim"));

  // 5. Empty plan edge case
  const empty = consolidateProductionPlan([], { mode: "separate_preferments" });
  assert.equal(empty.totalRecipes, 0);
  assert.equal(empty.totalWeightGrams, 0);
  assert.equal(empty.totalUnits, null);
  assert.equal(empty.totalEstimatedCost, null);
  assert.equal(empty.hasPricing, false);
  assert.equal(empty.hasPreferments, false);

  // 6. P1.5: checklist counts include preferments consistently in separate_preferments mode
  // sep has 2 preferments + consolidated ingredients
  const expectedSepTotal = sep.preferments.length + sep.ingredients.length;
  const statsNone = computePlannerChecklistStats(sep, "separate_preferments", []);
  assert.equal(statsNone.totalItems, expectedSepTotal);
  assert.equal(statsNone.checkedItems, 0);
  assert.equal(statsNone.pendingItems, expectedSepTotal);
  assert.equal(statsNone.pendingPreferments, sep.preferments.length);
  assert.equal(statsNone.pendingIngredients, sep.ingredients.length);
  assert.equal(statsNone.progressPct, 0);

  // Checking 1 preferment reduces pendingPreferments and pendingItems equally
  const statsOnePref = computePlannerChecklistStats(
    sep,
    "separate_preferments",
    [levain.key]
  );
  assert.equal(statsOnePref.checkedItems, 1);
  assert.equal(statsOnePref.pendingItems, expectedSepTotal - 1);
  assert.equal(statsOnePref.pendingPreferments, sep.preferments.length - 1);
  assert.equal(statsOnePref.pendingIngredients, sep.ingredients.length);

  // In decompose_to_raw mode preferments are read-only reference cards, not checklist items
  const statsRaw = computePlannerChecklistStats(raw, "decompose_to_raw", [
    levain.key,
    waterRaw.key,
  ]);
  assert.equal(statsRaw.totalItems, raw.ingredients.length);
  assert.equal(statsRaw.checkedItems, 1);
  assert.equal(statsRaw.pendingPreferments, 0);
  assert.equal(statsRaw.pendingItems, raw.ingredients.length - 1);

  console.log("production-plan.test.ts: ALL PASSED");
}

run();
