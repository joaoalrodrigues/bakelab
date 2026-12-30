import type { AppLocale } from "@/i18n/routing";
import type { IngredientType, UserPlan } from "@/lib/constants";
import { detectDefaultIsSalt, normalizeIngredientName } from "@/lib/formula";
import {
  inferFreeDefaultIngredient,
  inferProDefaultIngredient,
} from "@/lib/ingredient-defaults";
import { detectRecipeContentLocale } from "@/lib/language-detect";
import { convertMeasurementToGrams } from "./conversions";
import type {
  ImportLineWarning,
  ImportSource,
  ImportUnit,
  ParsedImportDraft,
  ParsedIngredientLine,
  ParsedRecipeTimes,
  UnparsedLine,
} from "./types";

const UNICODE_FRACTIONS: Record<string, string> = {
  "½": "1/2",
  "¼": "1/4",
  "¾": "3/4",
  "⅓": "1/3",
  "⅔": "2/3",
  "⅕": "1/5",
  "⅖": "2/5",
  "⅗": "3/5",
  "⅘": "4/5",
  "⅙": "1/6",
  "⅚": "5/6",
  "⅛": "1/8",
  "⅜": "3/8",
  "⅝": "5/8",
  "⅞": "7/8",
};

const UNIT_ALIASES: ReadonlyArray<{
  unit: ImportUnit;
  patterns: readonly string[];
}> = [
  {
    unit: "tbsp",
    patterns: [
      "colheres de sopa",
      "colher de sopa",
      "colheres sopa",
      "colher sopa",
      "col\\.\\s*de\\s*sopa",
      "c\\.\\s*sopa",
      "cs",
      "tablespoons",
      "tablespoon",
      "tbsp",
      "tbs",
    ],
  },
  {
    unit: "tsp",
    patterns: [
      "colheres de cha",
      "colher de cha",
      "colheres cha",
      "colher cha",
      "col\\.\\s*de\\s*cha",
      "c\\.\\s*cha",
      "cc",
      "teaspoons",
      "teaspoon",
      "tsp",
    ],
  },
  {
    unit: "cup",
    patterns: [
      "xicaras de cha",
      "xicara de cha",
      "xicaras",
      "xicara",
      "xic\\.",
      "xic",
      "cups",
      "cup",
    ],
  },
  {
    unit: "kg",
    patterns: ["quilogramas", "quilograma", "quilos", "quilo", "kilograms", "kilogram", "kg"],
  },
  {
    unit: "g",
    patterns: ["gramas", "grama", "grams", "gram", "grs", "gr", "g"],
  },
  {
    unit: "ml",
    patterns: ["mililitros", "mililitro", "milliliters", "milliliter", "ml"],
  },
  {
    unit: "l",
    patterns: ["litros", "litro", "liters", "liter", "l"],
  },
  {
    unit: "pinch",
    patterns: ["pitadas", "pitada", "pinches", "pinch"],
  },
  {
    unit: "unit",
    patterns: ["unidades", "unidade", "units", "unit", "unid\\.", "un\\.", "un"],
  },
];

const BUILT_UNIT_REGEX = (() => {
  const allPatterns = UNIT_ALIASES.flatMap((entry) =>
    entry.patterns.map((p) => p)
  );
  allPatterns.sort((a, b) => b.length - a.length);
  return new RegExp(`^(${allPatterns.join("|")})(?=$|\\s|[.,;)])`, "i");
})();

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function normalizeForMatch(value: string): string {
  return stripAccents(value).toLowerCase().replace(/\s+/g, " ").trim();
}

function replaceUnicodeFractions(raw: string): string {
  let out = raw;
  for (const [glyph, ascii] of Object.entries(UNICODE_FRACTIONS)) {
    out = out.replace(new RegExp(`(\\d)${glyph}`, "g"), `$1 ${ascii}`);
    out = out.replaceAll(glyph, ascii);
  }
  return out;
}

function parseLeadingQuantity(input: string): {
  quantity: number | null;
  rest: string;
} {
  const normalized = replaceUnicodeFractions(input.trim());

  // Mixed fraction: "2 1/2"
  const mixed = /^(\d+)\s+(\d+)\s*\/\s*(\d+)(?=\s|$)/.exec(normalized);
  if (mixed) {
    const whole = Number.parseInt(mixed[1], 10);
    const num = Number.parseInt(mixed[2], 10);
    const den = Number.parseInt(mixed[3], 10);
    if (den > 0) {
      return {
        quantity: whole + num / den,
        rest: normalized.slice(mixed[0].length).trim(),
      };
    }
  }

  // Simple fraction: "1/2"
  const frac = /^(\d+)\s*\/\s*(\d+)(?=\s|$)/.exec(normalized);
  if (frac) {
    const num = Number.parseInt(frac[1], 10);
    const den = Number.parseInt(frac[2], 10);
    if (den > 0) {
      return {
        quantity: num / den,
        rest: normalized.slice(frac[0].length).trim(),
      };
    }
  }

  // Decimal or integer: "1,5", "1.5", "300"
  const numMatch = /^(\d+(?:[.,]\d+)?)(?=\s|[a-zA-Z]|$)/.exec(normalized);
  if (numMatch) {
    const parsed = Number.parseFloat(numMatch[1].replace(",", "."));
    if (Number.isFinite(parsed) && parsed > 0) {
      return {
        quantity: parsed,
        rest: normalized.slice(numMatch[0].length).trim(),
      };
    }
  }

  return { quantity: null, rest: normalized };
}

function matchUnitToken(raw: string): {
  unit: ImportUnit;
  unitRaw: string | null;
  rest: string;
} {
  const match = BUILT_UNIT_REGEX.exec(stripAccents(raw));
  if (!match) {
    return { unit: "unit", unitRaw: null, rest: raw };
  }

  const matchedText = match[1];
  const normalizedMatched = stripAccents(matchedText)
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

  for (const entry of UNIT_ALIASES) {
    for (const pattern of entry.patterns) {
      const re = new RegExp(`^${pattern}$`, "i");
      if (re.test(normalizedMatched)) {
        const rest = raw.slice(match[0].length).trim();
        return { unit: entry.unit, unitRaw: raw.slice(0, match[0].length).trim(), rest };
      }
    }
  }

  return { unit: "unknown", unitRaw: matchedText, rest: raw.slice(match[0].length).trim() };
}

function extractParenthesizedWeight(text: string): {
  grams: number | null;
  matchedRaw: string | null;
} {
  const parenRegex = /\(\s*(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gramas?|ml|l)\s*\)/gi;
  let match: RegExpExecArray | null;
  while ((match = parenRegex.exec(text)) !== null) {
    const num = Number.parseFloat(match[1].replace(",", "."));
    if (!Number.isFinite(num) || num <= 0) continue;
    const rawUnit = match[2].toLowerCase();
    if (rawUnit === "kg" || rawUnit === "l") {
      return { grams: Math.round(num * 1000 * 100) / 100, matchedRaw: match[0] };
    }
    return { grams: Math.round(num * 100) / 100, matchedRaw: match[0] };
  }
  return { grams: null, matchedRaw: null };
}

function cleanIngredientNameAndNote(rawRest: string): {
  name: string;
  note: string | null;
} {
  let cleaned = rawRest.trim();
  cleaned = cleaned.replace(/^(?:de|do|da|dos|das|of)\s+/i, "").trim();

  const notes: string[] = [];

  // Pull parenthesized annotations into note
  cleaned = cleaned
    .replace(/\(([^)]+)\)/g, (_, inner: string) => {
      const trimmedInner = inner.trim();
      if (trimmedInner) notes.push(trimmedInner);
      return " ";
    })
    .replace(/\s+/g, " ")
    .trim();

  // Pull trailing annotation after comma (e.g. "manteiga, em temperatura ambiente")
  const commaIdx = cleaned.indexOf(",");
  if (commaIdx > 0) {
    const before = cleaned.slice(0, commaIdx).trim();
    const after = cleaned.slice(commaIdx + 1).trim();
    if (before && after) {
      cleaned = before;
      notes.push(after);
    }
  }

  // Strip trailing connectors/punctuation
  cleaned = cleaned.replace(/[.;:]+$/, "").trim();

  return {
    name: cleaned,
    note: notes.length > 0 ? notes.join(" · ") : null,
  };
}

function isIngredientSectionHeader(line: string): boolean {
  const norm = normalizeForMatch(line).replace(/:$/, "").trim();
  return /^(?:ingredientes|ingredients|lista de ingredientes)$/.test(norm);
}

function isMethodHeader(line: string): boolean {
  const norm = normalizeForMatch(line).replace(/:$/, "").trim();
  return /^(?:modo de preparo|modo de fazer|preparo|instrucoes|passos|instructions|directions|method|preparation|steps)$/.test(
    norm
  );
}

function extractSectionName(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed.endsWith(":")) return null;
  if (isIngredientSectionHeader(trimmed) || isMethodHeader(trimmed)) {
    return null;
  }
  const withoutColon = trimmed.slice(0, -1).trim();
  if (!withoutColon || withoutColon.length > 48) return null;
  // Ignore metadata prefixes like "Rendimento:", "Preparo:", "Tempo:"
  const norm = normalizeForMatch(withoutColon);
  if (
    /^(?:titulo|title|rendimento|yield|servings|porcoes|serves|tempo|time|preparo|prep|forno|cook|bake|descanso|rest|fermentacao|fermentation|total|fonte|source|autor|author)$/.test(
      norm
    )
  ) {
    return null;
  }
  // Clean leading "For the " / "Para o " / "Para a "
  return withoutColon;
}

function extractYield(line: string): {
  yieldUnits: number | null;
  yieldRaw: string | null;
} | null {
  const norm = normalizeForMatch(line);
  const yieldMatch =
    /^(?:rendimento|yield|servings|porcoes|serves|faz|makes)\s*[:\-]?\s*(.+)$/.exec(
      norm
    );
  if (!yieldMatch) return null;
  const rawAfter = line.replace(/^[^:\-]+[:\-]\s*/, "").trim() || yieldMatch[1];
  const numberMatch = /(\d+)/.exec(yieldMatch[1]);
  return {
    yieldUnits: numberMatch ? Number.parseInt(numberMatch[1], 10) : null,
    yieldRaw: rawAfter,
  };
}

function extractTimeMetadata(
  line: string,
  times: ParsedRecipeTimes
): boolean {
  const norm = normalizeForMatch(line);
  const rawValue = line.includes(":")
    ? line.slice(line.indexOf(":") + 1).trim()
    : "";
  if (!rawValue) return false;

  if (/^(?:tempo de preparo|preparo|prep time|prep)\s*:/.test(norm)) {
    times.prep = rawValue;
    return true;
  }
  if (/^(?:tempo de forno|forno|cozimento|cook time|bake time|oven)\s*:/.test(norm)) {
    times.cook = rawValue;
    return true;
  }
  if (/^(?:tempo de descanso|descanso|fermentacao|rest time|proofing|fermentation)\s*:/.test(norm)) {
    times.rest = rawValue;
    return true;
  }
  if (/^(?:tempo total|total time|total)\s*:/.test(norm)) {
    times.total = rawValue;
    return true;
  }
  return false;
}

function looksLikeMethodProse(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  // Numbered steps: "1. Misture..." or "1) Mix..."
  if (/^\d+[.)]\s+[A-ZÁÉÍÓÚÀÂÊÔÃÕÇ]/.test(trimmed) && trimmed.length >= 20) {
    return true;
  }
  const hasLeadingQty = /^\d|^[½¼¾⅓⅔]/.test(trimmed);
  if (!hasLeadingQty && trimmed.length >= 45 && /[.!?]/.test(trimmed)) {
    return true;
  }
  const norm = normalizeForMatch(trimmed);
  if (
    !hasLeadingQty &&
    /^(?:bata|misture|junte|adicione|asse|leve ao forno|sove|deixe|modele|aqueça|aqueca|derreta|preheat|mix|whisk|bake|knead|combine|stir|fold|let rise)\b/.test(
      norm
    )
  ) {
    return true;
  }
  return false;
}

export interface ParseIngredientLineOptions {
  groupName?: string | null;
  plan?: UserPlan;
  userCatalogMap?: ReadonlyMap<
    string,
    {
      ingredientType?: IngredientType | null;
      hydrationContributionPct?: number | null;
    }
  >;
  idPrefix?: string;
  index?: number;
}

export function parseIngredientLine(
  rawLine: string,
  options: ParseIngredientLineOptions = {}
):
  | { parsed: true; ingredient: ParsedIngredientLine }
  | { parsed: false; unparsed: UnparsedLine } {
  const cleanedLine = rawLine
    .trim()
    .replace(/^[-*•–—]\s*/, "")
    .trim();
  const id = `${options.idPrefix ?? "ing"}-${options.index ?? 0}`;
  const groupName = options.groupName ?? null;

  if (!cleanedLine) {
    return {
      parsed: false,
      unparsed: {
        id,
        originalLine: rawLine,
        groupName,
        reason: "unrecognized_format",
      },
    };
  }

  const { quantity, rest: afterQty } = parseLeadingQuantity(cleanedLine);
  if (quantity === null || !afterQty) {
    return {
      parsed: false,
      unparsed: {
        id,
        originalLine: cleanedLine,
        groupName,
        reason: "no_quantity",
      },
    };
  }

  const { unit, unitRaw, rest: afterUnit } = matchUnitToken(afterQty);
  const { name, note } = cleanIngredientNameAndNote(afterUnit || afterQty);

  if (!name) {
    return {
      parsed: false,
      unparsed: {
        id,
        originalLine: cleanedLine,
        groupName,
        reason: "unrecognized_format",
      },
    };
  }

  const warnings: ImportLineWarning[] = [];

  // Prefer explicit parenthesized weight (e.g. "3 cenouras médias (300 g)" -> 300 g)
  const parenWeight = extractParenthesizedWeight(cleanedLine);
  let weightGrams: number | null = null;
  let conversionConfidence: ParsedIngredientLine["conversionConfidence"] = "none";
  let conversionDetail: ParsedIngredientLine["conversionDetail"] = null;
  let matchedRuleId: string | null = null;
  let matchedRuleLabel: string | null = null;

  if (parenWeight.grams !== null) {
    weightGrams = parenWeight.grams;
    conversionConfidence = "exact_weight";
    conversionDetail = {
      baseUnit: "g",
      gramsPerUnit: 1,
      confidence: "exact_weight",
      ruleId: null,
    };
    warnings.push("parenthesized_weight");
  } else {
    const converted = convertMeasurementToGrams(quantity, unit, name);
    weightGrams = converted.weightGrams;
    conversionDetail = converted.detail;
    conversionConfidence = converted.detail?.confidence ?? "none";
    matchedRuleId = converted.matchedRule?.id ?? null;
    matchedRuleLabel = converted.matchedRule?.label ?? null;

    if (conversionConfidence === "estimated") {
      warnings.push("estimated_weight");
    } else if (weightGrams === null) {
      warnings.push(unit === "unknown" ? "unknown_unit" : "ambiguous_quantity");
    }
  }

  // Respect existing FREE vs PRO inference rules (never bypass plan gating)
  const plan: UserPlan = options.plan ?? "FREE";
  const normalizedName = normalizeIngredientName(name);
  const userCatalogItem =
    plan === "PRO" && options.userCatalogMap
      ? options.userCatalogMap.get(normalizedName)
      : undefined;

  const inferred =
    plan === "PRO"
      ? inferProDefaultIngredient(name, userCatalogItem)
      : inferFreeDefaultIngredient(name);

  if (!matchedRuleLabel && inferred.conceptId) {
    matchedRuleLabel = inferred.conceptId;
  }

  const isRecognizedForConversion = Boolean(matchedRuleId || inferred.conceptId || userCatalogItem);
  const isHydrationRecognized = Boolean(inferred.conceptId || userCatalogItem);

  // Flag unknown ingredients clearly so the user never gets silent assumptions
  if (!isRecognizedForConversion) {
    warnings.push("unknown_ingredient");
  }

  // Determine hydration fraction: when the active plan's dictionary does not
  // recognize a non-flour/salt/yeast ingredient, leave hydration undefined (null)
  // and flag it so FREE/PRO users fill it manually instead of getting a silent 0%.
  let hydrationContributionPct: number | null =
    inferred.hydrationContributionPct;
  let isHydrationUndefined = false;

  if (
    inferred.ingredientType === "preferment" &&
    !userCatalogItem
  ) {
    // Inferring preferment type never authorizes silently assuming its hydration
    hydrationContributionPct = null;
    isHydrationUndefined = true;
    warnings.push("undefined_hydration");
  } else if (
    !isHydrationRecognized &&
    inferred.ingredientType !== "flour" &&
    inferred.ingredientType !== "salt" &&
    inferred.ingredientType !== "yeast"
  ) {
    hydrationContributionPct = null;
    isHydrationUndefined = true;
    warnings.push("undefined_hydration");
  }

  const isSalt =
    inferred.ingredientType === "salt"
      ? true
      : detectDefaultIsSalt(name)
        ? true
        : null;

  const isBaseFlour = inferred.ingredientType === "flour";

  return {
    parsed: true,
    ingredient: {
      id,
      originalLine: cleanedLine,
      groupName,
      name,
      note,
      quantity,
      unit,
      unitRaw,
      weightGrams,
      conversionConfidence,
      conversionDetail,
      matchedConceptId: inferred.conceptId ?? matchedRuleId,
      matchedRuleLabel: isRecognizedForConversion ? matchedRuleLabel : null,
      ingredientType: inferred.ingredientType,
      isBaseFlour,
      hydrationContributionPct,
      isHydrationUndefined,
      isSalt,
      isManualOverride: false,
      warnings,
    },
  };
}

export interface ParseRecipeTextOptions {
  source?: ImportSource;
  sourceUrl?: string | null;
  sourceAuthor?: string | null;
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
 * Deterministic, rule-based parser for pasted PT/EN recipes.
 * Never discards unrecognized lines silently — they are returned in `unparsedLines`.
 */
export function parseRecipeText(
  rawText: string,
  options: ParseRecipeTextOptions = {}
): ParsedImportDraft {
  const lines = rawText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim());

  let title = "";
  let yieldUnits: number | null = null;
  let yieldRaw: string | null = null;
  const times: ParsedRecipeTimes = {
    prep: null,
    cook: null,
    rest: null,
    total: null,
  };

  let currentGroup: string | null = null;
  const groups: string[] = [];
  const ingredients: ParsedIngredientLine[] = [];
  const unparsedLines: UnparsedLine[] = [];
  const methodLines: string[] = [];

  let inMethod = false;
  let seenAnyIngredientOrSection = false;
  let ingCounter = 0;
  let unparsedCounter = 0;

  for (const rawLine of lines) {
    if (!rawLine) {
      if (inMethod && methodLines.length > 0 && methodLines[methodLines.length - 1] !== "") {
        methodLines.push("");
      }
      continue;
    }

    // Explicit title prefix
    const titlePrefix = /^(?:t[íi]tulo|title)\s*:\s*(.+)$/i.exec(rawLine);
    if (titlePrefix && !title) {
      title = titlePrefix[1].trim();
      continue;
    }

    // Method header transitions immediately to instructions
    if (isMethodHeader(rawLine)) {
      inMethod = true;
      continue;
    }

    if (inMethod) {
      methodLines.push(rawLine);
      continue;
    }

    // Yield / servings metadata
    const extractedYield = extractYield(rawLine);
    if (extractedYield) {
      yieldUnits = extractedYield.yieldUnits;
      yieldRaw = extractedYield.yieldRaw;
      continue;
    }

    // Time metadata (prep/cook/rest/total)
    if (extractTimeMetadata(rawLine, times)) {
      continue;
    }

    // "Ingredientes:" / "Ingredients:" header marker
    if (isIngredientSectionHeader(rawLine)) {
      seenAnyIngredientOrSection = true;
      continue;
    }

    // Section heading (e.g. "Massa:", "Cobertura:", "For the dough:")
    const sectionName = extractSectionName(rawLine);
    if (sectionName) {
      currentGroup = sectionName;
      if (!groups.includes(sectionName)) {
        groups.push(sectionName);
      }
      seenAnyIngredientOrSection = true;
      continue;
    }

    // First meaningful line becomes the title if none set yet
    if (!title && !seenAnyIngredientOrSection) {
      const probe = parseIngredientLine(rawLine, {
        plan: options.plan,
        userCatalogMap: options.userCatalogMap,
      });
      if (!probe.parsed && !looksLikeMethodProse(rawLine)) {
        title = rawLine;
        continue;
      }
    }

    // Detect transition to method prose after seeing ingredients or sections
    if (seenAnyIngredientOrSection && looksLikeMethodProse(rawLine)) {
      inMethod = true;
      methodLines.push(rawLine);
      continue;
    }

    // Otherwise treat line as ingredient candidate
    seenAnyIngredientOrSection = true;
    const result = parseIngredientLine(rawLine, {
      groupName: currentGroup,
      plan: options.plan,
      userCatalogMap: options.userCatalogMap,
      idPrefix: "imp-ing",
      index: ingCounter,
    });

    if (result.parsed) {
      ingCounter += 1;
      ingredients.push(result.ingredient);
    } else {
      unparsedCounter += 1;
      unparsedLines.push({
        ...result.unparsed,
        id: `imp-unp-${unparsedCounter}`,
      });
    }
  }

  // Build instructions text (prepending extracted times if present)
  const instructionsBody = methodLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const contentLocale: AppLocale = detectRecipeContentLocale(
    {
      title,
      instructions: instructionsBody,
      ingredientNames: ingredients.map((i) => i.name),
    },
    options.fallbackLocale ?? "pt"
  );

  return {
    source: options.source ?? "text",
    sourceUrl: options.sourceUrl ?? null,
    sourceAuthor: options.sourceAuthor ?? null,
    title,
    category: contentLocale === "en" ? "breads" : "breads",
    contentLocale,
    yieldUnits,
    yieldRaw,
    times,
    groups,
    ingredients,
    unparsedLines,
    instructions: instructionsBody,
  };
}
