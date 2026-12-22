import {
  APP_NAME,
  normalizeCurrency,
  type CurrencyCode,
  type PercentageBaseMode,
} from "./constants";
import {
  computeFormulaSummary,
  type FormulaIngredientInput,
} from "./formula";
import type { CatalogIngredientItem } from "./ingredient-catalog";
import type { BakeLogEntry } from "./bake-log";

export const UTF8_BOM = "\uFEFF";
export const EXPORT_SCHEMA_VERSION = 1 as const;

export type CsvCellValue = string | number | boolean | null | undefined;

function escapeCsvCell(value: CsvCellValue, delimiter: string): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  const needsQuotes =
    str.includes(delimiter) ||
    str.includes('"') ||
    str.includes("\n") ||
    str.includes("\r");
  if (!needsQuotes) return str;
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Serializes headers and rows into an RFC 4180 CSV string prefixed with UTF-8 BOM
 * for clean accent rendering in Microsoft Excel (including PT-BR locales).
 */
export function toCsv(
  headers: string[],
  rows: Array<Array<CsvCellValue>>,
  delimiter = ","
): string {
  const safeDelimiter = delimiter || ",";
  const lines = [
    headers.map((h) => escapeCsvCell(h, safeDelimiter)).join(safeDelimiter),
    ...rows.map((row) =>
      row.map((cell) => escapeCsvCell(cell, safeDelimiter)).join(safeDelimiter)
    ),
  ];
  return `${UTF8_BOM}${lines.join("\r\n")}\r\n`;
}

export function sanitizeExportFilename(
  raw: string,
  fallback = "fornolab-export"
): string {
  const ascii = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return ascii || fallback;
}

function roundNumber(value: number | null | undefined, digits = 2): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function formatCsvNumber(
  value: number | null | undefined,
  digits = 2,
  decimalSeparator: "." | "," = "."
): string {
  const rounded = roundNumber(value, digits);
  if (rounded === null) return "";
  const fixed = rounded.toFixed(digits).replace(/\.?0+$/, "");
  return decimalSeparator === "," ? fixed.replace(".", ",") : fixed;
}

export interface ExportableRecipeVersion {
  id: string;
  versionNumber: number;
  title: string;
  category: string;
  commitMessage: string;
  instructions: string;
  yieldUnits: number | null;
  yieldUnitWeightGrams: number | null;
  yieldPanSize: string | null;
  percentageBaseMode: PercentageBaseMode | string;
  showHydration: boolean | null;
  prefermentGroups: string[];
  createdAt: string;
  ingredients: Array<FormulaIngredientInput & { id?: string }>;
}

export interface ExportableRecipePricing {
  packagingCostPerBatch?: number | null;
  laborCostPerBatch?: number | null;
  overheadPct?: number | null;
  targetMarginPct?: number | null;
  salePricePerUnit?: number | null;
}

export interface ExportableRecipe {
  id: string;
  title: string;
  category: string;
  contentLocale: string;
  isPublic: boolean;
  currentVersionNumber: number;
  createdAt: string;
  updatedAt: string;
  pricing?: ExportableRecipePricing | null;
}

export interface RecipeExportOptions {
  scaleFactor?: number;
  includeCosts?: boolean;
  currency?: CurrencyCode | string | null;
  locale?: "pt" | "en";
  delimiter?: string;
  exportedAt?: string;
  bakeLogs?: BakeLogEntry[];
}

export function serializeRecipeExportJson(
  recipe: ExportableRecipe,
  version: ExportableRecipeVersion,
  options: RecipeExportOptions = {}
): string {
  const scaleFactor =
    options.scaleFactor && Number.isFinite(options.scaleFactor) && options.scaleFactor > 0
      ? options.scaleFactor
      : 1;
  const includeCosts = Boolean(options.includeCosts);
  const currency = normalizeCurrency(options.currency);
  const exportedAt = options.exportedAt ?? new Date().toISOString();

  const summary = computeFormulaSummary(version.ingredients, scaleFactor, {
    percentageBaseMode: version.percentageBaseMode,
    showHydration: version.showHydration,
    prefermentGroups: version.prefermentGroups,
  });

  const payload = {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    app: APP_NAME,
    exportedAt,
    currency,
    scaleFactor,
    recipe: {
      id: recipe.id,
      title: recipe.title,
      category: recipe.category,
      contentLocale: recipe.contentLocale,
      isPublic: recipe.isPublic,
      currentVersionNumber: recipe.currentVersionNumber,
      createdAt: recipe.createdAt,
      updatedAt: recipe.updatedAt,
      ...(includeCosts && recipe.pricing ? { pricing: recipe.pricing } : {}),
    },
    version: {
      id: version.id,
      versionNumber: version.versionNumber,
      title: version.title,
      category: version.category,
      commitMessage: version.commitMessage,
      instructions: version.instructions,
      yieldUnits: version.yieldUnits,
      yieldUnitWeightGrams: version.yieldUnitWeightGrams,
      yieldPanSize: version.yieldPanSize,
      percentageBaseMode: summary.percentageBaseMode,
      showHydration: version.showHydration,
      prefermentGroups: summary.prefermentGroups,
      createdAt: version.createdAt,
      summary: {
        totalWeightGrams: roundNumber(summary.totalWeightGrams, 2),
        scaledTotalWeightGrams: roundNumber(summary.scaledTotalWeightGrams, 2),
        totalFlourGrams: roundNumber(summary.totalFlourGrams, 2),
        scaledTotalFlourGrams: roundNumber(summary.scaledTotalFlourGrams, 2),
        totalWaterGrams: roundNumber(summary.totalWaterGrams, 2),
        scaledTotalWaterGrams: roundNumber(summary.scaledTotalWaterGrams, 2),
        totalHydrationPct: roundNumber(summary.totalHydrationPct, 2),
        totalSaltGrams: roundNumber(summary.totalSaltGrams, 2),
        saltTotalFlourPct: roundNumber(summary.saltTotalFlourPct, 2),
        ...(includeCosts
          ? {
              totalCost: roundNumber(summary.totalCost, 2),
              scaledTotalCost: roundNumber(summary.scaledTotalCost, 2),
              hasCompletePricing: summary.hasCompletePricing,
            }
          : {}),
      },
      ingredients: summary.ingredients.map((ing) => ({
        name: ing.name,
        groupName: ing.groupName,
        ingredientType: ing.effectiveIngredientType,
        isBaseFlour: ing.isBaseFlour,
        isPreferment: ing.isPreferment,
        prefermentType: ing.prefermentType,
        prefermentHydrationPct: ing.prefermentHydrationPct,
        hydrationContributionPct: ing.effectiveHydrationContributionPct,
        weightGrams: roundNumber(ing.weightGrams, 2),
        scaledWeightGrams: roundNumber(ing.scaledWeightGrams, 2),
        bakersPct: roundNumber(ing.bakersPct, 2),
        massPct: roundNumber(ing.massPct, 2),
        ...(includeCosts
          ? {
              pricePerKg: roundNumber(ing.pricePerKg, 2),
              cost: roundNumber(ing.cost, 2),
              scaledCost: roundNumber(ing.scaledCost, 2),
              priceSource: ing.priceSource ?? null,
            }
          : {}),
      })),
    },
    ...(options.bakeLogs ? { bakeLogs: options.bakeLogs } : {}),
  };

  return JSON.stringify(payload, null, 2);
}

export function serializeRecipeIngredientsCsv(
  recipe: Pick<ExportableRecipe, "title" | "category">,
  version: ExportableRecipeVersion,
  options: RecipeExportOptions = {}
): string {
  const scaleFactor =
    options.scaleFactor && Number.isFinite(options.scaleFactor) && options.scaleFactor > 0
      ? options.scaleFactor
      : 1;
  const includeCosts = Boolean(options.includeCosts);
  const locale = options.locale ?? "pt";
  const isPt = locale === "pt";
  const delimiter = options.delimiter ?? (isPt ? ";" : ",");
  const dec: "." | "," = delimiter === ";" ? "," : ".";
  const currency = normalizeCurrency(options.currency);

  const summary = computeFormulaSummary(version.ingredients, scaleFactor, {
    percentageBaseMode: version.percentageBaseMode,
    showHydration: version.showHydration,
    prefermentGroups: version.prefermentGroups,
  });

  const headers = isPt
    ? [
        "Grupo",
        "Ingrediente",
        "Tipo",
        "Peso Base (g)",
        `Peso Escalado ${formatCsvNumber(scaleFactor, 2, dec)}x (g)`,
        "Porcentagem Padeiro (%)",
        "Massa (%)",
        "Hidratação (%)",
        "Pré-fermento",
        ...(includeCosts
          ? [
              `Preço/kg (${currency})`,
              `Custo Base (${currency})`,
              `Custo Escalado (${currency})`,
            ]
          : []),
      ]
    : [
        "Section",
        "Ingredient",
        "Type",
        "Base Weight (g)",
        `Scaled Weight ${formatCsvNumber(scaleFactor, 2, dec)}x (g)`,
        "Baker's %",
        "Mass %",
        "Hydration (%)",
        "Preferment",
        ...(includeCosts
          ? [
              `Price/kg (${currency})`,
              `Base Cost (${currency})`,
              `Scaled Cost (${currency})`,
            ]
          : []),
      ];

  const rows: Array<Array<CsvCellValue>> = summary.ingredients.map((ing) => [
    ing.groupName ?? "",
    ing.name,
    ing.effectiveIngredientType,
    formatCsvNumber(ing.weightGrams, 2, dec),
    formatCsvNumber(ing.scaledWeightGrams, 2, dec),
    formatCsvNumber(ing.bakersPct, 2, dec),
    formatCsvNumber(ing.massPct, 2, dec),
    formatCsvNumber(ing.effectiveHydrationContributionPct, 1, dec),
    ing.isPreferment ? (isPt ? "Sim" : "Yes") : isPt ? "Não" : "No",
    ...(includeCosts
      ? [
          formatCsvNumber(ing.pricePerKg, 2, dec),
          formatCsvNumber(ing.cost, 2, dec),
          formatCsvNumber(ing.scaledCost, 2, dec),
        ]
      : []),
  ]);

  rows.push([
    recipe.title,
    isPt ? `TOTAL (v${version.versionNumber})` : `TOTAL (v${version.versionNumber})`,
    recipe.category,
    formatCsvNumber(summary.totalWeightGrams, 2, dec),
    formatCsvNumber(summary.scaledTotalWeightGrams, 2, dec),
    "",
    "100",
    formatCsvNumber(summary.totalHydrationPct, 2, dec),
    "",
    ...(includeCosts
      ? [
          "",
          formatCsvNumber(summary.totalCost, 2, dec),
          formatCsvNumber(summary.scaledTotalCost, 2, dec),
        ]
      : []),
  ]);

  return toCsv(headers, rows, delimiter);
}

export interface CatalogExportOptions {
  currency?: CurrencyCode | string | null;
  locale?: "pt" | "en";
  delimiter?: string;
  exportedAt?: string;
}

export function serializeCatalogExportCsv(
  items: CatalogIngredientItem[],
  options: CatalogExportOptions = {}
): string {
  const locale = options.locale ?? "pt";
  const isPt = locale === "pt";
  const delimiter = options.delimiter ?? (isPt ? ";" : ",");
  const dec: "." | "," = delimiter === ";" ? "," : ".";
  const currency = normalizeCurrency(options.currency);

  const headers = isPt
    ? [
        "Ingrediente",
        "Nome Normalizado",
        "Tipo",
        `Preço/kg (${currency})`,
        "Contribuição Hidratação (%)",
        "Atualizado em",
      ]
    : [
        "Ingredient",
        "Normalized Name",
        "Type",
        `Price/kg (${currency})`,
        "Hydration Contribution (%)",
        "Updated At",
      ];

  const rows: Array<Array<CsvCellValue>> = items.map((item) => [
    item.name,
    item.normalizedName,
    item.ingredientType ?? "",
    formatCsvNumber(item.pricePerKg, 2, dec),
    formatCsvNumber(item.hydrationContributionPct, 1, dec),
    item.updatedAt,
  ]);

  return toCsv(headers, rows, delimiter);
}

export function serializeCatalogExportJson(
  items: CatalogIngredientItem[],
  options: CatalogExportOptions = {}
): string {
  const currency = normalizeCurrency(options.currency);
  const exportedAt = options.exportedAt ?? new Date().toISOString();

  return JSON.stringify(
    {
      schemaVersion: EXPORT_SCHEMA_VERSION,
      app: APP_NAME,
      exportedAt,
      currency,
      count: items.length,
      items: items.map((item) => ({
        id: item.id,
        name: item.name,
        normalizedName: item.normalizedName,
        ingredientType: item.ingredientType ?? null,
        pricePerKg: roundNumber(item.pricePerKg, 2),
        hydrationContributionPct: roundNumber(item.hydrationContributionPct, 1),
        updatedAt: item.updatedAt,
      })),
    },
    null,
    2
  );
}

export interface BackupRecipeEntry extends ExportableRecipe {
  versions: ExportableRecipeVersion[];
  bakeLogs: BakeLogEntry[];
}

export interface BackupExportInput {
  user: {
    id: string;
    name: string;
    username: string;
    email: string;
    currency: CurrencyCode | string;
    plan: string;
    locale: string | null;
    bakeryName?: string | null;
  };
  recipes: BackupRecipeEntry[];
  catalog: CatalogIngredientItem[];
  exportedAt?: string;
}

export function serializeBackupExportJson(input: BackupExportInput): string {
  const exportedAt = input.exportedAt ?? new Date().toISOString();
  const currency = normalizeCurrency(input.user.currency);

  return JSON.stringify(
    {
      schemaVersion: EXPORT_SCHEMA_VERSION,
      app: APP_NAME,
      exportedAt,
      user: {
        id: input.user.id,
        name: input.user.name,
        username: input.user.username,
        email: input.user.email,
        currency,
        plan: input.user.plan,
        locale: input.user.locale,
        bakeryName: input.user.bakeryName ?? null,
      },
      counts: {
        recipes: input.recipes.length,
        versions: input.recipes.reduce((acc, r) => acc + r.versions.length, 0),
        bakeLogs: input.recipes.reduce((acc, r) => acc + r.bakeLogs.length, 0),
        catalogItems: input.catalog.length,
      },
      recipes: input.recipes,
      catalog: input.catalog,
    },
    null,
    2
  );
}
