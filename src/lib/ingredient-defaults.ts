import type { IngredientType } from "./constants";

export interface IngredientConceptRule {
  id: string;
  ingredientType: IngredientType;
  hydrationPct: number;
  /** Synonyms in lowercase without accents (PT, EN, etc.) */
  synonyms: readonly string[];
  /** Optional negative keywords that must NOT appear for this concept to match */
  exclude?: readonly string[];
}

export interface InferredIngredientDefaults {
  ingredientType: IngredientType;
  hydrationContributionPct: number;
  source: "catalog" | "pro_default" | "free_default" | "unknown";
  conceptId: string | null;
  isUnknown: boolean;
}

export function stripDiacritics(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function normalizeForMatch(name: string): string {
  return stripDiacritics(name.trim().toLowerCase()).replace(/\s+/g, " ");
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesSynonym(normalizedName: string, synonym: string): boolean {
  const cleanSyn = normalizeForMatch(synonym);
  if (!cleanSyn) return false;
  const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegex(cleanSyn)}([^a-z0-9]|$)`);
  return pattern.test(normalizedName);
}

/**
 * Minimal obvious water/ice patterns used by the FREE plan default.
 */
const OBVIOUS_WATER_SYNONYMS = [
  "agua",
  "agua filtrada",
  "agua morna",
  "agua gelada",
  "agua fria",
  "water",
  "ice",
  "gelo",
] as const;

const AROMATIC_WATER_EXCLUSIONS = [
  "agua de flor",
  "agua de rosas",
  "agua de laranjeira",
  "orange blossom water",
  "rose water",
] as const;

/**
 * Minimal known liquid names used ONLY to show the non-blocking "água não definida"
 * hint in the FREE plan when hydration is 0%. Does NOT apply any automatic fraction.
 */
const FREE_LIQUID_HINT_SYNONYMS = [
  "leite",
  "milk",
  "ovo",
  "ovos",
  "egg",
  "eggs",
  "clara",
  "claras",
  "egg white",
  "gema",
  "gemas",
  "egg yolk",
  "creme de leite",
  "nata",
  "heavy cream",
  "cream",
  "iogurte",
  "yogurt",
  "kefir",
  "buttermilk",
  "leitelho",
  "suco",
  "sumo",
  "juice",
  "cerveja",
  "beer",
  "vinho",
  "wine",
  "cafe",
  "coffee",
  "cha",
  "tea",
  "caldo",
  "broth",
  "leite condensado",
  "condensed milk",
  "leite de coco",
  "coconut milk",
  "leite vegetal",
  "leite de aveia",
  "oat milk",
  "leite de amendoas",
  "almond milk",
] as const;

/**
 * Multilingual concept catalog for the PRO plan.
 * Ordered from most specific to most general so specific matches win first.
 * Ready to accept additional languages (e.g. Swedish) by adding synonyms.
 */
export const PRO_INGREDIENT_CONCEPTS: readonly IngredientConceptRule[] = [
  // Aromatic waters (0% hydration, other)
  {
    id: "aromatic_water",
    ingredientType: "other",
    hydrationPct: 0,
    synonyms: AROMATIC_WATER_EXCLUSIONS,
  },
  // Specific dairy & plant milks before generic "leite/milk"
  {
    id: "condensed_milk",
    ingredientType: "dairy",
    hydrationPct: 27,
    synonyms: ["leite condensado", "condensed milk"],
  },
  {
    id: "coconut_milk",
    ingredientType: "dairy",
    hydrationPct: 70,
    synonyms: ["leite de coco", "coconut milk"],
  },
  {
    id: "plant_milk",
    ingredientType: "liquid",
    hydrationPct: 89,
    synonyms: [
      "leite vegetal",
      "leite de aveia",
      "leite de amendoas",
      "leite de soja",
      "oat milk",
      "almond milk",
      "soy milk",
      "plant milk",
    ],
  },
  {
    id: "heavy_cream",
    ingredientType: "dairy",
    hydrationPct: 58,
    synonyms: [
      "creme de leite fresco",
      "nata",
      "creme fraiche",
      "heavy cream",
      "whipping cream",
    ],
  },
  {
    id: "uht_cream",
    ingredientType: "dairy",
    hydrationPct: 72,
    synonyms: ["creme de leite", "cream"],
  },
  {
    id: "greek_yogurt",
    ingredientType: "dairy",
    hydrationPct: 78,
    synonyms: ["iogurte grego", "greek yogurt"],
  },
  {
    id: "yogurt",
    ingredientType: "dairy",
    hydrationPct: 85,
    synonyms: ["iogurte", "iogurte natural", "yogurt", "kefir"],
  },
  {
    id: "milk",
    ingredientType: "dairy",
    hydrationPct: 87,
    synonyms: [
      "leite",
      "leite integral",
      "leite desnatado",
      "leite semidesnatado",
      "buttermilk",
      "leitelho",
      "soro de leite",
      "milk",
      "whole milk",
      "skim milk",
    ],
  },
  // Eggs
  {
    id: "egg_white",
    ingredientType: "egg",
    hydrationPct: 88,
    synonyms: ["clara", "claras", "clara de ovo", "claras de ovo", "egg white", "egg whites"],
  },
  {
    id: "egg_yolk",
    ingredientType: "egg",
    hydrationPct: 50,
    synonyms: ["gema", "gemas", "gema de ovo", "gemas de ovo", "egg yolk", "egg yolks"],
  },
  {
    id: "whole_egg",
    ingredientType: "egg",
    hydrationPct: 75,
    synonyms: ["ovo", "ovos", "ovo inteiro", "ovos gelados", "egg", "eggs", "whole egg"],
  },
  // Fats (clarified butter / oils = 0%, butter = 16%)
  {
    id: "oil_fat_zero",
    ingredientType: "fat",
    hydrationPct: 0,
    synonyms: [
      "ghee",
      "manteiga clarificada",
      "clarified butter",
      "azeite",
      "olive oil",
      "oleo",
      "oil",
      "banha",
      "lard",
      "manteiga de cacau",
      "cocoa butter",
    ],
  },
  {
    id: "butter",
    ingredientType: "fat",
    hydrationPct: 16,
    synonyms: ["manteiga", "manteiga sem sal", "manteiga com sal", "butter", "unsalted butter", "salted butter"],
  },
  // Pure liquids
  {
    id: "beer_cider",
    ingredientType: "liquid",
    hydrationPct: 92,
    synonyms: ["cerveja", "beer", "sidra", "cider"],
  },
  {
    id: "juice",
    ingredientType: "liquid",
    hydrationPct: 89,
    synonyms: ["suco", "sumo", "juice"],
  },
  {
    id: "wine",
    ingredientType: "liquid",
    hydrationPct: 86,
    synonyms: ["vinho", "wine"],
  },
  {
    id: "water",
    ingredientType: "liquid",
    hydrationPct: 100,
    synonyms: [
      "agua",
      "water",
      "gelo",
      "ice",
      "cafe",
      "coffee",
      "cha",
      "tea",
    ],
  },
  // Sugars & liquid sweeteners
  {
    id: "liquid_sweetener",
    ingredientType: "sugar",
    hydrationPct: 17,
    synonyms: ["mel", "honey", "melado", "molasses", "maple syrup", "xarope de glucose", "glucose syrup"],
  },
  {
    id: "dry_sugar",
    ingredientType: "sugar",
    hydrationPct: 0,
    synonyms: [
      "acucar",
      "sugar",
      "acucar refinado",
      "acucar cristal",
      "acucar demerara",
      "acucar mascavo",
      "acucar de confeiteiro",
      "powdered sugar",
      "brown sugar",
    ],
  },
  // Flours & dry starches
  {
    id: "flour",
    ingredientType: "flour",
    hydrationPct: 0,
    synonyms: [
      "farinha",
      "flour",
      "farinha de trigo",
      "wheat flour",
      "bread flour",
      "all purpose flour",
      "farinha integral",
      "whole wheat flour",
      "centeio",
      "rye",
      "espelta",
      "spelt",
      "semola",
      "semolina",
      "farinha de amendoas",
      "almond flour",
      "farinha de arroz",
      "rice flour",
      "farinha de aveia",
      "oat flour",
      "amido",
      "starch",
      "polvilho",
    ],
  },
  // Salt (excluding "sem sal" / "unsalted")
  {
    id: "salt",
    ingredientType: "salt",
    hydrationPct: 0,
    synonyms: ["sal", "sal fino", "sal marinho", "flor de sal", "fleur de sel", "sal rosa", "salt", "sea salt"],
    exclude: ["sem sal", "unsalted"],
  },
  // Yeast
  {
    id: "yeast",
    ingredientType: "yeast",
    hydrationPct: 0,
    synonyms: [
      "fermento",
      "fermento biologico",
      "fermento biologico seco",
      "fermento biologico fresco",
      "fermento quimico",
      "bicarbonato",
      "yeast",
      "dry yeast",
      "fresh yeast",
      "baking powder",
      "baking soda",
    ],
  },
];

export function isObviousWaterName(name: string): boolean {
  const normalized = normalizeForMatch(name);
  if (!normalized) return false;
  if (AROMATIC_WATER_EXCLUSIONS.some((ex) => normalized.includes(ex))) {
    return false;
  }
  return OBVIOUS_WATER_SYNONYMS.some((syn) => matchesSynonym(normalized, syn));
}

export function isKnownLiquidHintName(name: string): boolean {
  const normalized = normalizeForMatch(name);
  if (!normalized) return false;
  return FREE_LIQUID_HINT_SYNONYMS.some((syn) =>
    matchesSynonym(normalized, syn)
  );
}

export function isFlourLikeName(name: string): boolean {
  const normalized = normalizeForMatch(name);
  if (!normalized) return false;
  const flourRule = PRO_INGREDIENT_CONCEPTS.find((c) => c.id === "flour");
  if (!flourRule) return false;
  return flourRule.synonyms.some((syn) => matchesSynonym(normalized, syn));
}

export function inferFreeDefaultIngredient(
  name: string
): InferredIngredientDefaults {
  if (isObviousWaterName(name)) {
    return {
      ingredientType: "liquid",
      hydrationContributionPct: 100,
      source: "free_default",
      conceptId: "water",
      isUnknown: false,
    };
  }
  return {
    ingredientType: "other",
    hydrationContributionPct: 0,
    source: "free_default",
    conceptId: null,
    isUnknown: false,
  };
}

export function matchProConcept(name: string): IngredientConceptRule | null {
  const normalized = normalizeForMatch(name);
  if (!normalized) return null;

  for (const concept of PRO_INGREDIENT_CONCEPTS) {
    if (
      concept.exclude &&
      concept.exclude.some((ex) => normalized.includes(ex))
    ) {
      continue;
    }
    if (concept.synonyms.some((syn) => matchesSynonym(normalized, syn))) {
      return concept;
    }
  }
  return null;
}

export function inferProDefaultIngredient(
  name: string,
  userCatalogItem?: {
    ingredientType?: IngredientType | null;
    hydrationContributionPct?: number | null;
  } | null
): InferredIngredientDefaults {
  if (
    userCatalogItem &&
    (userCatalogItem.ingredientType ||
      (userCatalogItem.hydrationContributionPct !== null &&
        userCatalogItem.hydrationContributionPct !== undefined))
  ) {
    const concept = matchProConcept(name);
    return {
      ingredientType:
        userCatalogItem.ingredientType ?? concept?.ingredientType ?? "other",
      hydrationContributionPct:
        userCatalogItem.hydrationContributionPct ??
        concept?.hydrationPct ??
        0,
      source: "catalog",
      conceptId: concept?.id ?? null,
      isUnknown: false,
    };
  }

  const concept = matchProConcept(name);
  if (concept) {
    return {
      ingredientType: concept.ingredientType,
      hydrationContributionPct: concept.hydrationPct,
      source: "pro_default",
      conceptId: concept.id,
      isUnknown: false,
    };
  }

  return {
    ingredientType: "other",
    hydrationContributionPct: 0,
    source: "unknown",
    conceptId: null,
    isUnknown: name.trim().length > 0,
  };
}
