"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { toStoredCategory } from "@/lib/categories";
import {
  FREE_MONTHLY_IMPORT_LIMIT,
  isProPlan,
  normalizeIngredientType,
  type IngredientType,
} from "@/lib/constants";
import { normalizeGroupName, normalizeIngredientName } from "@/lib/formula";
import { detectRecipeContentLocale } from "@/lib/language-detect";
import { formatShortDate } from "@/lib/locale-format";
import { prisma } from "@/lib/prisma";
import { parseRecipeText } from "@/lib/recipe-import/parser";
import { getUserImportQuota } from "@/lib/recipe-import/quota";
import type {
  ImportQuotaStatus,
  ImportSource,
  ParsedImportDraft,
} from "@/lib/recipe-import/types";
import { isAppLocale, type AppLocale } from "@/i18n/routing";

interface ImportActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

function tErr(locale: AppLocale, pt: string, en: string): string {
  return locale === "en" ? en : pt;
}

function sanitizeOptionalUrl(raw?: string | null): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  if (trimmed.length > 2000) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function getImportQuotaAction(): Promise<
  ImportActionResult<ImportQuotaStatus>
> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "Unauthorized" };
  }
  try {
    const quota = await getUserImportQuota(user.id, user.plan);
    return { ok: true, data: quota };
  } catch {
    return { ok: false, error: "Failed to load quota" };
  }
}

export async function parseRecipeTextAction(payload: {
  rawText: string;
  locale: AppLocale;
  intendedSourceUrl?: string | null;
}): Promise<ImportActionResult<ParsedImportDraft>> {
  const user = await getCurrentUser();
  const locale: AppLocale = isAppLocale(payload.locale)
    ? payload.locale
    : user?.locale ?? "pt";

  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para importar receitas.",
        "You must be signed in to import recipes."
      ),
    };
  }

  const rawText = (payload.rawText ?? "").trim();
  if (rawText.length < 5) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Cole o texto completo da receita antes de analisar.",
        "Paste the full recipe text before analyzing."
      ),
    };
  }

  if (rawText.length > 40_000) {
    return {
      ok: false,
      error: tErr(
        locale,
        "O texto colado é grande demais (máximo 40.000 caracteres).",
        "The pasted text is too large (max 40,000 characters)."
      ),
    };
  }

  // Load user's PRO catalog if applicable so inference respects active plan
  const userCatalogMap = new Map<
    string,
    {
      ingredientType?: IngredientType | null;
      hydrationContributionPct?: number | null;
    }
  >();

  if (isProPlan(user.plan)) {
    const catalogRows = await prisma.userIngredientPrice.findMany({
      where: { userId: user.id },
      select: {
        normalizedName: true,
        ingredientType: true,
        hydrationContributionPct: true,
      },
    });
    for (const row of catalogRows) {
      userCatalogMap.set(row.normalizedName, {
        ingredientType: normalizeIngredientType(row.ingredientType),
        hydrationContributionPct: row.hydrationContributionPct ?? null,
      });
    }
  }

  const intendedUrl = sanitizeOptionalUrl(payload.intendedSourceUrl);

  const draft = parseRecipeText(rawText, {
    source: "text",
    sourceUrl: intendedUrl,
    sourceAuthor: null,
    fallbackLocale: locale,
    plan: user.plan,
    userCatalogMap,
  });

  return { ok: true, data: draft };
}

export interface ConfirmImportedIngredientInput {
  name: string;
  weightGrams: number;
  groupName?: string | null;
  ingredientType?: IngredientType | string | null;
  isBaseFlour: boolean;
  hydrationContributionPct?: number | null;
  isSalt?: boolean | null;
}

export interface ConfirmImportedRecipePayload {
  source: ImportSource;
  sourceUrl?: string | null;
  sourceAuthor?: string | null;
  title: string;
  category: string;
  contentLocale?: AppLocale;
  yieldUnits?: number | null;
  instructions: string;
  ingredients: ConfirmImportedIngredientInput[];
  locale: AppLocale;
}

function buildImportCommitMessage(
  source: ImportSource,
  locale: AppLocale,
  dateStr: string,
  sourceAuthor?: string | null
): string {
  if (locale === "en") {
    if (source === "url") {
      return sourceAuthor
        ? `Imported from URL (${sourceAuthor}) on ${dateStr}`
        : `Imported from URL on ${dateStr}`;
    }
    if (source === "backup") {
      return `Imported from backup JSON on ${dateStr}`;
    }
    return `Imported from pasted text on ${dateStr}`;
  }

  if (source === "url") {
    return sourceAuthor
      ? `Importada de URL (${sourceAuthor}) em ${dateStr}`
      : `Importada de URL em ${dateStr}`;
  }
  if (source === "backup") {
    return `Importada de backup JSON em ${dateStr}`;
  }
  return `Importada de texto colado em ${dateStr}`;
}

export async function confirmImportedRecipeAction(
  payload: ConfirmImportedRecipePayload
): Promise<
  ImportActionResult<{
    recipeId: string;
    quota: ImportQuotaStatus;
  }>
> {
  const user = await getCurrentUser();
  const locale: AppLocale = isAppLocale(payload.locale)
    ? payload.locale
    : user?.locale ?? "pt";

  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para salvar a receita importada.",
        "You must be signed in to save the imported recipe."
      ),
    };
  }

  const cleanTitle = (payload.title ?? "").trim();
  if (cleanTitle.length < 2 || cleanTitle.length > 140) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Informe um título entre 2 e 140 caracteres.",
        "Enter a title between 2 and 140 characters."
      ),
    };
  }

  if (!Array.isArray(payload.ingredients) || payload.ingredients.length === 0) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Adicione pelo menos um ingrediente com peso antes de salvar.",
        "Add at least one ingredient with weight before saving."
      ),
    };
  }

  const normalizedIngredients = payload.ingredients.map((ing, index) => {
    const cleanName = (ing.name ?? "").trim();
    const weight = Number(ing.weightGrams);
    const cleanHydration =
      ing.hydrationContributionPct === null ||
      ing.hydrationContributionPct === undefined
        ? null
        : Number.isFinite(Number(ing.hydrationContributionPct)) &&
            Number(ing.hydrationContributionPct) >= 0 &&
            Number(ing.hydrationContributionPct) <= 100
          ? Number(ing.hydrationContributionPct)
          : null;

    return {
      name: cleanName,
      normalizedName: normalizeIngredientName(cleanName),
      weightGrams: Number.isFinite(weight) ? weight : NaN,
      groupName: normalizeGroupName(ing.groupName),
      ingredientType: normalizeIngredientType(ing.ingredientType) ?? "other",
      isBaseFlour: Boolean(ing.isBaseFlour),
      hydrationContributionPct: cleanHydration,
      isSalt: typeof ing.isSalt === "boolean" ? ing.isSalt : null,
      sortOrder: index,
    };
  });

  for (const ing of normalizedIngredients) {
    if (!ing.name) {
      return {
        ok: false,
        error: tErr(
          locale,
          "Todos os ingredientes precisam ter um nome.",
          "Every ingredient must have a name."
        ),
      };
    }
    if (!Number.isFinite(ing.weightGrams) || ing.weightGrams <= 0) {
      return {
        ok: false,
        error: tErr(
          locale,
          `Informe um peso válido (> 0 g) para "${ing.name}".`,
          `Enter a valid weight (> 0 g) for "${ing.name}".`
        ),
      };
    }
  }

  // Enforce monthly quota for FREE users (cancel never reaches this action)
  const quotaBefore = await getUserImportQuota(user.id, user.plan);
  if (!quotaBefore.canImport) {
    return {
      ok: false,
      error: tErr(
        locale,
        `Você atingiu o limite gratuito de ${FREE_MONTHLY_IMPORT_LIMIT} importações neste mês. Faça upgrade para o PRO para importações ilimitadas ou cadastre manualmente.`,
        `You reached the free limit of ${FREE_MONTHLY_IMPORT_LIMIT} imports this month. Upgrade to PRO for unlimited imports or create manually.`
      ),
    };
  }

  const safeSource: ImportSource =
    payload.source === "url" || payload.source === "backup"
      ? payload.source
      : "text";
  const safeSourceUrl = sanitizeOptionalUrl(payload.sourceUrl);
  const safeSourceAuthor =
    (payload.sourceAuthor ?? "").trim().slice(0, 120) || null;
  const cleanCategory = toStoredCategory(payload.category || "breads");
  const cleanInstructions = (payload.instructions ?? "").trim();
  const cleanYieldUnits =
    typeof payload.yieldUnits === "number" &&
    Number.isFinite(payload.yieldUnits) &&
    payload.yieldUnits > 0
      ? Math.round(payload.yieldUnits)
      : null;

  const contentLocale: AppLocale = isAppLocale(payload.contentLocale)
    ? payload.contentLocale
    : detectRecipeContentLocale(
        {
          title: cleanTitle,
          instructions: cleanInstructions,
          ingredientNames: normalizedIngredients.map((i) => i.name),
        },
        locale
      );

  const now = new Date();
  const formattedDate = formatShortDate(now, locale);
  const commitMessage = buildImportCommitMessage(
    safeSource,
    locale,
    formattedDate,
    safeSourceAuthor
  );

  try {
    const createdRecipe = await prisma.$transaction(async (tx) => {
      const recipe = await tx.recipe.create({
        data: {
          authorId: user.id,
          title: cleanTitle,
          category: cleanCategory,
          contentLocale,
          // Always created PRIVATE — publishing is always an explicit user action
          isPublic: false,
          currentVersionNumber: 1,
          importSource: safeSource,
          importSourceUrl: safeSourceUrl,
          importSourceAuthor: safeSourceAuthor,
          importedAt: now,
          versions: {
            create: {
              versionNumber: 1,
              title: cleanTitle,
              category: cleanCategory,
              commitMessage,
              instructions: cleanInstructions,
              yieldUnits: cleanYieldUnits,
              percentageBaseMode: "total_flour",
              ingredients: {
                create: normalizedIngredients.map((ing) => ({
                  name: ing.name,
                  weightGrams: ing.weightGrams,
                  groupName: ing.groupName,
                  ingredientType: ing.ingredientType,
                  isBaseFlour: ing.isBaseFlour,
                  hydrationContributionPct: ing.hydrationContributionPct,
                  isSalt: ing.isSalt,
                  sortOrder: ing.sortOrder,
                })),
              },
            },
          },
        },
        select: { id: true },
      });

      await tx.recipeImportEvent.create({
        data: {
          userId: user.id,
          recipeId: recipe.id,
          source: safeSource,
        },
      });

      return recipe;
    });

    const quotaAfter = await getUserImportQuota(user.id, user.plan);
    revalidatePath("/", "layout");

    return {
      ok: true,
      data: {
        recipeId: createdRecipe.id,
        quota: quotaAfter,
      },
    };
  } catch (err) {
    console.error("Erro ao salvar receita importada:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível salvar a receita importada.",
        "Could not save the imported recipe."
      ),
    };
  }
}
