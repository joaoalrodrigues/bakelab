import assert from "node:assert/strict";
import { computeFormulaSummary, formatGrams, formatPct } from "../formula";
import { convertMeasurementToGrams, matchConversionRule } from "../recipe-import/conversions";
import { parseRecipeText } from "../recipe-import/parser";

function runBaselineHydrationCheck() {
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
}

function runSpecificityExclusionTests() {
  // Condensed milk must NOT match plain milk
  assert.equal(matchConversionRule("leite condensado")?.id, "condensed_milk");
  assert.equal(convertMeasurementToGrams(1, "cup", "leite condensado").weightGrams, 306);

  // Milk powder must NOT match plain milk
  assert.equal(matchConversionRule("leite em pó")?.id, "milk_powder");
  assert.equal(convertMeasurementToGrams(1, "cup", "leite em pó").weightGrams, 100);

  // Breadcrumbs must NOT match wheat flour
  assert.equal(matchConversionRule("farinha de rosca")?.id, "breadcrumbs");
  assert.equal(convertMeasurementToGrams(1, "cup", "farinha de rosca").weightGrams, 110);

  // Powdered sugar must have its own factor (120g/cup), NOT refined sugar (200g/cup)
  assert.equal(matchConversionRule("açúcar de confeiteiro")?.id, "powdered_sugar");
  assert.equal(convertMeasurementToGrams(1, "cup", "açúcar de confeiteiro").weightGrams, 120);
  assert.equal(matchConversionRule("açúcar refinado")?.id, "refined_sugar");
  assert.equal(convertMeasurementToGrams(1, "cup", "açúcar refinado").weightGrams, 200);

  // Plain milk and wheat flour still match their own rules
  assert.equal(matchConversionRule("leite integral")?.id, "milk");
  assert.equal(matchConversionRule("farinha de trigo")?.id, "wheat_flour");
  assert.equal(convertMeasurementToGrams(2.5, "cup", "farinha de trigo").weightGrams, 300);

  // Unknown ingredient falls back to generic estimate, flagged as estimated
  const est = convertMeasurementToGrams(1, "cup", "semente de chia exótica");
  assert.equal(est.detail?.confidence, "estimated");
  assert.equal(est.weightGrams, 240);
}

function runMandatoryCarrotCakeExample() {
  const text = `Bolo de cenoura
Rendimento: 12 fatias
Massa:
3 cenouras médias (300 g)
4 ovos
1 xícara de óleo
2 xícaras de açúcar
2 1/2 xícaras de farinha de trigo
1 colher de sopa de fermento químico
Cobertura:
1 xícara de açúcar
1/2 xícara de chocolate em pó
1 colher de sopa de manteiga
Bata no liquidificador a cenoura, os ovos e o óleo. Misture aos secos e asse a 180 °C por 40 minutos.`;

  const draft = parseRecipeText(text, { plan: "PRO", fallbackLocale: "pt" });

  assert.equal(draft.title, "Bolo de cenoura");
  assert.equal(draft.yieldUnits, 12);
  assert.deepEqual(draft.groups, ["Massa", "Cobertura"]);
  assert.equal(draft.unparsedLines.length, 0);
  assert.equal(draft.ingredients.length, 9);

  // Parenthesized weight takes precedence over unit estimate
  const carrots = draft.ingredients[0];
  assert.equal(carrots.groupName, "Massa");
  assert.equal(carrots.weightGrams, 300);
  assert.equal(carrots.conversionConfidence, "exact_weight");
  assert.ok(carrots.warnings.includes("parenthesized_weight"));
  assert.ok(carrots.originalLine.includes("300 g"));

  // 4 eggs -> 200 g (table)
  const eggs = draft.ingredients[1];
  assert.equal(eggs.weightGrams, 200);
  assert.equal(eggs.conversionConfidence, "table");
  assert.equal(eggs.hydrationContributionPct, 75);

  // 1 cup oil -> 216 g (table)
  const oil = draft.ingredients[2];
  assert.equal(oil.weightGrams, 216);
  assert.equal(oil.conversionConfidence, "table");
  assert.equal(oil.ingredientType, "fat");

  // 2 cups sugar -> 400 g (table)
  const sugar1 = draft.ingredients[3];
  assert.equal(sugar1.weightGrams, 400);
  assert.equal(sugar1.conversionConfidence, "table");

  // 2 1/2 cups wheat flour -> 300 g (table)
  const flour = draft.ingredients[4];
  assert.equal(flour.weightGrams, 300);
  assert.equal(flour.conversionConfidence, "table");
  assert.equal(flour.isBaseFlour, true);

  // 1 tbsp baking powder -> 12 g (table)
  const bakingPowder = draft.ingredients[5];
  assert.equal(bakingPowder.weightGrams, 12);
  assert.equal(bakingPowder.conversionConfidence, "table");

  // Cobertura section
  const sugar2 = draft.ingredients[6];
  assert.equal(sugar2.groupName, "Cobertura");
  assert.equal(sugar2.weightGrams, 200);

  const chocolate = draft.ingredients[7];
  assert.equal(chocolate.groupName, "Cobertura");
  assert.equal(chocolate.weightGrams, 45);
  assert.equal(chocolate.conversionConfidence, "table");

  const butter = draft.ingredients[8];
  assert.equal(butter.groupName, "Cobertura");
  assert.equal(butter.weightGrams, 14);
  assert.equal(butter.conversionConfidence, "table");
  assert.equal(butter.hydrationContributionPct, 16);

  assert.equal(
    draft.instructions,
    "Bata no liquidificador a cenoura, os ovos e o óleo. Misture aos secos e asse a 180 °C por 40 minutos."
  );
}

function runUnparsedAndEnglishTests() {
  const ptWeird = parseRecipeText(`Pão teste
Massa:
500 g de farinha de trigo
um punhado de amor
Misture tudo e asse por 30 minutos.`);

  assert.equal(ptWeird.ingredients.length, 1);
  assert.equal(ptWeird.unparsedLines.length, 1);
  assert.equal(ptWeird.unparsedLines[0].originalLine, "um punhado de amor");

  const enText = `Lemon Cake
Yield: 8 slices
For the batter:
1/2 cup powdered sugar
2 tbsp unsalted butter, room temperature
1 ½ cups all-purpose flour
Mix well and bake at 180 C for 35 minutes.`;

  const enDraft = parseRecipeText(enText, { plan: "PRO", fallbackLocale: "en" });
  assert.equal(enDraft.title, "Lemon Cake");
  assert.equal(enDraft.yieldUnits, 8);
  assert.deepEqual(enDraft.groups, ["For the batter"]);
  assert.equal(enDraft.ingredients[0].weightGrams, 60); // 0.5 * 120 powdered sugar
  assert.equal(enDraft.ingredients[1].weightGrams, 28); // 2 * 14 butter
  assert.equal(enDraft.ingredients[1].note, "room temperature");
  assert.equal(enDraft.ingredients[2].weightGrams, 180); // 1.5 * 120 flour

  // FREE vs PRO hydration inference gating on condensed milk
  const freeCond = parseRecipeText("Pudim\n1 xícara de leite condensado", {
    plan: "FREE",
    fallbackLocale: "pt",
  }).ingredients[0];
  assert.equal(freeCond.weightGrams, 306);
  assert.equal(freeCond.hydrationContributionPct, null);
  assert.equal(freeCond.isHydrationUndefined, true);
  assert.ok(freeCond.warnings.includes("undefined_hydration"));

  const proCond = parseRecipeText("Pudim\n1 xícara de leite condensado", {
    plan: "PRO",
    fallbackLocale: "pt",
  }).ingredients[0];
  assert.equal(proCond.weightGrams, 306);
  assert.equal(proCond.hydrationContributionPct, 27);
  assert.equal(proCond.isHydrationUndefined, false);
}

runBaselineHydrationCheck();
runSpecificityExclusionTests();
runMandatoryCarrotCakeExample();
runUnparsedAndEnglishTests();

console.log("All recipe import parser tests (incl. 68,0% hydration & carrot cake) passed!");
