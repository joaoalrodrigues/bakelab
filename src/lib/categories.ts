import type { AppLocale } from "@/i18n/routing";
import { stripDiacritics } from "./ingredient-defaults";

export const CATEGORY_KEYS = [
  "breads",
  "sourdough",
  "pastry",
  "viennoiserie",
  "cakes_tarts",
  "cookies",
  "pasta_pizza",
] as const;

export type CategoryKey = (typeof CATEGORY_KEYS)[number];

/**
 * Maps legacy Portuguese category strings, English category labels, and
 * canonical keys to their stable database key.
 */
const CATEGORY_ALIAS_MAP: Record<string, CategoryKey> = {
  // breads
  breads: "breads",
  bread: "breads",
  paes: "breads",
  pao: "breads",

  // sourdough
  sourdough: "sourdough",
  "fermentacao natural": "sourdough",
  "fermentacao-natural": "sourdough",
  levain: "sourdough",
  "natural fermentation": "sourdough",

  // pastry
  pastry: "pastry",
  confeitaria: "pastry",
  patisserie: "pastry",

  // viennoiserie
  viennoiserie: "viennoiserie",

  // cakes_tarts
  cakes_tarts: "cakes_tarts",
  "cakes-tarts": "cakes_tarts",
  "cakes & tarts": "cakes_tarts",
  "cakes and tarts": "cakes_tarts",
  "bolos & tortas": "cakes_tarts",
  "bolos e tortas": "cakes_tarts",
  bolos: "cakes_tarts",
  tortas: "cakes_tarts",

  // cookies
  cookies: "cookies",
  biscoitos: "cookies",
  biscoito: "cookies",
  biscuits: "cookies",

  // pasta_pizza
  pasta_pizza: "pasta_pizza",
  "pasta-pizza": "pasta_pizza",
  "pasta & pizza": "pasta_pizza",
  "pasta and pizza": "pasta_pizza",
  "massas & pizzas": "pasta_pizza",
  "massas e pizzas": "pasta_pizza",
  massas: "pasta_pizza",
  pizzas: "pasta_pizza",
  pizza: "pasta_pizza",
};

/**
 * All database values that represent a given category key (canonical key +
 * legacy stored Portuguese label), so queries remain compatible even before
 * backfill completes.
 */
export const CATEGORY_LEGACY_PT_LABELS: Record<CategoryKey, string> = {
  breads: "Pães",
  sourdough: "Fermentação Natural",
  pastry: "Confeitaria",
  viennoiserie: "Viennoiserie",
  cakes_tarts: "Bolos & Tortas",
  cookies: "Biscoitos",
  pasta_pizza: "Massas & Pizzas",
};

export const CATEGORY_EN_LABELS: Record<CategoryKey, string> = {
  breads: "Breads",
  sourdough: "Sourdough",
  pastry: "Pastry",
  viennoiserie: "Viennoiserie",
  cakes_tarts: "Cakes & Tarts",
  cookies: "Cookies",
  pasta_pizza: "Pasta & Pizza",
};

export function normalizeCategoryKey(raw?: string | null): CategoryKey | null {
  if (!raw) return null;
  const cleaned = stripDiacritics(raw.trim().toLowerCase()).replace(/\s+/g, " ");
  return CATEGORY_ALIAS_MAP[cleaned] ?? null;
}

/**
 * Converts any known label or key to the stable DB category key. Unknown custom
 * values are returned trimmed as-is so legacy user data is never lost.
 */
export function toStoredCategory(raw?: string | null): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  return normalizeCategoryKey(trimmed) ?? trimmed;
}

/**
 * Returns every DB value that should match when filtering by a category key or
 * label (e.g. `["sourdough", "Fermentação Natural"]`).
 */
export function expandCategoryFilterValues(raw?: string | null): string[] {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || trimmed === "all" || trimmed === "Todas" || trimmed === "All") {
    return [];
  }
  const key = normalizeCategoryKey(trimmed);
  if (!key) return [trimmed];
  return [key, CATEGORY_LEGACY_PT_LABELS[key], CATEGORY_EN_LABELS[key]];
}

/**
 * Matches a search query against category names in all supported languages and
 * returns matching DB filter values (canonical key + legacy labels).
 */
export function findMatchingCategoryValues(query: string): string[] {
  const q = stripDiacritics(query.trim().toLowerCase());
  if (q.length < 2) return [];
  const results = new Set<string>();
  for (const key of CATEGORY_KEYS) {
    const ptLabel = stripDiacritics(CATEGORY_LEGACY_PT_LABELS[key].toLowerCase());
    const enLabel = stripDiacritics(CATEGORY_EN_LABELS[key].toLowerCase());
    if (key.includes(q) || ptLabel.includes(q) || enLabel.includes(q)) {
      results.add(key);
      results.add(CATEGORY_LEGACY_PT_LABELS[key]);
      results.add(CATEGORY_EN_LABELS[key]);
    }
  }
  return Array.from(results);
}

/**
 * Fallback helper for non-React contexts (e.g. metadata or emails) to display
 * a translated category label. Components should prefer `t("categories." + key)`.
 */
export function getCategoryDisplayLabel(
  category: string,
  locale: AppLocale
): string {
  const key = normalizeCategoryKey(category);
  if (!key) return category;
  return locale === "pt"
    ? CATEGORY_LEGACY_PT_LABELS[key]
    : CATEGORY_EN_LABELS[key];
}
