import type { IngredientType, PrefermentType } from "./constants";

export interface IngredientConceptRule {
  id: string;
  ingredientType: IngredientType;
  prefermentType?: PrefermentType;
  hydrationPct: number;
  /** Synonyms in lowercase without accents (PT, EN, etc.) */
  synonyms: readonly string[];
  /** Optional negative keywords that must NOT appear for this concept to match */
  exclude?: readonly string[];
  /** Optional substring-safe negative keywords used for cross-language search */
  searchExclude?: readonly string[];
}

export interface IngredientSearchSpec {
  terms: string[];
  excludeTerms: string[];
}

export interface InferredIngredientDefaults {
  ingredientType: IngredientType;
  prefermentType?: PrefermentType;
  hydrationContributionPct: number;
  source: "catalog" | "basic_catalog" | "pro_default" | "free_default" | "unknown";
  conceptId: string | null;
  isUnknown: boolean;
  /** True when a preferment's hydration% comes from a type default (must be surfaced & editable). */
  isDefaultHydration?: boolean;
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

const AROMATIC_WATER_EXCLUSIONS = [
  "agua de flor",
  "agua de rosas",
  "agua de laranjeira",
  "orange blossom water",
  "rose water",
] as const;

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

const PREFERMENT_FALSE_POSITIVE_EXCLUSIONS = [
  "pao de",
  "pao com",
  "bread",
  "loaf",
  "aroma",
  "essencia",
  "flavor",
  "flavour",
  "extrato",
  "extract",
  "sabor",
  "farinha para",
  "farinha de",
  "flour for",
  "desidratado",
  "desidratada",
  "dried",
  "dry",
  "powder",
  "em po",
  "biscoito",
  "cookie",
  "cracker",
  "bolo",
  "cake",
  "torta",
  "tart",
  "panqueca",
  "pancake",
  "waffle",
  "muffin",
  "brioche",
  "focaccia",
  "pizza",
  "baguete",
  "baguette",
  "ciabatta",
] as const;

/**
 * Shared Basic System Catalog (FREE and PRO plans).
 * Covers the most common baking/pastry staples with type + water fraction.
 * Prices per kg are NEVER pre-filled.
 */
export const BASIC_INGREDIENT_CONCEPTS: readonly IngredientConceptRule[] = [
  {
    id: "aromatic_water",
    ingredientType: "other",
    hydrationPct: 0,
    synonyms: AROMATIC_WATER_EXCLUSIONS,
  },
  // Preferments (PT & EN). Hydration is flagged as an editable type default,
  // never silently locked — users can edit it directly on the row.
  {
    id: "preferment_levain",
    ingredientType: "preferment",
    prefermentType: "levain",
    hydrationPct: 100,
    synonyms: [
      "levain",
      "levain liquido",
      "massa madre",
      "massa mae",
      "fermento natural",
      "fermento natural ativo",
      "sourdough starter",
      "liquid starter",
      "levain starter",
      "starter",
    ],
    exclude: [
      ...PREFERMENT_FALSE_POSITIVE_EXCLUSIONS,
      "duro",
      "stiff",
      "rigido",
      "lievito",
      "iscas",
    ],
  },
  {
    id: "preferment_levain_stiff",
    ingredientType: "preferment",
    prefermentType: "levain",
    hydrationPct: 50,
    synonyms: [
      "levain duro",
      "levain rigido",
      "stiff starter",
      "stiff levain",
      "pasta madre",
      "lievito madre",
    ],
    exclude: PREFERMENT_FALSE_POSITIVE_EXCLUSIONS,
  },
  {
    id: "preferment_poolish",
    ingredientType: "preferment",
    prefermentType: "poolish",
    hydrationPct: 100,
    synonyms: ["poolish"],
    exclude: PREFERMENT_FALSE_POSITIVE_EXCLUSIONS,
  },
  {
    id: "preferment_biga",
    ingredientType: "preferment",
    prefermentType: "biga",
    hydrationPct: 50,
    synonyms: ["biga"],
    exclude: PREFERMENT_FALSE_POSITIVE_EXCLUSIONS,
  },
  {
    id: "preferment_esponja",
    ingredientType: "preferment",
    prefermentType: "esponja",
    hydrationPct: 65,
    synonyms: ["esponja", "sponge"],
    exclude: [
      ...PREFERMENT_FALSE_POSITIVE_EXCLUSIONS,
      "sponge cake",
      "bolo esponja",
      "pao de lo",
      "ladyfinger",
      "savoiardi",
      "toffee",
      "pudding",
      "candy",
      "doce",
      "marshmallow",
    ],
  },
  // Flours (wheat, whole wheat, rye)
  {
    id: "basic_flour",
    ingredientType: "flour",
    hydrationPct: 0,
    synonyms: [
      "farinha de trigo",
      "farinha integral",
      "farinha de centeio",
      "farinha",
      "wheat flour",
      "bread flour",
      "all purpose flour",
      "whole wheat flour",
      "rye flour",
      "flour",
    ],
    exclude: [
      "amendoa",
      "amendoas",
      "almond",
      "almonds",
      "arroz",
      "rice",
      "aveia",
      "oat",
      "oats",
      "rosca",
    ],
  },
  // Water
  {
    id: "water",
    ingredientType: "liquid",
    hydrationPct: 100,
    synonyms: OBVIOUS_WATER_SYNONYMS,
  },
  // Dairy basics (milk 87%, yogurt 85%, cream 58%)
  {
    id: "yogurt",
    ingredientType: "dairy",
    hydrationPct: 85,
    synonyms: ["iogurte", "iogurte natural", "yogurt", "kefir"],
    exclude: ["grego", "greek"],
  },
  {
    id: "cream",
    ingredientType: "dairy",
    hydrationPct: 58,
    synonyms: ["creme de leite", "creme de leite fresco", "nata", "heavy cream", "whipping cream"],
    exclude: ["caixinha", "uht", "20%"],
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
      "milk",
      "whole milk",
      "skim milk",
    ],
    exclude: [
      "condensado",
      "condensed",
      "coco",
      "coconut",
      "vegetal",
      "plant",
      "aveia",
      "oat",
      "amendoa",
      "almond",
      "soja",
      "soy",
      "po",
      "powder",
      "leitelho",
      "buttermilk",
      "soro",
      "creme de leite",
      "chocolate ao leite",
      "milk chocolate",
    ],
    searchExclude: [
      "condensado",
      "condensed",
      "coco",
      "coconut",
      "vegetal",
      "plant",
      "aveia",
      "oat",
      "amendoa",
      "amêndoa",
      "almond",
      "soja",
      "soy",
      "em po",
      "em pó",
      "powder",
      "leitelho",
      "buttermilk",
      "soro",
      "creme de leite",
      "chocolate ao leite",
      "milk chocolate",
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
  // Fats (butter 16%, oil 0%)
  {
    id: "oil",
    ingredientType: "fat",
    hydrationPct: 0,
    synonyms: ["oleo", "azeite", "banha", "oil", "olive oil", "lard", "ghee", "manteiga clarificada", "clarified butter"],
  },
  {
    id: "butter",
    ingredientType: "fat",
    hydrationPct: 16,
    synonyms: ["manteiga", "manteiga sem sal", "manteiga com sal", "butter", "unsalted butter", "salted butter"],
    exclude: ["clarificada", "clarified", "cacau", "cocoa"],
  },
  // Sugars & Honey
  {
    id: "honey",
    ingredientType: "sugar",
    hydrationPct: 17,
    synonyms: ["mel", "honey"],
  },
  {
    id: "sugar",
    ingredientType: "sugar",
    hydrationPct: 0,
    synonyms: [
      "acucar",
      "acucar refinado",
      "acucar cristal",
      "acucar demerara",
      "acucar mascavo",
      "acucar de confeiteiro",
      "sugar",
      "powdered sugar",
      "brown sugar",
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
      "fermento fresco",
      "fermento seco",
      "fermento quimico",
      "yeast",
      "dry yeast",
      "fresh yeast",
      "instant yeast",
      "instant dry yeast",
      "active dry yeast",
      "fermento biologico seco instantaneo",
    ],
  },
  // Cocoa & Chocolate (0%, other)
  {
    id: "cocoa_chocolate",
    ingredientType: "other",
    hydrationPct: 0,
    synonyms: [
      "cacau",
      "cacau em po",
      "cocoa",
      "cocoa powder",
      "chocolate",
      "chocolate amargo",
      "chocolate meio amargo",
      "chocolate ao leite",
      "chocolate branco",
    ],
  },
];

/**
 * Extended PRO-only concept catalog for items beyond the basic system catalog.
 * Ready to accept additional languages (e.g. Swedish) by adding synonyms.
 */
export const PRO_EXTRA_INGREDIENT_CONCEPTS: readonly IngredientConceptRule[] = [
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
    id: "uht_cream",
    ingredientType: "dairy",
    hydrationPct: 72,
    synonyms: ["creme de leite caixinha", "creme de leite uht", "creme de leite 20%"],
  },
  {
    id: "greek_yogurt",
    ingredientType: "dairy",
    hydrationPct: 78,
    synonyms: ["iogurte grego", "greek yogurt"],
  },
  {
    id: "buttermilk",
    ingredientType: "dairy",
    hydrationPct: 87,
    synonyms: ["buttermilk", "leitelho", "soro de leite"],
  },
  {
    id: "creme_fraiche",
    ingredientType: "dairy",
    hydrationPct: 58,
    synonyms: ["creme fraiche"],
  },
  {
    id: "cocoa_butter",
    ingredientType: "fat",
    hydrationPct: 0,
    synonyms: ["manteiga de cacau", "cocoa butter"],
  },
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
    id: "coffee_tea",
    ingredientType: "liquid",
    hydrationPct: 100,
    synonyms: ["cafe", "coffee", "cha", "tea"],
  },
  {
    id: "liquid_sweetener",
    ingredientType: "sugar",
    hydrationPct: 17,
    synonyms: ["melado", "molasses", "maple syrup", "xarope de glucose", "glucose syrup"],
  },
  {
    id: "specialty_flour",
    ingredientType: "flour",
    hydrationPct: 0,
    synonyms: [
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
  {
    id: "bicarbonate",
    ingredientType: "yeast",
    hydrationPct: 0,
    synonyms: ["bicarbonato", "baking powder", "baking soda"],
  },
];

export const PRO_INGREDIENT_CONCEPTS: readonly IngredientConceptRule[] = [
  ...PRO_EXTRA_INGREDIENT_CONCEPTS,
  ...BASIC_INGREDIENT_CONCEPTS,
];

/**
 * Extended liquid names outside the basic catalog, used ONLY to show the
 * non-blocking "água não definida" hint in the FREE plan when hydration is 0%.
 */
const FREE_LIQUID_HINT_SYNONYMS = [
  "leite condensado",
  "condensed milk",
  "leite de coco",
  "coconut milk",
  "leite vegetal",
  "leite de aveia",
  "oat milk",
  "leite de amendoas",
  "almond milk",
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
] as const;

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
  return PRO_INGREDIENT_CONCEPTS.filter((c) => c.ingredientType === "flour").some(
    (rule) => rule.synonyms.some((syn) => matchesSynonym(normalized, syn))
  );
}

function matchConceptList(
  name: string,
  concepts: readonly IngredientConceptRule[]
): IngredientConceptRule | null {
  const normalized = normalizeForMatch(name);
  if (!normalized) return null;

  for (const concept of concepts) {
    if (
      concept.exclude &&
      concept.exclude.some((ex) => matchesSynonym(normalized, ex))
    ) {
      continue;
    }
    if (concept.synonyms.some((syn) => matchesSynonym(normalized, syn))) {
      return concept;
    }
  }
  return null;
}

export function matchBasicConcept(name: string): IngredientConceptRule | null {
  return matchConceptList(name, BASIC_INGREDIENT_CONCEPTS);
}

export function matchProConcept(name: string): IngredientConceptRule | null {
  return matchConceptList(name, PRO_INGREDIENT_CONCEPTS);
}

/**
 * Builds a bilingual (pt/en) search specification for a query with explicit
 * compound-term exclusions so plain terms like `"leite"` / `"milk"` return
 * symmetrical equivalents without pulling in `"leite condensado"`,
 * `"leitelho"` / `"buttermilk"`, `"leite vegetal"`, `"creme de leite"`, or
 * `"chocolate ao leite"`.
 */
export function getIngredientSearchSpec(query: string): IngredientSearchSpec {
  const trimmed = query.trim();
  const normalized = normalizeForMatch(trimmed);
  if (normalized.length < 2) {
    return { terms: [], excludeTerms: [] };
  }

  const eligibleConcepts = PRO_INGREDIENT_CONCEPTS.filter((concept) => {
    if (!concept.exclude) return true;
    return !concept.exclude.some((ex) => matchesSynonym(normalized, ex));
  });

  // Pass 1: exact synonym match takes precedence so generic words (e.g. "leite",
  // "milk") never pull in compound concepts that happen to contain that word.
  let matchedConcepts = eligibleConcepts.filter((concept) =>
    concept.synonyms.some((syn) => normalizeForMatch(syn) === normalized)
  );

  // Pass 2: word-boundary match for phrases containing a synonym.
  if (matchedConcepts.length === 0) {
    matchedConcepts = eligibleConcepts.filter((concept) =>
      concept.synonyms.some((syn) => {
        const cleanSyn = normalizeForMatch(syn);
        return cleanSyn.length >= 4 && matchesSynonym(normalized, cleanSyn);
      })
    );
  }

  // Pass 3: partial substring fallback for longer incomplete queries.
  if (matchedConcepts.length === 0 && normalized.length >= 4) {
    matchedConcepts = eligibleConcepts.filter((concept) =>
      concept.synonyms.some((syn) =>
        normalizeForMatch(syn).includes(normalized)
      )
    );
  }

  const terms = new Set<string>();
  const excludeTerms = new Set<string>();

  if (matchedConcepts.length > 0) {
    for (const concept of matchedConcepts) {
      for (const syn of concept.synonyms) {
        const cleanSyn = normalizeForMatch(syn);
        if (cleanSyn) terms.add(cleanSyn);
      }
      if (concept.searchExclude) {
        for (const ex of concept.searchExclude) {
          const cleanEx = ex.trim().toLowerCase();
          if (cleanEx) excludeTerms.add(cleanEx);
        }
      }
    }
    // Avoid keeping a user's accented/cased query if it doesn't add info;
    // keep raw normalized query only if no concept term covers it.
    if (!terms.has(normalized)) {
      terms.add(normalized);
    }
  } else {
    terms.add(trimmed.toLowerCase());
    if (normalized !== trimmed.toLowerCase()) {
      terms.add(normalized);
    }
  }

  return {
    terms: Array.from(terms),
    excludeTerms: Array.from(excludeTerms),
  };
}

/**
 * Expands a search query with bilingual (pt/en) ingredient synonyms from the
 * shared concept catalog so searching `"butter"` finds `"manteiga"` and vice
 * versa.
 */
export function expandIngredientSearchTerms(query: string): string[] {
  return getIngredientSearchSpec(query).terms;
}

/**
 * Checks whether text matches a search specification (case/accent-insensitive)
 * while respecting compound exclusions.
 */
export function matchesIngredientSearchSpec(
  text: string,
  spec: IngredientSearchSpec
): boolean {
  if (spec.terms.length === 0) return false;
  const cleanText = normalizeForMatch(text);
  if (!cleanText) return false;
  const hasMatch = spec.terms.some((term) => {
    const cleanTerm = normalizeForMatch(term);
    if (!cleanTerm) return false;
    return cleanText.includes(cleanTerm);
  });
  if (!hasMatch) return false;
  if (spec.excludeTerms.length > 0) {
    const isExcluded = spec.excludeTerms.some((ex) => {
      const cleanEx = normalizeForMatch(ex);
      if (!cleanEx) return false;
      return cleanText.includes(cleanEx);
    });
    if (isExcluded) return false;
  }
  return true;
}

/**
 * Resolves a recipe ingredient's searchability against a pre-expanded list of
 * bilingual terms (used by client-side filtering in RecipeDashboard).
 */
export function matchesIngredientSearchTerms(
  ingredientName: string,
  expandedTerms: readonly string[],
  excludeTerms: readonly string[] = []
): boolean {
  return matchesIngredientSearchSpec(ingredientName, {
    terms: [...expandedTerms],
    excludeTerms: [...excludeTerms],
  });
}

/**
 * Resolves defaults for FREE plan users:
 * - Matches the shared Basic System Catalog (staples).
 * - Unknown names stay "other" / 0% for per-recipe manual definition.
 */
export function inferFreeDefaultIngredient(
  name: string
): InferredIngredientDefaults {
  const basic = matchBasicConcept(name);
  if (basic) {
    return {
      ingredientType: basic.ingredientType,
      ...(basic.prefermentType ? { prefermentType: basic.prefermentType } : {}),
      hydrationContributionPct: basic.hydrationPct,
      source: "basic_catalog",
      conceptId: basic.id,
      isUnknown: false,
      ...(basic.ingredientType === "preferment"
        ? { isDefaultHydration: true }
        : {}),
    };
  }
  return {
    ingredientType: "other",
    hydrationContributionPct: 0,
    source: "free_default",
    conceptId: null,
    isUnknown: name.trim().length > 0,
  };
}

/**
 * Resolves defaults for PRO plan users:
 * 1. User's custom "Meus Insumos" catalog
 * 2. Shared Basic System Catalog
 * 3. Extended PRO Catalog
 */
export function inferProDefaultIngredient(
  name: string,
  userCatalogItem?: {
    ingredientType?: IngredientType | null;
    hydrationContributionPct?: number | null;
  } | null
): InferredIngredientDefaults {
  const basic = matchBasicConcept(name);
  const proConcept = basic ?? matchConceptList(name, PRO_EXTRA_INGREDIENT_CONCEPTS);

  if (
    userCatalogItem &&
    (userCatalogItem.ingredientType ||
      (userCatalogItem.hydrationContributionPct !== null &&
        userCatalogItem.hydrationContributionPct !== undefined))
  ) {
    return {
      ingredientType:
        userCatalogItem.ingredientType ?? proConcept?.ingredientType ?? "other",
      ...(proConcept?.prefermentType
        ? { prefermentType: proConcept.prefermentType }
        : {}),
      hydrationContributionPct:
        userCatalogItem.hydrationContributionPct ??
        proConcept?.hydrationPct ??
        0,
      source: "catalog",
      conceptId: proConcept?.id ?? null,
      isUnknown: false,
    };
  }

  if (basic) {
    return {
      ingredientType: basic.ingredientType,
      ...(basic.prefermentType ? { prefermentType: basic.prefermentType } : {}),
      hydrationContributionPct: basic.hydrationPct,
      source: "basic_catalog",
      conceptId: basic.id,
      isUnknown: false,
      ...(basic.ingredientType === "preferment"
        ? { isDefaultHydration: true }
        : {}),
    };
  }

  if (proConcept) {
    return {
      ingredientType: proConcept.ingredientType,
      ...(proConcept.prefermentType
        ? { prefermentType: proConcept.prefermentType }
        : {}),
      hydrationContributionPct: proConcept.hydrationPct,
      source: "pro_default",
      conceptId: proConcept.id,
      isUnknown: false,
      ...(proConcept.ingredientType === "preferment"
        ? { isDefaultHydration: true }
        : {}),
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
