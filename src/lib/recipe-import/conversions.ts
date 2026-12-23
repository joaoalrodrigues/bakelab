/**
 * CURATED VOLUME & UNIT-TO-GRAM CONVERSION TABLE (Recipe Importer)
 * -----------------------------------------------------------------
 * Single source of truth for converting imported measurements (cups, tbsp, tsp,
 * units, pinch) into grams — zero AI guessing.
 *
 * HOW TO ADJUST OR ADD A FACTOR:
 * 1. Find the rule in `CURATED_CONVERSION_RULES` below (or add a new entry).
 * 2. Place MORE SPECIFIC entries BEFORE generic ones (e.g. `powdered_sugar`
 *    MUST stay above `refined_sugar`, `milk_powder` and `condensed_milk` MUST
 *    stay above `milk`, `breadcrumbs` MUST stay above `wheat_flour`).
 * 3. Change the numeric gram factor (`cup`, `tbsp`, `tsp`, `unit`, `ml`, `l`,
 *    `pinch`) in 1 line. Every unit without a rule falls back to
 *    `GENERIC_ESTIMATED_FACTORS` and is ALWAYS flagged as `estimated`.
 * 4. Run `npm run test:core` to verify all import and hydration checks.
 */

import type { ConversionDetail, ImportUnit } from "./types";

export interface ConversionRule {
  id: string;
  label: string;
  synonyms: readonly string[];
  /** Tokens that must NOT appear in the normalized ingredient name. */
  exclude?: readonly string[];
  /** Gram weight per unit (standard metric cup = 240 ml, tbsp = 15 ml, tsp = 5 ml). */
  factors: Partial<Record<ImportUnit, number>>;
}

export const CURATED_CONVERSION_RULES: readonly ConversionRule[] = [
  // ---- Explicit specific entries (evaluated BEFORE generic neighbors) ----
  {
    id: "powdered_sugar",
    label: "Açúcar de confeiteiro",
    synonyms: [
      "acucar de confeiteiro",
      "acucar impalpavel",
      "acucar em po",
      "powdered sugar",
      "icing sugar",
      "confectioners sugar",
    ],
    factors: { cup: 120, tbsp: 8, tsp: 2.5 },
  },
  {
    id: "brown_sugar",
    label: "Açúcar mascavo",
    synonyms: ["acucar mascavo", "brown sugar", "dark brown sugar", "light brown sugar"],
    factors: { cup: 180, tbsp: 11, tsp: 3.7 },
  },
  {
    id: "breadcrumbs",
    label: "Farinha de rosca",
    synonyms: [
      "farinha de rosca",
      "farinha panko",
      "panko",
      "breadcrumbs",
      "bread crumbs",
    ],
    factors: { cup: 110, tbsp: 7, tsp: 2.3 },
  },
  {
    id: "milk_powder",
    label: "Leite em pó",
    synonyms: [
      "leite em po",
      "leite ninho",
      "milk powder",
      "powdered milk",
      "dry milk",
    ],
    factors: { cup: 100, tbsp: 6.5, tsp: 2.2 },
  },
  {
    id: "condensed_milk",
    label: "Leite condensado",
    synonyms: ["leite condensado", "condensed milk", "sweetened condensed milk"],
    factors: { cup: 306, tbsp: 19, tsp: 6.5, ml: 1.28 },
  },
  {
    id: "coconut_milk",
    label: "Leite de coco",
    synonyms: ["leite de coco", "coconut milk"],
    factors: { cup: 240, tbsp: 15, tsp: 5, ml: 1 },
  },
  {
    id: "plant_milk",
    label: "Leite vegetal",
    synonyms: [
      "leite vegetal",
      "leite de aveia",
      "leite de amendoas",
      "leite de amendoa",
      "leite de soja",
      "oat milk",
      "almond milk",
      "soy milk",
      "plant milk",
    ],
    factors: { cup: 240, tbsp: 15, tsp: 5, ml: 1 },
  },
  {
    id: "cocoa_butter",
    label: "Manteiga de cacau",
    synonyms: ["manteiga de cacau", "cocoa butter"],
    factors: { cup: 215, tbsp: 13.5, tsp: 4.5 },
  },
  {
    id: "cocoa_powder",
    label: "Chocolate / Cacau em pó",
    synonyms: [
      "chocolate em po",
      "cacau em po",
      "cacau",
      "achocolatado",
      "cocoa powder",
      "chocolate powder",
      "cocoa",
    ],
    factors: { cup: 90, tbsp: 6, tsp: 2 },
  },
  {
    id: "baking_powder",
    label: "Fermento químico",
    synonyms: [
      "fermento quimico",
      "fermento quimico em po",
      "fermento em po",
      "baking powder",
      "bicarbonato de sodio",
      "bicarbonato",
      "baking soda",
    ],
    factors: { tbsp: 12, tsp: 4, cup: 192 },
  },
  {
    id: "fresh_yeast",
    label: "Fermento biológico fresco",
    synonyms: [
      "fermento biologico fresco",
      "fermento fresco",
      "fresh yeast",
    ],
    factors: { tbsp: 15, tsp: 5 },
  },
  {
    id: "dry_yeast",
    label: "Fermento biológico seco",
    synonyms: [
      "fermento biologico seco instantaneo",
      "fermento biologico seco",
      "fermento seco",
      "instant dry yeast",
      "active dry yeast",
      "instant yeast",
      "dry yeast",
      "yeast",
    ],
    exclude: ["quimico", "fresco", "fresh", "chemical"],
    factors: { tbsp: 9, tsp: 3 },
  },
  {
    id: "egg_white",
    label: "Clara de ovo",
    synonyms: [
      "clara de ovo",
      "claras de ovo",
      "claras",
      "clara",
      "egg white",
      "egg whites",
    ],
    factors: { unit: 30, cup: 240, tbsp: 15 },
  },
  {
    id: "egg_yolk",
    label: "Gema de ovo",
    synonyms: [
      "gema de ovo",
      "gemas de ovo",
      "gemas",
      "gema",
      "egg yolk",
      "egg yolks",
    ],
    factors: { unit: 20, cup: 240, tbsp: 15 },
  },
  {
    id: "whole_egg",
    label: "Ovo inteiro",
    synonyms: [
      "ovo inteiro",
      "ovos inteiros",
      "ovos",
      "ovo",
      "whole egg",
      "eggs",
      "egg",
    ],
    exclude: ["clara", "gema", "white", "yolk"],
    factors: { unit: 50 },
  },
  {
    id: "aromatic_water",
    label: "Água aromática",
    synonyms: [
      "agua de flor de laranjeira",
      "agua de flor",
      "agua de rosas",
      "orange blossom water",
      "rose water",
    ],
    factors: { tbsp: 15, tsp: 5, ml: 1 },
  },

  // ---- Generic staples (exclusions prevent matching specific neighbors above) ----
  {
    id: "wheat_flour",
    label: "Farinha de trigo",
    synonyms: [
      "farinha de trigo",
      "farinha integral",
      "farinha de centeio",
      "farinha",
      "wheat flour",
      "bread flour",
      "all purpose flour",
      "all-purpose flour",
      "whole wheat flour",
      "rye flour",
      "flour",
    ],
    exclude: [
      "rosca",
      "panko",
      "amendoa",
      "almond",
      "arroz",
      "rice",
      "aveia",
      "oat",
      "mandioca",
      "tapioca",
      "milho",
      "corn",
      "grao de bico",
      "chickpea",
    ],
    factors: { cup: 120, tbsp: 7.5, tsp: 2.5 },
  },
  {
    id: "refined_sugar",
    label: "Açúcar refinado",
    synonyms: [
      "acucar refinado",
      "acucar cristal",
      "acucar demerara",
      "acucar",
      "granulated sugar",
      "white sugar",
      "caster sugar",
      "sugar",
    ],
    exclude: [
      "confeiteiro",
      "impalpavel",
      "em po",
      "powdered",
      "icing",
      "confectioners",
      "mascavo",
      "brown",
    ],
    factors: { cup: 200, tbsp: 12.5, tsp: 4.2 },
  },
  {
    id: "butter",
    label: "Manteiga",
    synonyms: [
      "manteiga sem sal",
      "manteiga com sal",
      "manteiga",
      "unsalted butter",
      "salted butter",
      "butter",
    ],
    exclude: [
      "cacau",
      "cocoa",
      "amendoim",
      "peanut",
      "clarificada",
      "clarified",
      "ghee",
    ],
    factors: { cup: 227, tbsp: 14, tsp: 4.7 },
  },
  {
    id: "oil",
    label: "Óleo",
    synonyms: [
      "oleo vegetal",
      "oleo de soja",
      "oleo de canola",
      "oleo de girassol",
      "oleo de milho",
      "oleo de coco",
      "oleo",
      "azeite de oliva",
      "azeite",
      "vegetable oil",
      "olive oil",
      "canola oil",
      "sunflower oil",
      "oil",
    ],
    factors: { cup: 216, tbsp: 13.5, tsp: 4.5, ml: 0.9 },
  },
  {
    id: "honey",
    label: "Mel",
    synonyms: ["mel", "honey"],
    factors: { cup: 340, tbsp: 21, tsp: 7, ml: 1.42 },
  },
  {
    id: "cream",
    label: "Creme de leite",
    synonyms: [
      "creme de leite fresco",
      "creme de leite",
      "nata",
      "heavy cream",
      "whipping cream",
    ],
    factors: { cup: 240, tbsp: 15, tsp: 5, ml: 1 },
  },
  {
    id: "yogurt",
    label: "Iogurte",
    synonyms: ["iogurte natural", "iogurte", "yogurt", "kefir"],
    factors: { cup: 245, tbsp: 15, tsp: 5, ml: 1.02 },
  },
  {
    id: "milk",
    label: "Leite",
    synonyms: [
      "leite integral",
      "leite desnatado",
      "leite semidesnatado",
      "leite",
      "whole milk",
      "skim milk",
      "milk",
    ],
    exclude: [
      "condensado",
      "condensed",
      "po",
      "powder",
      "ninho",
      "coco",
      "coconut",
      "vegetal",
      "aveia",
      "oat",
      "amendoa",
      "almond",
      "soja",
      "soy",
    ],
    factors: { cup: 240, tbsp: 15, tsp: 5, ml: 1 },
  },
  {
    id: "water",
    label: "Água",
    synonyms: ["agua morna", "agua gelada", "agua fria", "agua", "warm water", "cold water", "water"],
    exclude: ["flor", "rosas", "laranjeira", "rose", "blossom"],
    factors: { cup: 240, tbsp: 15, tsp: 5, ml: 1, l: 1000 },
  },
  {
    id: "salt",
    label: "Sal",
    synonyms: [
      "flor de sal",
      "fleur de sel",
      "sal marinho",
      "sal fino",
      "sal rosa",
      "sal",
      "sea salt",
      "salt",
    ],
    exclude: ["sem sal", "unsalted"],
    factors: { tbsp: 18, tsp: 6, pinch: 0.5 },
  },
];

/**
 * Fallback generic densities when an ingredient is NOT in `CURATED_CONVERSION_RULES`.
 * Always surfaced in the review UI as `(estimativa)` / `(estimate)`.
 */
export const GENERIC_ESTIMATED_FACTORS: Partial<Record<ImportUnit, number>> = {
  cup: 240,
  tbsp: 15,
  tsp: 5,
  ml: 1,
  l: 1000,
  pinch: 0.5,
};

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-–—]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsWholePhrase(haystack: string, phrase: string): boolean {
  const cleanPhrase = normalizeText(phrase);
  if (!cleanPhrase) return false;
  const escaped = cleanPhrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`);
  return regex.test(haystack);
}

/**
 * Finds the most specific matching conversion rule for an ingredient name.
 * Evaluates rules strictly in array order and respects `exclude` guards.
 */
export function matchConversionRule(name: string): ConversionRule | null {
  const normalized = normalizeText(name);
  if (!normalized) return null;

  for (const rule of CURATED_CONVERSION_RULES) {
    if (
      rule.exclude &&
      rule.exclude.some((token) => containsWholePhrase(normalized, token))
    ) {
      continue;
    }

    if (rule.synonyms.some((syn) => containsWholePhrase(normalized, syn))) {
      return rule;
    }
  }

  return null;
}

function roundGrams(value: number): number {
  if (value >= 100) return Math.round(value);
  if (value >= 10) return Math.round(value * 10) / 10;
  return Math.round(value * 100) / 100;
}

/**
 * Converts a quantity + unit for an ingredient name into grams.
 * Returns `weightGrams: null` when conversion is unsafe (e.g., unknown unit
 * or generic count unit without a curated rule) — never invents a guess.
 */
export function convertMeasurementToGrams(
  quantity: number | null,
  unit: ImportUnit,
  ingredientName: string
): {
  weightGrams: number | null;
  detail: ConversionDetail | null;
  matchedRule: ConversionRule | null;
} {
  const matchedRule = matchConversionRule(ingredientName);

  if (quantity === null || !Number.isFinite(quantity) || quantity <= 0) {
    return { weightGrams: null, detail: null, matchedRule };
  }

  if (unit === "g") {
    return {
      weightGrams: roundGrams(quantity),
      detail: {
        baseUnit: "g",
        gramsPerUnit: 1,
        confidence: "exact_weight",
        ruleId: matchedRule?.id ?? null,
      },
      matchedRule,
    };
  }

  if (unit === "kg") {
    return {
      weightGrams: roundGrams(quantity * 1000),
      detail: {
        baseUnit: "kg",
        gramsPerUnit: 1000,
        confidence: "exact_weight",
        ruleId: matchedRule?.id ?? null,
      },
      matchedRule,
    };
  }

  if (unit === "unknown") {
    return { weightGrams: null, detail: null, matchedRule };
  }

  const curatedFactor = matchedRule?.factors[unit];
  if (typeof curatedFactor === "number" && curatedFactor > 0) {
    return {
      weightGrams: roundGrams(quantity * curatedFactor),
      detail: {
        baseUnit: unit,
        gramsPerUnit: curatedFactor,
        confidence: "table",
        ruleId: matchedRule?.id ?? null,
      },
      matchedRule,
    };
  }

  const genericFactor = GENERIC_ESTIMATED_FACTORS[unit];
  if (typeof genericFactor === "number" && genericFactor > 0) {
    return {
      weightGrams: roundGrams(quantity * genericFactor),
      detail: {
        baseUnit: unit,
        gramsPerUnit: genericFactor,
        confidence: "estimated",
        ruleId: null,
      },
      matchedRule,
    };
  }

  // `unit` without curated weight (e.g. "2 cenouras" without parenthesized grams): do not guess
  return { weightGrams: null, detail: null, matchedRule };
}
