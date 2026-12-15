export const RECIPE_CATEGORIES = [
  "Pães",
  "Fermentação Natural",
  "Confeitaria",
  "Viennoiserie",
  "Bolos & Tortas",
  "Biscoitos",
  "Massas & Pizzas",
] as const;

export const SUGGESTED_INGREDIENT_GROUPS = [
  "Massa",
  "Pré-fermento",
  "Recheio",
  "Cobertura",
  "Calda",
  "Finalização",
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

export function canUseCostFeatures(plan?: string | null): boolean {
  return normalizeUserPlan(plan) === "PRO";
}

export function isDemoPlanSwitcherEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.ALLOW_DEMO_PLAN_SWITCHER === "true"
  );
}
