"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { isProPlan } from "@/lib/constants";
import { normalizeIngredientName } from "@/lib/formula";
import {
  DEFAULT_APP_LOCALE,
  isAppLocale,
  LOCALE_COOKIE_NAME,
  type AppLocale,
} from "@/i18n/routing";
import {
  MAX_OVERHEAD_PCT,
  MAX_TARGET_MARGIN_PCT,
  validateRecipeEconomicsFields,
  type RecipeEconomicsFields,
} from "@/lib/pricing";
import {
  computeIngredientPriceImpact,
  type IngredientPriceImpactPreview,
  type PriceImpactRecipeInput,
} from "@/lib/price-impact";

export interface FinanceActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export type UpdateRecipeEconomicsPayload = Partial<RecipeEconomicsFields>;

export interface IngredientPriceHistoryEntry {
  id: string;
  ingredientName: string;
  normalizedName: string;
  previousPricePerKg: number | null;
  newPricePerKg: number | null;
  changedAt: string;
}

async function getActionLocale(userLocale?: string | null): Promise<AppLocale> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
    if (isAppLocale(raw)) return raw;
  } catch {
    // Ignore outside request context.
  }
  if (isAppLocale(userLocale)) return userLocale;
  return DEFAULT_APP_LOCALE;
}

function tErr(locale: AppLocale, pt: string, en: string): string {
  return locale === "en" ? en : pt;
}

function toNullableNumber(value?: number | null): number | null {
  if (value === undefined || value === null) return null;
  return Number(value);
}

export async function updateRecipeEconomicsAction(
  recipeId: string,
  payload: UpdateRecipeEconomicsPayload
): Promise<FinanceActionResult<RecipeEconomicsFields>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);

  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para salvar a precificação.",
        "You must be signed in to save pricing settings."
      ),
    };
  }

  if (!isProPlan(user.plan)) {
    return {
      ok: false,
      error: tErr(
        locale,
        "O simulador de precificação e margem é exclusivo do plano PRO.",
        "The pricing and margin simulator is available only on the PRO plan."
      ),
    };
  }

  const normalizedPayload: RecipeEconomicsFields = {
    packagingCostPerBatch: toNullableNumber(payload.packagingCostPerBatch),
    laborCostPerBatch: toNullableNumber(payload.laborCostPerBatch),
    overheadPct: toNullableNumber(payload.overheadPct),
    targetMarginPct: toNullableNumber(payload.targetMarginPct),
    salePricePerUnit: toNullableNumber(payload.salePricePerUnit),
  };

  const validationError = validateRecipeEconomicsFields(normalizedPayload);
  if (validationError) {
    if (validationError.code === "OVERHEAD_OUT_OF_RANGE") {
      return {
        ok: false,
        error: tErr(
          locale,
          `Os custos indiretos devem ficar entre 0% e ${MAX_OVERHEAD_PCT}%.`,
          `Overhead must be between 0% and ${MAX_OVERHEAD_PCT}%.`
        ),
      };
    }
    if (validationError.code === "TARGET_MARGIN_OUT_OF_RANGE") {
      return {
        ok: false,
        error: tErr(
          locale,
          `A margem alvo deve ficar entre 0% e ${MAX_TARGET_MARGIN_PCT}%.`,
          `Target margin must be between 0% and ${MAX_TARGET_MARGIN_PCT}%.`
        ),
      };
    }
    return {
      ok: false,
      error: tErr(
        locale,
        "Informe apenas valores numéricos maiores ou iguais a zero.",
        "Enter valid non-negative numeric values."
      ),
    };
  }

  try {
    const existing = await prisma.recipe.findUnique({
      where: { id: recipeId },
      select: { id: true, authorId: true },
    });

    if (!existing) {
      return {
        ok: false,
        error: tErr(locale, "Receita não encontrada.", "Recipe not found."),
      };
    }

    if (existing.authorId !== user.id) {
      return {
        ok: false,
        error: tErr(
          locale,
          "Apenas o autor da fórmula pode editar a precificação.",
          "Only the formula author can edit pricing settings."
        ),
      };
    }

    const updated = await prisma.recipe.update({
      where: { id: recipeId },
      data: {
        packagingCostPerBatch: normalizedPayload.packagingCostPerBatch,
        laborCostPerBatch: normalizedPayload.laborCostPerBatch,
        overheadPct: normalizedPayload.overheadPct,
        targetMarginPct: normalizedPayload.targetMarginPct,
        salePricePerUnit: normalizedPayload.salePricePerUnit,
      },
      select: {
        packagingCostPerBatch: true,
        laborCostPerBatch: true,
        overheadPct: true,
        targetMarginPct: true,
        salePricePerUnit: true,
      },
    });

    revalidatePath("/", "layout");

    return {
      ok: true,
      data: {
        packagingCostPerBatch: updated.packagingCostPerBatch ?? null,
        laborCostPerBatch: updated.laborCostPerBatch ?? null,
        overheadPct: updated.overheadPct ?? null,
        targetMarginPct: updated.targetMarginPct ?? null,
        salePricePerUnit: updated.salePricePerUnit ?? null,
      },
    };
  } catch (err) {
    console.error("Erro ao salvar precificação da receita:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível salvar a precificação da receita.",
        "Could not save recipe pricing."
      ),
    };
  }
}

export async function previewIngredientPriceImpactAction(
  ingredientName: string,
  newPricePerKg: number | null
): Promise<FinanceActionResult<IngredientPriceImpactPreview>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);

  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para simular o impacto de preço.",
        "You must be signed in to preview price impact."
      ),
    };
  }

  if (!isProPlan(user.plan)) {
    return {
      ok: false,
      error: tErr(
        locale,
        "O alerta de impacto de preço é exclusivo do plano PRO.",
        "Price impact alerts are available only on the PRO plan."
      ),
    };
  }

  const cleanName = ingredientName?.trim() ?? "";
  if (!cleanName) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Informe o nome do insumo.",
        "Enter an ingredient name."
      ),
    };
  }

  const cleanPrice =
    newPricePerKg !== undefined && newPricePerKg !== null
      ? Number(newPricePerKg)
      : null;
  if (cleanPrice !== null && (!Number.isFinite(cleanPrice) || cleanPrice < 0)) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Informe um preço por kg válido (maior ou igual a 0).",
        "Enter a valid price per kg (0 or greater)."
      ),
    };
  }

  try {
    const [recipes, catalogItems] = await Promise.all([
      prisma.recipe.findMany({
        where: { authorId: user.id },
        select: {
          id: true,
          title: true,
          currentVersionNumber: true,
          packagingCostPerBatch: true,
          laborCostPerBatch: true,
          overheadPct: true,
          targetMarginPct: true,
          salePricePerUnit: true,
          versions: {
            select: {
              versionNumber: true,
              yieldUnits: true,
              percentageBaseMode: true,
              showHydration: true,
              prefermentGroups: true,
              ingredients: {
                orderBy: { sortOrder: "asc" },
                select: {
                  id: true,
                  name: true,
                  weightGrams: true,
                  pricePerKg: true,
                  isPriceOverride: true,
                  groupName: true,
                  ingredientType: true,
                  isBaseFlour: true,
                  isPreferment: true,
                  prefermentType: true,
                  prefermentHydrationPct: true,
                  prefermentFlourGrams: true,
                  prefermentWaterGrams: true,
                  hydrationContributionPct: true,
                  isSalt: true,
                  sortOrder: true,
                },
              },
            },
          },
        },
      }),
      prisma.userIngredientPrice.findMany({
        where: { userId: user.id },
        select: {
          name: true,
          normalizedName: true,
          pricePerKg: true,
        },
      }),
    ]);

    const recipeInputs: PriceImpactRecipeInput[] = [];
    for (const recipe of recipes) {
      const currentVersion =
        recipe.versions.find(
          (v: { versionNumber: number }) =>
            v.versionNumber === recipe.currentVersionNumber
        ) ?? recipe.versions[0];
      if (!currentVersion) continue;

      recipeInputs.push({
        id: recipe.id,
        title: recipe.title,
        currentVersionNumber: recipe.currentVersionNumber,
        yieldUnits: currentVersion.yieldUnits ?? null,
        percentageBaseMode: currentVersion.percentageBaseMode,
        showHydration: currentVersion.showHydration,
        prefermentGroups: currentVersion.prefermentGroups,
        economics: {
          packagingCostPerBatch: recipe.packagingCostPerBatch ?? null,
          laborCostPerBatch: recipe.laborCostPerBatch ?? null,
          overheadPct: recipe.overheadPct ?? null,
          targetMarginPct: recipe.targetMarginPct ?? null,
          salePricePerUnit: recipe.salePricePerUnit ?? null,
        },
        ingredients: currentVersion.ingredients,
      });
    }

    const preview = computeIngredientPriceImpact({
      ingredientName: cleanName,
      newPricePerKg: cleanPrice,
      recipes: recipeInputs,
      catalogItems,
    });

    return { ok: true, data: preview };
  } catch (err) {
    console.error("Erro ao calcular impacto de preço de insumo:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível calcular o impacto nas receitas.",
        "Could not compute recipe price impact."
      ),
    };
  }
}

export async function getIngredientPriceHistoryAction(
  rawNormalizedName: string
): Promise<FinanceActionResult<IngredientPriceHistoryEntry[]>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);

  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para consultar o histórico de preços.",
        "You must be signed in to view price history."
      ),
    };
  }

  if (!isProPlan(user.plan)) {
    return {
      ok: false,
      error: tErr(
        locale,
        "O histórico de preços de insumos é exclusivo do plano PRO.",
        "Ingredient price history is available only on the PRO plan."
      ),
    };
  }

  const normalizedName = normalizeIngredientName(rawNormalizedName ?? "");
  if (!normalizedName) {
    return { ok: true, data: [] };
  }

  try {
    const rows = await prisma.userIngredientPriceHistory.findMany({
      where: {
        userId: user.id,
        normalizedName,
      },
      orderBy: { changedAt: "desc" },
      take: 10,
      select: {
        id: true,
        ingredientName: true,
        normalizedName: true,
        previousPricePerKg: true,
        newPricePerKg: true,
        changedAt: true,
      },
    });

    return {
      ok: true,
      data: rows.map(
        (row: {
          id: string;
          ingredientName: string;
          normalizedName: string;
          previousPricePerKg: number | null;
          newPricePerKg: number | null;
          changedAt: Date;
        }) => ({
          id: row.id,
          ingredientName: row.ingredientName,
          normalizedName: row.normalizedName,
          previousPricePerKg: row.previousPricePerKg ?? null,
          newPricePerKg: row.newPricePerKg ?? null,
          changedAt: row.changedAt.toISOString(),
        })
      ),
    };
  } catch (err) {
    console.error("Erro ao consultar histórico de preços:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível carregar o histórico de preços.",
        "Could not load price history."
      ),
    };
  }
}
