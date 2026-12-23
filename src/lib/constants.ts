import { CATEGORY_KEYS, type CategoryKey } from "./categories";

export const APP_NAME = "FornoLab";
export const APP_TAGLINE =
  "Caderno de Fórmulas de Panificação e Confeitaria";

/**
 * Stable database category keys. Display labels live in `messages/<locale>.json`
 * under `categories.<key>`.
 */
export const RECIPE_CATEGORIES = CATEGORY_KEYS;
export type { CategoryKey };

export const SUGGESTED_INGREDIENT_GROUP_KEYS = [
  "dough",
  "preferment",
  "poolish",
  "biga",
  "sponge",
  "levain",
  "filling",
  "frosting",
  "syrup",
  "finishing",
] as const;

export const SUGGESTED_INGREDIENT_GROUPS = [
  "Massa",
  "Pré-fermento",
  "Poolish",
  "Biga",
  "Esponja",
  "Levain",
  "Recheio",
  "Cobertura",
  "Calda",
  "Finalização",
] as const;

export const PERCENTAGE_BASE_MODES = [
  {
    value: "total_flour",
    label: "Farinha total",
    shortLabel: "Farinha total",
    description: "Base 100% na farinha total (incluindo pré-fermentos).",
  },
  {
    value: "custom_base",
    label: "Base selecionada (Secos)",
    shortLabel: "Base selecionada",
    description: "Base 100% nos ingredientes secos/farinhas escolhidos.",
  },
  {
    value: "total_weight",
    label: "Massa total (100%)",
    shortLabel: "Massa total",
    description: "Porcentagem sobre o peso total da fórmula (soma 100%).",
  },
] as const;

export type PercentageBaseMode =
  (typeof PERCENTAGE_BASE_MODES)[number]["value"];

export const DEFAULT_PERCENTAGE_BASE_MODE: PercentageBaseMode = "total_flour";

export function normalizePercentageBaseMode(
  mode?: string | null
): PercentageBaseMode {
  if (!mode) return DEFAULT_PERCENTAGE_BASE_MODE;
  const normalized = mode.trim().toLowerCase();
  const match = PERCENTAGE_BASE_MODES.find((item) => item.value === normalized);
  return match ? match.value : DEFAULT_PERCENTAGE_BASE_MODE;
}

export const PREFERMENT_TYPES = [
  { value: "levain", label: "Levain", defaultHydrationPct: 100 },
  { value: "poolish", label: "Poolish", defaultHydrationPct: 100 },
  { value: "biga", label: "Biga", defaultHydrationPct: 50 },
  { value: "esponja", label: "Esponja", defaultHydrationPct: 65 },
  { value: "outro", label: "Pré-fermento", defaultHydrationPct: 100 },
] as const;

export type PrefermentType = (typeof PREFERMENT_TYPES)[number]["value"];

export function normalizePrefermentType(
  value?: string | null
): PrefermentType | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  const match = PREFERMENT_TYPES.find((item) => item.value === normalized);
  return match ? match.value : null;
}

export function getPrefermentTypeLabel(value?: string | null): string {
  const normalized = normalizePrefermentType(value);
  return (
    PREFERMENT_TYPES.find((item) => item.value === normalized)?.label ??
    "Pré-fermento"
  );
}

export const DEFAULT_LOCALE = "pt-BR";

export const INGREDIENT_TYPES = [
  { value: "flour", label: "Farinha" },
  { value: "liquid", label: "Líquido" },
  { value: "dairy", label: "Laticínio" },
  { value: "egg", label: "Ovo" },
  { value: "fat", label: "Gordura" },
  { value: "sugar", label: "Açúcar" },
  { value: "salt", label: "Sal" },
  { value: "yeast", label: "Fermento" },
  { value: "preferment", label: "Pré-fermento" },
  { value: "other", label: "Outro" },
] as const;

export type IngredientType = (typeof INGREDIENT_TYPES)[number]["value"];

export function normalizeIngredientType(
  value?: string | null
): IngredientType | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  const match = INGREDIENT_TYPES.find((item) => item.value === normalized);
  return match ? match.value : null;
}

export function getIngredientTypeLabel(value?: string | null): string {
  const normalized = normalizeIngredientType(value);
  return (
    INGREDIENT_TYPES.find((item) => item.value === normalized)?.label ?? "Outro"
  );
}

export const HYDRATION_CONTRIBUTION_PRESETS = [
  { label: "Água (100%)", value: 100 },
  { label: "Leite (~87%)", value: 87 },
  { label: "Ovo inteiro (~75%)", value: 75 },
  { label: "Creme de leite (~58%)", value: 58 },
  { label: "Não entra (0%)", value: 0 },
] as const;

export type RecipeCategory = (typeof RECIPE_CATEGORIES)[number] | string;

export const BAKE_OUTCOMES = [
  { value: "excelente", label: "Excelente", color: "emerald" },
  { value: "sucesso", label: "Bom resultado", color: "sky" },
  { value: "ajuste", label: "Precisa ajuste", color: "amber" },
  { value: "falha", label: "Não deu certo", color: "rose" },
] as const;

export type BakeOutcome = (typeof BAKE_OUTCOMES)[number]["value"];

export const SUPPORTED_CURRENCIES = [
  { code: "SEK", label: "Coroa Sueca (SEK · kr)", symbol: "kr", locale: "sv-SE" },
  { code: "BRL", label: "Real Brasileiro (BRL · R$)", symbol: "R$", locale: "pt-BR" },
  { code: "EUR", label: "Euro (EUR · €)", symbol: "€", locale: "de-DE" },
  { code: "USD", label: "Dólar Americano (USD · $)", symbol: "$", locale: "en-US" },
  { code: "GBP", label: "Libra Esterlina (GBP · £)", symbol: "£", locale: "en-GB" },
  { code: "NOK", label: "Coroa Norueguesa (NOK · kr)", symbol: "kr", locale: "nb-NO" },
  { code: "DKK", label: "Coroa Dinamarquesa (DKK · kr)", symbol: "kr", locale: "da-DK" },
] as const;

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number]["code"];

export const DEFAULT_CURRENCY: CurrencyCode = "SEK";

export function normalizeCurrency(code?: string | null): CurrencyCode {
  if (!code) return DEFAULT_CURRENCY;
  const upper = code.trim().toUpperCase();
  const match = SUPPORTED_CURRENCIES.find((c) => c.code === upper);
  return match ? match.code : DEFAULT_CURRENCY;
}

export function getCurrencyMeta(code?: string | null) {
  const normalized = normalizeCurrency(code);
  return (
    SUPPORTED_CURRENCIES.find((c) => c.code === normalized) ??
    SUPPORTED_CURRENCIES[0]
  );
}

export const USER_PLANS = ["FREE", "PRO"] as const;

export type UserPlan = (typeof USER_PLANS)[number];

export const DEFAULT_USER_PLAN: UserPlan = "FREE";

export function normalizeUserPlan(plan?: string | null): UserPlan {
  if (!plan) return DEFAULT_USER_PLAN;
  const upper = plan.trim().toUpperCase();
  return upper === "PRO" ? "PRO" : DEFAULT_USER_PLAN;
}

export function isProPlan(plan?: string | null): boolean {
  return normalizeUserPlan(plan) === "PRO";
}

export function canUseCostFeatures(plan?: string | null): boolean {
  return isProPlan(plan);
}

export function canUseProFeatures(plan?: string | null): boolean {
  return isProPlan(plan);
}

export const MAX_BAKERY_NAME_LENGTH = 80;
export const MAX_BAKERY_LOGO_DATA_URL_LENGTH = 350_000;
export const FREE_MONTHLY_IMPORT_LIMIT = 0;
export const FREE_MAX_PRIVATE_RECIPES = 5;
export const URL_IMPORT_RATE_LIMIT_PER_HOUR = 15;

export const PLAN_LIMITS = {
  FREE: {
    maxPhotosPerBakeLog: 1,
    maxPhotoDimension: 1200,
    maxPhotoDataUrlLength: 700_000,
    maxImportsPerMonth: FREE_MONTHLY_IMPORT_LIMIT,
    maxPrivateRecipes: FREE_MAX_PRIVATE_RECIPES,
  },
  PRO: {
    maxPhotosPerBakeLog: 6,
    maxPhotoDimension: 1800,
    maxPhotoDataUrlLength: 1_200_000,
    maxImportsPerMonth: null,
    maxPrivateRecipes: null,
  },
} as const;

export function isDemoPlanSwitcherEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.ALLOW_DEMO_PLAN_SWITCHER === "true"
  );
}
