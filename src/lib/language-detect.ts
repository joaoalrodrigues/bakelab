import type { AppLocale } from "@/i18n/routing";
import { stripDiacritics } from "./ingredient-defaults";

const PT_STOPWORDS = new Set([
  "de",
  "do",
  "da",
  "dos",
  "das",
  "em",
  "no",
  "na",
  "nos",
  "nas",
  "com",
  "sem",
  "para",
  "por",
  "uma",
  "um",
  "umas",
  "uns",
  "que",
  "ao",
  "aos",
  "ate",
  "mais",
  "muito",
  "pode",
  "faca",
  "misture",
  "adicione",
  "incorpore",
  "deixe",
  "asse",
  "assar",
  "forno",
  "massa",
  "farinha",
  "agua",
  "manteiga",
  "acucar",
  "fermento",
  "leite",
  "ovos",
  "ovo",
  "sal",
  "pao",
  "paes",
  "bolo",
  "torta",
  "biscoito",
  "recheio",
  "cobertura",
  "geladeira",
  "temperatura",
  "ambiente",
  "forma",
  "formas",
  "dobras",
  "descanso",
  "fermentacao",
  "coccao",
  "modelagem",
  "sova",
  "autolise",
  "unidades",
  "minutos",
  "horas",
  "pre-aquecer",
  "pincele",
  "gema",
  "claras",
  "mel",
  "creme",
  "receita",
  "versao",
  "inicial",
  "aumento",
  "toque",
  "baunilha",
]);

const EN_STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "into",
  "until",
  "then",
  "your",
  "that",
  "this",
  "about",
  "after",
  "before",
  "over",
  "under",
  "mix",
  "add",
  "fold",
  "bake",
  "preheat",
  "oven",
  "dough",
  "flour",
  "water",
  "butter",
  "sugar",
  "yeast",
  "milk",
  "eggs",
  "egg",
  "salt",
  "bread",
  "loaf",
  "loaves",
  "cake",
  "tart",
  "cookie",
  "cookies",
  "filling",
  "frosting",
  "fridge",
  "room",
  "temperature",
  "shape",
  "proof",
  "fermentation",
  "autolyse",
  "bulk",
  "knead",
  "stretch",
  "minutes",
  "hours",
  "whole",
  "wheat",
  "rye",
  "honey",
  "cream",
  "vanilla",
  "recipe",
  "initial",
  "version",
  "sourdough",
  "unsalted",
  "salted",
  "heavy",
  "egg yolk",
  "egg white",
]);

const PT_DIACRITICS_REGEX = /[ãõçáéíóúâêôà]/i;

/**
 * Lightweight, deterministic heuristic to detect whether a recipe's content
 * (title, instructions, ingredient names, commit message) is written in
 * Portuguese (`"pt"`) or English (`"en"`).
 *
 * Returns `fallback` when the text is too short or tied.
 */
export function detectRecipeContentLocale(
  input: {
    title?: string | null;
    instructions?: string | null;
    commitMessage?: string | null;
    ingredientNames?: readonly string[];
  },
  fallback: AppLocale = "pt"
): AppLocale {
  const parts: string[] = [];
  if (input.title) parts.push(input.title);
  if (input.commitMessage) parts.push(input.commitMessage);
  if (input.ingredientNames?.length) {
    parts.push(input.ingredientNames.join(" "));
  }
  if (input.instructions) parts.push(input.instructions);

  const combined = parts.join(" ").trim();
  if (!combined) return fallback;

  let ptScore = 0;
  let enScore = 0;

  // Strong Portuguese signal: Portuguese diacritics (ã, õ, ç, é, ê, ô, etc.)
  const diacriticMatches = combined.match(new RegExp(PT_DIACRITICS_REGEX.source, "gi"));
  if (diacriticMatches) {
    ptScore += Math.min(diacriticMatches.length * 1.5, 12);
  }

  // Tokenize words without diacritics
  const tokens = stripDiacritics(combined.toLowerCase())
    .split(/[^a-z]+/)
    .filter((token) => token.length >= 2);

  for (const token of tokens) {
    if (PT_STOPWORDS.has(token)) ptScore += 1;
    if (EN_STOPWORDS.has(token)) enScore += 1;
  }

  // Extra weight for title tokens (helps when instructions are empty)
  if (input.title) {
    const titleTokens = stripDiacritics(input.title.toLowerCase())
      .split(/[^a-z]+/)
      .filter((token) => token.length >= 2);
    for (const token of titleTokens) {
      if (PT_STOPWORDS.has(token)) ptScore += 1.5;
      if (EN_STOPWORDS.has(token)) enScore += 1.5;
    }
  }

  if (ptScore === 0 && enScore === 0) return fallback;
  if (enScore > ptScore) return "en";
  if (ptScore > enScore) return "pt";
  return fallback;
}
