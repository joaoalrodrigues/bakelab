import type { AppLocale } from "@/i18n/routing";
import type { IngredientType, UserPlan } from "@/lib/constants";
import { detectRecipeContentLocale } from "@/lib/language-detect";
import { parseIngredientLine } from "./parser";
import type {
  ParsedImportDraft,
  ParsedIngredientLine,
  ParsedRecipeTimes,
  UnparsedLine,
} from "./types";

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCharCode(code) : _;
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : _;
    });
}

function cleanText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return decodeHtmlEntities(raw.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

export function formatIsoDuration(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toUpperCase();
  const match =
    /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(trimmed);
  if (!match) return null;

  const days = match[1] ? Number.parseInt(match[1], 10) : 0;
  const hours = match[2] ? Number.parseInt(match[2], 10) : 0;
  const minutes = match[3] ? Number.parseInt(match[3], 10) : 0;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} d`);
  if (hours > 0) parts.push(`${hours} h`);
  if (minutes > 0) parts.push(`${minutes} min`);
  return parts.length > 0 ? parts.join(" ") : null;
}

function isRecipeType(node: Record<string, unknown>): boolean {
  const rawType = node["@type"];
  if (typeof rawType === "string") {
    return rawType.toLowerCase() === "recipe" || rawType.toLowerCase().endsWith("/recipe");
  }
  if (Array.isArray(rawType)) {
    return rawType.some(
      (entry) =>
        typeof entry === "string" &&
        (entry.toLowerCase() === "recipe" || entry.toLowerCase().endsWith("/recipe"))
    );
  }
  return false;
}

function findRecipeNodes(value: unknown, out: Array<Record<string, unknown>>): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) {
      findRecipeNodes(item, out);
    }
    return;
  }

  const obj = value as Record<string, unknown>;
  if (isRecipeType(obj)) {
    out.push(obj);
    return;
  }

  if (Array.isArray(obj["@graph"])) {
    for (const node of obj["@graph"]) {
      findRecipeNodes(node, out);
    }
  }
}

function extractAuthor(rawAuthor: unknown): string | null {
  if (!rawAuthor) return null;
  if (typeof rawAuthor === "string") return cleanText(rawAuthor) || null;
  if (Array.isArray(rawAuthor)) {
    const names = rawAuthor
      .map((entry) => extractAuthor(entry))
      .filter((v): v is string => Boolean(v));
    return names.length > 0 ? names.join(", ") : null;
  }
  if (typeof rawAuthor === "object") {
    const obj = rawAuthor as Record<string, unknown>;
    if (typeof obj.name === "string") return cleanText(obj.name) || null;
  }
  return null;
}

function extractYield(rawYield: unknown): {
  yieldUnits: number | null;
  yieldRaw: string | null;
} {
  if (typeof rawYield === "number" && Number.isFinite(rawYield) && rawYield > 0) {
    return { yieldUnits: Math.round(rawYield), yieldRaw: String(rawYield) };
  }
  const text = Array.isArray(rawYield)
    ? rawYield.map((v) => cleanText(v)).find(Boolean) ?? ""
    : cleanText(rawYield);
  if (!text) return { yieldUnits: null, yieldRaw: null };

  const numMatch = /(\d+)/.exec(text);
  return {
    yieldUnits: numMatch ? Number.parseInt(numMatch[1], 10) : null,
    yieldRaw: text,
  };
}

function extractInstructions(rawInstructions: unknown): string {
  if (!rawInstructions) return "";
  if (typeof rawInstructions === "string") {
    return cleanText(rawInstructions);
  }
  if (!Array.isArray(rawInstructions)) {
    if (typeof rawInstructions === "object") {
      const obj = rawInstructions as Record<string, unknown>;
      const directText = cleanText(obj.text ?? obj.name);
      if (directText) return directText;
      if (obj.itemListElement) {
        return extractInstructions(obj.itemListElement);
      }
    }
    return "";
  }

  const lines: string[] = [];
  for (const step of rawInstructions) {
    if (typeof step === "string") {
      const t = cleanText(step);
      if (t) lines.push(t);
      continue;
    }
    if (!step || typeof step !== "object") continue;
    const obj = step as Record<string, unknown>;
    const typeVal = String(obj["@type"] ?? "").toLowerCase();

    if (typeVal === "howtosection") {
      const sectionTitle = cleanText(obj.name);
      if (sectionTitle) {
        lines.push(`${sectionTitle}:`);
      }
      if (obj.itemListElement) {
        const subText = extractInstructions(obj.itemListElement);
        if (subText) lines.push(subText);
      }
      continue;
    }

    const directText = cleanText(obj.text ?? obj.name);
    if (directText) {
      lines.push(directText);
      continue;
    }

    // Valid schema.org nested form: HowToStep -> itemListElement -> HowToDirection { text }
    if (obj.itemListElement) {
      const nestedText = extractInstructions(obj.itemListElement);
      if (nestedText) lines.push(nestedText);
    }
  }

  return lines.join("\n").trim();
}

function extractCanonicalUrl(html: string, baseUrl: string): string | null {
  const match =
    /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["'][^>]*>/i.exec(
      html
    ) ??
    /<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["'][^>]*>/i.exec(
      html
    );
  if (!match) return null;
  try {
    const resolved = new URL(decodeHtmlEntities(match[1].trim()), baseUrl);
    if (resolved.protocol === "http:" || resolved.protocol === "https:") {
      return resolved.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export interface ExtractRecipeFromHtmlOptions {
  finalUrl: string;
  fallbackLocale?: AppLocale;
  plan?: UserPlan;
  userCatalogMap?: ReadonlyMap<
    string,
    {
      ingredientType?: IngredientType | null;
      hydrationContributionPct?: number | null;
    }
  >;
}

/**
 * Extracts a `schema.org/Recipe` JSON-LD block from HTML and parses ingredients
 * through the exact same deterministic parser used by Phase 1.
 *
 * SECURITY / POLICY:
 * - Never scrapes visual HTML as fallback.
 * - Explicitly ignores `image` / third-party photos.
 * - Always records source URL (finalUrl) and declared author.
 */
export function extractRecipeFromJsonLdHtml(
  html: string,
  options: ExtractRecipeFromHtmlOptions
): ParsedImportDraft | null {
  const scriptRegex =
    /<script\b[^>]*\btype\s*=\s*(?:["']application\/ld\+json(?:\s*;[^"']*)?["']|application\/ld\+json(?=\s|\/?>))[^>]*>([\s\S]*?)<\/script>/gi;
  const recipeNodes: Array<Record<string, unknown>> = [];

  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    const rawJson = match[1].trim();
    if (!rawJson) continue;
    try {
      const parsed = JSON.parse(rawJson);
      findRecipeNodes(parsed, recipeNodes);
    } catch {
      // Ignore malformed JSON-LD script blocks and continue checking remaining blocks
    }
  }

  const recipe = recipeNodes[0];
  if (!recipe) {
    return null;
  }

  // Note: `recipe.image` is intentionally ignored — never copy third-party photos
  const title = cleanText(recipe.name);
  const { yieldUnits, yieldRaw } = extractYield(recipe.recipeYield);
  const sourceAuthor = extractAuthor(recipe.author);
  const canonicalFromPage = extractCanonicalUrl(html, options.finalUrl);
  const sourceUrl = options.finalUrl || canonicalFromPage || null;

  const times: ParsedRecipeTimes = {
    prep: formatIsoDuration(recipe.prepTime),
    cook: formatIsoDuration(recipe.cookTime),
    rest: null,
    total: formatIsoDuration(recipe.totalTime),
  };

  const rawIngredients = Array.isArray(recipe.recipeIngredient)
    ? recipe.recipeIngredient
    : Array.isArray(recipe.ingredients)
      ? recipe.ingredients
      : [];

  const ingredients: ParsedIngredientLine[] = [];
  const unparsedLines: UnparsedLine[] = [];
  let ingCounter = 0;
  let unparsedCounter = 0;

  for (const entry of rawIngredients) {
    const line = cleanText(entry);
    if (!line) continue;

    const result = parseIngredientLine(line, {
      groupName: null,
      plan: options.plan,
      userCatalogMap: options.userCatalogMap,
      idPrefix: "url-ing",
      index: ingCounter,
    });

    if (result.parsed) {
      ingCounter += 1;
      ingredients.push(result.ingredient);
    } else {
      unparsedCounter += 1;
      unparsedLines.push({
        ...result.unparsed,
        id: `url-unp-${unparsedCounter}`,
      });
    }
  }

  const instructions = extractInstructions(recipe.recipeInstructions);

  const contentLocale: AppLocale = detectRecipeContentLocale(
    {
      title,
      instructions,
      ingredientNames: ingredients.map((i) => i.name),
    },
    options.fallbackLocale ?? "pt"
  );

  return {
    source: "url",
    sourceUrl,
    sourceAuthor,
    title,
    category: "breads",
    contentLocale,
    yieldUnits,
    yieldRaw,
    times,
    groups: [],
    ingredients,
    unparsedLines,
    instructions,
  };
}
