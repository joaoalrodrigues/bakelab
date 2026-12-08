export const RECIPE_CATEGORIES = [
  "Pães",
  "Fermentação Natural",
  "Confeitaria",
  "Viennoiserie",
  "Bolos & Tortas",
  "Biscoitos",
  "Massas & Pizzas",
] as const;

export type RecipeCategory = (typeof RECIPE_CATEGORIES)[number] | string;

export const BAKE_OUTCOMES = [
  { value: "excelente", label: "Excelente", color: "emerald" },
  { value: "sucesso", label: "Bom resultado", color: "sky" },
  { value: "ajuste", label: "Precisa ajuste", color: "amber" },
  { value: "falha", label: "Não deu certo", color: "rose" },
] as const;

export type BakeOutcome = (typeof BAKE_OUTCOMES)[number]["value"];
