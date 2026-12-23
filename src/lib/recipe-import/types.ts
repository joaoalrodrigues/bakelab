import type { AppLocale } from "@/i18n/routing";
import type { IngredientType } from "@/lib/constants";

export type ImportSource = "text" | "url" | "backup";

export type ImportUnit =
  | "g"
  | "kg"
  | "ml"
  | "l"
  | "cup"
  | "tbsp"
  | "tsp"
  | "unit"
  | "pinch"
  | "unknown";

export type ConversionConfidence =
  | "exact_weight"
  | "table"
  | "estimated"
  | "none";

export type ImportLineWarning =
  | "unknown_ingredient"
  | "estimated_weight"
  | "ambiguous_quantity"
  | "unknown_unit"
  | "undefined_hydration"
  | "parenthesized_weight";

export interface ConversionDetail {
  baseUnit: ImportUnit;
  gramsPerUnit: number;
  confidence: ConversionConfidence;
  ruleId: string | null;
}

export interface ParsedIngredientLine {
  id: string;
  originalLine: string;
  groupName: string | null;
  name: string;
  note: string | null;
  quantity: number | null;
  unit: ImportUnit;
  unitRaw: string | null;
  weightGrams: number | null;
  conversionConfidence: ConversionConfidence;
  conversionDetail: ConversionDetail | null;
  matchedConceptId: string | null;
  matchedRuleLabel: string | null;
  ingredientType: IngredientType;
  isBaseFlour: boolean;
  hydrationContributionPct: number | null;
  isHydrationUndefined: boolean;
  isSalt: boolean | null;
  isManualOverride: boolean;
  warnings: ImportLineWarning[];
}

export interface UnparsedLine {
  id: string;
  originalLine: string;
  groupName: string | null;
  reason: "no_quantity" | "unrecognized_format" | "unknown_unit";
}

export interface ParsedRecipeTimes {
  prep: string | null;
  cook: string | null;
  rest: string | null;
  total: string | null;
}

export interface ParsedImportDraft {
  source: ImportSource;
  sourceUrl: string | null;
  sourceAuthor: string | null;
  title: string;
  category: string;
  contentLocale: AppLocale;
  yieldUnits: number | null;
  yieldRaw: string | null;
  times: ParsedRecipeTimes;
  groups: string[];
  ingredients: ParsedIngredientLine[];
  unparsedLines: UnparsedLine[];
  instructions: string;
}

export interface ImportQuotaStatus {
  plan: "FREE" | "PRO";
  usedThisMonth: number;
  monthlyLimit: number | null;
  remaining: number | null;
  canImport: boolean;
}
