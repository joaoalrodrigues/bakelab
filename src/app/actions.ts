"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, setLocalePreferenceCookie } from "@/lib/auth";
import { toStoredCategory } from "@/lib/categories";
import { detectRecipeContentLocale } from "@/lib/language-detect";
import {
  validateRecipeYieldPayload,
  type NormalizedRecipeYieldData,
  type UpdateRecipeYieldPayload,
} from "@/lib/yield";
import {
  DEFAULT_APP_LOCALE,
  isAppLocale,
  LOCALE_COOKIE_NAME,
  type AppLocale,
} from "@/i18n/routing";

async function getActionLocale(userLocale?: string | null): Promise<AppLocale> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
    if (isAppLocale(raw)) return raw;
  } catch {
    // Ignore outside request context (e.g., unit tests).
  }
  if (isAppLocale(userLocale)) return userLocale;
  return DEFAULT_APP_LOCALE;
}

function tErr(locale: AppLocale, pt: string, en: string): string {
  return locale === "en" ? en : pt;
}
import {
  canUseCostFeatures,
  FREE_MAX_PRIVATE_RECIPES,
  isProPlan,
  normalizeIngredientType,
  normalizePercentageBaseMode,
  normalizePrefermentType,
  SUPPORTED_CURRENCIES,
  type CurrencyCode,
  type PercentageBaseMode,
  type UserPlan,
} from "@/lib/constants";
import {
  decomposePrefermentIngredient,
  getIngredientGroupKey,
  normalizeIngredientName,
  normalizePrefermentGroups,
  sanitizeHydrationContributionPct,
  sanitizeNonNegativeNumber,
  type FormulaIngredientInput,
} from "@/lib/formula";
import { buildCatalogPriceMap } from "@/lib/ingredient-catalog";
import {
  searchUsersByHandle,
  type UserSearchSummary,
} from "@/lib/profile-data";
import { validateImageInput } from "@/lib/media";
import { deleteBakePhoto, storeBakePhoto } from "@/lib/storage";
import {
  canDeleteBakeLog,
  canDeleteRecipeComment,
  canWriteBakeLog,
  canWriteRecipeComment,
  validateBakeLogPayload,
  validateRecipeCommentBody,
  type AddBakeLogPayload,
  type RecipeCommentEntry,
} from "@/lib/bake-log";

export interface CommitRecipePayload {
  title: string;
  category: string;
  contentLocale?: AppLocale;
  commitMessage: string;
  instructions: string;
  ingredients: FormulaIngredientInput[];
  percentageBaseMode?: PercentageBaseMode;
  showHydration?: boolean | null;
  prefermentGroups?: string[];
  yieldUnits?: number | null;
  yieldUnitWeightGrams?: number | null;
  yieldPanSize?: string | null;
  isPublic?: boolean;
  forkedFromId?: string | null;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

function validateRecipePayload(
  payload: CommitRecipePayload,
  locale: AppLocale = "pt"
): string | null {
  if (!payload.title || payload.title.trim().length < 2) {
    return tErr(
      locale,
      "Informe um título com pelo menos 2 caracteres.",
      "Enter a title with at least 2 characters."
    );
  }
  if (!payload.category || payload.category.trim().length === 0) {
    return tErr(
      locale,
      "Selecione ou informe uma categoria.",
      "Select or enter a category."
    );
  }
  if (!payload.commitMessage || payload.commitMessage.trim().length < 3) {
    return tErr(
      locale,
      "Descreva a nota da revisão (o que mudou na receita) com pelo menos 3 caracteres.",
      "Describe the revision note (what changed) with at least 3 characters."
    );
  }

  const validIngredients = payload.ingredients.filter(
    (ing) => ing.name.trim().length > 0
  );
  if (validIngredients.length === 0) {
    return tErr(
      locale,
      "Adicione pelo menos um ingrediente à fórmula.",
      "Add at least one ingredient to the formula."
    );
  }

  const hasInvalidWeight = validIngredients.some(
    (ing) => !Number.isFinite(ing.weightGrams) || ing.weightGrams <= 0
  );
  if (hasInvalidWeight) {
    return tErr(
      locale,
      "Todos os ingredientes devem ter peso maior que 0 g.",
      "All ingredients must have a weight greater than 0 g."
    );
  }

  const hasInvalidPrice = validIngredients.some(
    (ing) =>
      ing.pricePerKg !== undefined &&
      ing.pricePerKg !== null &&
      (!Number.isFinite(ing.pricePerKg) || ing.pricePerKg < 0)
  );
  if (hasInvalidPrice) {
    return tErr(
      locale,
      "O preço por kg dos ingredientes não pode ser negativo.",
      "Ingredient price per kg cannot be negative."
    );
  }

  const hasInvalidGroup = validIngredients.some(
    (ing) =>
      typeof ing.groupName === "string" && ing.groupName.trim().length > 60
  );
  if (hasInvalidGroup) {
    return tErr(
      locale,
      "O nome da seção/grupo de um ingrediente deve ter no máximo 60 caracteres.",
      "Section/group name must be at most 60 characters."
    );
  }

  const hasInvalidHydrationContribution = validIngredients.some(
    (ing) =>
      ing.hydrationContributionPct !== undefined &&
      ing.hydrationContributionPct !== null &&
      (!Number.isFinite(ing.hydrationContributionPct) ||
        ing.hydrationContributionPct < 0 ||
        ing.hydrationContributionPct > 100)
  );
  if (hasInvalidHydrationContribution) {
    return tErr(
      locale,
      "A contribuição de água de um ingrediente deve estar entre 0% e 100%.",
      "An ingredient's water contribution must be between 0% and 100%."
    );
  }

  for (const ing of validIngredients) {
    if (!ing.isPreferment) continue;
    const hasFlour =
      ing.prefermentFlourGrams !== undefined &&
      ing.prefermentFlourGrams !== null;
    const hasWater =
      ing.prefermentWaterGrams !== undefined &&
      ing.prefermentWaterGrams !== null;

    if (hasFlour || hasWater) {
      const flour = ing.prefermentFlourGrams ?? 0;
      const water = ing.prefermentWaterGrams ?? 0;
      if (
        !Number.isFinite(flour) ||
        !Number.isFinite(water) ||
        flour < 0 ||
        water < 0
      ) {
        return tErr(
          locale,
          `Informe valores válidos de farinha e água para o pré-fermento "${ing.name.trim()}".`,
          `Enter valid flour and water values for preferment "${ing.name.trim()}".`
        );
      }
      if (flour + water > ing.weightGrams + 0.01) {
        return tErr(
          locale,
          `A soma de farinha e água do pré-fermento "${ing.name.trim()}" não pode exceder seu peso total (${ing.weightGrams} g).`,
          `Flour plus water for preferment "${ing.name.trim()}" cannot exceed its total weight (${ing.weightGrams} g).`
        );
      }
    } else if (
      ing.prefermentHydrationPct !== undefined &&
      ing.prefermentHydrationPct !== null &&
      (!Number.isFinite(ing.prefermentHydrationPct) ||
        ing.prefermentHydrationPct < 0 ||
        ing.prefermentHydrationPct > 1000)
    ) {
      return tErr(
        locale,
        `A hidratação do pré-fermento "${ing.name.trim()}" deve ser maior ou igual a 0%.`,
        `Hydration for preferment "${ing.name.trim()}" must be greater than or equal to 0%.`
      );
    }
  }

  const baseMode = normalizePercentageBaseMode(payload.percentageBaseMode);
  if (baseMode !== "total_weight") {
    const hasBaseIngredient = validIngredients.some((ing) => {
      if (ing.isPreferment) {
        const decomp = decomposePrefermentIngredient(ing.weightGrams, ing);
        return Boolean(decomp && decomp.flourGrams > 0);
      }
      return Boolean(ing.isBaseFlour);
    });
    if (!hasBaseIngredient) {
      return baseMode === "custom_base"
        ? tErr(
            locale,
            "Marque pelo menos um ingrediente na Base Selecionada (100%) ou mude o modo para Massa Total.",
            "Mark at least one ingredient in the Selected Base (100%) or switch to Total Weight mode."
          )
        : tErr(
            locale,
            "Marque pelo menos um ingrediente como Farinha Base (100%) para calcular a Porcentagem do Padeiro.",
            "Mark at least one ingredient as Base Flour (100%) to calculate Baker's Percentage."
          );
    }
  }

  if (payload.yieldUnits !== undefined && payload.yieldUnits !== null) {
    if (
      !Number.isFinite(payload.yieldUnits) ||
      !Number.isInteger(payload.yieldUnits) ||
      payload.yieldUnits <= 0
    ) {
      return tErr(
        locale,
        "O número de unidades/porções deve ser um número inteiro maior que zero.",
        "Number of units/servings must be a whole number greater than zero."
      );
    }
  }

  if (
    payload.yieldUnitWeightGrams !== undefined &&
    payload.yieldUnitWeightGrams !== null
  ) {
    if (
      !Number.isFinite(payload.yieldUnitWeightGrams) ||
      payload.yieldUnitWeightGrams <= 0
    ) {
      return tErr(
        locale,
        "O peso por unidade deve ser maior que 0 g.",
        "Weight per unit must be greater than 0 g."
      );
    }
  }

  if (payload.yieldPanSize !== undefined && payload.yieldPanSize !== null) {
    if (payload.yieldPanSize.trim().length > 120) {
      return tErr(
        locale,
        "O tamanho da forma deve ter no máximo 120 caracteres.",
        "Pan size must be at most 120 characters."
      );
    }
  }

  return null;
}

function normalizeYield(payload: CommitRecipePayload) {
  const yieldUnits =
    payload.yieldUnits !== undefined &&
    payload.yieldUnits !== null &&
    Number.isFinite(payload.yieldUnits) &&
    payload.yieldUnits > 0
      ? Math.round(payload.yieldUnits)
      : null;

  const yieldUnitWeightGrams =
    payload.yieldUnitWeightGrams !== undefined &&
    payload.yieldUnitWeightGrams !== null &&
    Number.isFinite(payload.yieldUnitWeightGrams) &&
    payload.yieldUnitWeightGrams > 0
      ? Number(payload.yieldUnitWeightGrams)
      : null;

  const trimmedPan = payload.yieldPanSize?.trim() ?? "";
  const yieldPanSize = trimmedPan.length > 0 ? trimmedPan : null;

  return { yieldUnits, yieldUnitWeightGrams, yieldPanSize };
}

function normalizeIngredients(ingredients: FormulaIngredientInput[]) {
  return ingredients
    .filter((ing) => ing.name.trim().length > 0)
    .map((ing, index) => {
      const trimmedGroup = ing.groupName?.trim().replace(/\s+/g, " ") ?? "";
      const normalizedType = normalizeIngredientType(ing.ingredientType);
      const isPreferment =
        normalizedType === "preferment" || Boolean(ing.isPreferment);
      const effectiveType = isPreferment ? "preferment" : normalizedType;
      const prefermentFlourGrams = isPreferment
        ? sanitizeNonNegativeNumber(ing.prefermentFlourGrams)
        : null;
      const prefermentWaterGrams = isPreferment
        ? sanitizeNonNegativeNumber(ing.prefermentWaterGrams)
        : null;
      const hasComposition =
        prefermentFlourGrams !== null || prefermentWaterGrams !== null;
      const prefermentHydrationPct =
        isPreferment && !hasComposition
          ? (sanitizeNonNegativeNumber(ing.prefermentHydrationPct) ?? 100)
          : null;

      return {
        name: ing.name.trim(),
        weightGrams: Number(ing.weightGrams),
        pricePerKg: isPreferment
          ? null
          : ing.pricePerKg !== undefined &&
              ing.pricePerKg !== null &&
              Number.isFinite(ing.pricePerKg) &&
              ing.pricePerKg >= 0
            ? Number(ing.pricePerKg)
            : null,
        isPriceOverride: isPreferment ? false : Boolean(ing.isPriceOverride),
        groupName: trimmedGroup.length > 0 ? trimmedGroup : null,
        ingredientType: effectiveType,
        isBaseFlour: isPreferment ? false : Boolean(ing.isBaseFlour),
        isPreferment,
        prefermentType: isPreferment
          ? (normalizePrefermentType(ing.prefermentType) ?? "levain")
          : null,
        prefermentHydrationPct,
        prefermentFlourGrams: hasComposition ? (prefermentFlourGrams ?? 0) : null,
        prefermentWaterGrams: hasComposition ? (prefermentWaterGrams ?? 0) : null,
        hydrationContributionPct: isPreferment
          ? null
          : sanitizeHydrationContributionPct(ing.hydrationContributionPct),
        isSalt: isPreferment
          ? null
          : effectiveType !== null
            ? effectiveType === "salt"
            : typeof ing.isSalt === "boolean"
              ? ing.isSalt
              : null,
        sortOrder: index,
      };
    });
}

function normalizeFormulaVersionSettings(
  payload: CommitRecipePayload,
  cleanIngredients: ReturnType<typeof normalizeIngredients>
) {
  const existingGroupKeys = new Set(
    cleanIngredients
      .map((ing) => getIngredientGroupKey(ing.groupName))
      .filter((key) => key !== "__ungrouped__")
  );
  const prefermentGroups = normalizePrefermentGroups(
    payload.prefermentGroups
  ).filter((key) => existingGroupKeys.has(key));

  return {
    percentageBaseMode: normalizePercentageBaseMode(payload.percentageBaseMode),
    showHydration:
      typeof payload.showHydration === "boolean" ? payload.showHydration : null,
    prefermentGroups,
  };
}

type PreviousIngredientPrice = {
  name: string;
  groupName: string | null;
  pricePerKg: number | null;
  isPriceOverride: boolean;
};

async function resolveIngredientsSnapshotForCommit(
  tx: Pick<typeof prisma, "userIngredientPrice">,
  userId: string,
  userPlan: UserPlan,
  ingredients: ReturnType<typeof normalizeIngredients>,
  previousIngredients: PreviousIngredientPrice[] = []
) {
  if (!canUseCostFeatures(userPlan)) {
    const exactPool = new Map<string, PreviousIngredientPrice[]>();
    const namePool = new Map<string, PreviousIngredientPrice[]>();

    for (const prev of previousIngredients) {
      const exactKey = `${getIngredientGroupKey(prev.groupName)}::${normalizeIngredientName(prev.name)}`;
      const exactList = exactPool.get(exactKey) ?? [];
      exactList.push(prev);
      exactPool.set(exactKey, exactList);

      const nameKey = normalizeIngredientName(prev.name);
      const nameList = namePool.get(nameKey) ?? [];
      nameList.push(prev);
      namePool.set(nameKey, nameList);
    }

    return ingredients.map((ing) => {
      if (ing.isPreferment) {
        return {
          ...ing,
          pricePerKg: null,
          isPriceOverride: false,
        };
      }
      const exactKey = `${getIngredientGroupKey(ing.groupName)}::${normalizeIngredientName(ing.name)}`;
      const matched =
        exactPool.get(exactKey)?.shift() ??
        namePool.get(normalizeIngredientName(ing.name))?.shift();

      return {
        ...ing,
        pricePerKg: matched?.pricePerKg ?? null,
        isPriceOverride: matched?.isPriceOverride ?? false,
      };
    });
  }

  const catalogRows = await tx.userIngredientPrice.findMany({
    where: { userId },
    select: { name: true, normalizedName: true, pricePerKg: true },
  });
  const catalogMap = buildCatalogPriceMap(catalogRows);

  return ingredients.map((ing) => {
    if (ing.isPreferment) {
      return {
        ...ing,
        pricePerKg: null,
        isPriceOverride: false,
      };
    }
    if (ing.isPriceOverride) {
      return ing;
    }
    const catalogPrice = catalogMap.get(normalizeIngredientName(ing.name));
    if (catalogPrice !== undefined) {
      return {
        ...ing,
        pricePerKg: catalogPrice,
        isPriceOverride: false,
      };
    }
    return ing;
  });
}

export async function createRecipeAction(
  payload: CommitRecipePayload
): Promise<ActionResult<{ recipeId: string; versionNumber: number }>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para criar uma fórmula.",
        "You must be signed in to create a formula."
      ),
    };
  }

  const validationError = validateRecipePayload(payload, locale);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  const cleanTitle = payload.title.trim();
  const cleanCategory = toStoredCategory(payload.category);
  const cleanCommit = payload.commitMessage.trim();
  const cleanInstructions = payload.instructions.trim();
  const cleanIngredients = normalizeIngredients(payload.ingredients);
  const detectedContentLocale: AppLocale = isAppLocale(payload.contentLocale)
    ? payload.contentLocale
    : detectRecipeContentLocale(
        {
          title: cleanTitle,
          commitMessage: cleanCommit,
          instructions: cleanInstructions,
          ingredientNames: cleanIngredients.map((i) => i.name),
        },
        "pt"
      );
  const cleanYield = normalizeYield(payload);
  const cleanSettings = normalizeFormulaVersionSettings(
    payload,
    cleanIngredients
  );
  const cleanForkedFromId = payload.forkedFromId?.trim() || null;

  try {
    const created = await prisma.$transaction(async (tx) => {
      if (!Boolean(payload.isPublic) && !isProPlan(user.plan)) {
        const privateCount = await tx.recipe.count({
          where: { authorId: user.id, isPublic: false },
        });
        if (privateCount >= FREE_MAX_PRIVATE_RECIPES) {
          throw new Error("PRIVATE_RECIPE_LIMIT_REACHED");
        }
      }

      if (cleanForkedFromId) {
        const source = await tx.recipe.findUnique({
          where: { id: cleanForkedFromId },
          select: { id: true, isPublic: true, authorId: true },
        });

        if (!source || (!source.isPublic && source.authorId !== user.id)) {
          throw new Error("FORK_SOURCE_INVALID");
        }
      }

      const recipe = await tx.recipe.create({
        data: {
          authorId: user.id,
          title: cleanTitle,
          category: cleanCategory,
          contentLocale: detectedContentLocale,
          isPublic: Boolean(payload.isPublic),
          currentVersionNumber: 1,
          ...(cleanForkedFromId ? { forkedFromId: cleanForkedFromId } : {}),
        },
      });

      const snapshotIngredients = await resolveIngredientsSnapshotForCommit(
        tx,
        user.id,
        user.plan,
        cleanIngredients
      );

      await tx.recipeVersion.create({
        data: {
          recipeId: recipe.id,
          versionNumber: 1,
          title: cleanTitle,
          category: cleanCategory,
          commitMessage: cleanCommit,
          instructions: cleanInstructions,
          yieldUnits: cleanYield.yieldUnits,
          yieldUnitWeightGrams: cleanYield.yieldUnitWeightGrams,
          yieldPanSize: cleanYield.yieldPanSize,
          percentageBaseMode: cleanSettings.percentageBaseMode,
          showHydration: cleanSettings.showHydration,
          prefermentGroups: cleanSettings.prefermentGroups,
          ingredients: {
            create: snapshotIngredients,
          },
        },
      });

      return recipe;
    });

    revalidatePath("/", "layout");
    return {
      ok: true,
      data: { recipeId: created.id, versionNumber: 1 },
    };
  } catch (err) {
    if (err instanceof Error && err.message === "PRIVATE_RECIPE_LIMIT_REACHED") {
      return {
        ok: false,
        error: tErr(
          locale,
          `O plano gratuito permite no máximo ${FREE_MAX_PRIVATE_RECIPES} receitas privadas. Salve como pública ou faça upgrade para o PRO para receitas privadas ilimitadas.`,
          `The Free plan allows up to ${FREE_MAX_PRIVATE_RECIPES} private recipes. Save as public or upgrade to PRO for unlimited private recipes.`
        ),
      };
    }
    if (err instanceof Error && err.message === "FORK_SOURCE_INVALID") {
      return {
        ok: false,
        error: tErr(
          locale,
          "A fórmula original selecionada para fork não existe ou é privada.",
          "The original formula selected for forking does not exist or is private."
        ),
      };
    }
    console.error("Erro ao criar receita:", err);
    return {
      ok: false,
      error:
        "Não foi possível salvar a receita no banco de dados. Verifique a conexão com o PostgreSQL.",
    };
  }
}

export async function commitNewVersionAction(
  recipeId: string,
  payload: CommitRecipePayload
): Promise<ActionResult<{ recipeId: string; versionNumber: number }>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para editar uma fórmula.",
        "You must be signed in to edit a formula."
      ),
    };
  }

  const validationError = validateRecipePayload(payload, locale);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  const cleanTitle = payload.title.trim();
  const cleanCategory = toStoredCategory(payload.category);
  const cleanCommit = payload.commitMessage.trim();
  const cleanInstructions = payload.instructions.trim();
  const cleanIngredients = normalizeIngredients(payload.ingredients);
  const explicitContentLocale = isAppLocale(payload.contentLocale)
    ? payload.contentLocale
    : undefined;
  const cleanYield = normalizeYield(payload);
  const cleanSettings = normalizeFormulaVersionSettings(
    payload,
    cleanIngredients
  );

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.recipe.findUnique({
        where: { id: recipeId },
        include: {
          versions: {
            orderBy: { versionNumber: "desc" },
            take: 1,
            select: {
              versionNumber: true,
              ingredients: {
                orderBy: { sortOrder: "asc" },
                select: {
                  name: true,
                  groupName: true,
                  pricePerKg: true,
                  isPriceOverride: true,
                },
              },
            },
          },
        },
      });

      if (!existing) {
        throw new Error("RECIPE_NOT_FOUND");
      }

      if (existing.authorId !== user.id) {
        throw new Error("FORBIDDEN");
      }

      if (
        typeof payload.isPublic === "boolean" &&
        !payload.isPublic &&
        existing.isPublic &&
        !isProPlan(user.plan)
      ) {
        const privateCount = await tx.recipe.count({
          where: { authorId: user.id, isPublic: false },
        });
        if (privateCount >= FREE_MAX_PRIVATE_RECIPES) {
          throw new Error("PRIVATE_RECIPE_LIMIT_REACHED");
        }
      }

      const latestVersion = existing.versions[0];
      const latestNum =
        latestVersion?.versionNumber ?? existing.currentVersionNumber;
      const nextVersionNumber = latestNum + 1;

      const snapshotIngredients = await resolveIngredientsSnapshotForCommit(
        tx,
        user.id,
        user.plan,
        cleanIngredients,
        latestVersion?.ingredients ?? []
      );

      await tx.recipeVersion.create({
        data: {
          recipeId: existing.id,
          versionNumber: nextVersionNumber,
          title: cleanTitle,
          category: cleanCategory,
          commitMessage: cleanCommit,
          instructions: cleanInstructions,
          yieldUnits: cleanYield.yieldUnits,
          yieldUnitWeightGrams: cleanYield.yieldUnitWeightGrams,
          yieldPanSize: cleanYield.yieldPanSize,
          percentageBaseMode: cleanSettings.percentageBaseMode,
          showHydration: cleanSettings.showHydration,
          prefermentGroups: cleanSettings.prefermentGroups,
          ingredients: {
            create: snapshotIngredients,
          },
        },
      });

      await tx.recipe.update({
        where: { id: existing.id },
        data: {
          title: cleanTitle,
          category: cleanCategory,
          ...(explicitContentLocale
            ? { contentLocale: explicitContentLocale }
            : {}),
          ...(typeof payload.isPublic === "boolean"
            ? { isPublic: payload.isPublic }
            : {}),
          currentVersionNumber: nextVersionNumber,
        },
      });

      return { recipeId: existing.id, versionNumber: nextVersionNumber };
    });

    revalidatePath("/", "layout");
    return { ok: true, data: result };
  } catch (err) {
    if (err instanceof Error && err.message === "PRIVATE_RECIPE_LIMIT_REACHED") {
      return {
        ok: false,
        error: tErr(
          locale,
          `O plano gratuito permite no máximo ${FREE_MAX_PRIVATE_RECIPES} receitas privadas. Mantenha como pública ou faça upgrade para o PRO.`,
          `The Free plan allows up to ${FREE_MAX_PRIVATE_RECIPES} private recipes. Keep it public or upgrade to PRO.`
        ),
      };
    }
    if (err instanceof Error && err.message === "RECIPE_NOT_FOUND") {
      return {
        ok: false,
        error: tErr(locale, "Receita não encontrada.", "Recipe not found."),
      };
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return {
        ok: false,
        error: tErr(
          locale,
          "Você não tem permissão para alterar a fórmula de outro usuário.",
          "You do not have permission to edit another user's formula."
        ),
      };
    }
    console.error("Erro ao criar nova versão:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Erro ao registrar nova versão no banco de dados.",
        "Error saving the new version to the database."
      ),
    };
  }
}

export type { AddBakeLogPayload };

export async function addBakeLogAction(
  recipeId: string,
  payload: AddBakeLogPayload
): Promise<ActionResult<{ id: string }>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Entre ou crie uma conta para registrar notas no Diário de Fornada.",
        "Sign in or create an account to log entries in the Bake Diary."
      ),
    };
  }

  const validation = validateBakeLogPayload(payload, locale, {
    plan: user.plan,
  });
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const data = validation.data;

  try {
    const recipe = await prisma.recipe.findUnique({
      where: { id: recipeId },
      select: { id: true, isPublic: true, authorId: true },
    });

    if (!recipe || (!recipe.isPublic && recipe.authorId !== user.id)) {
      return {
        ok: false,
        error: tErr(locale, "Receita não encontrada.", "Recipe not found."),
      };
    }

    if (!canWriteBakeLog(recipe, user.id)) {
      return {
        ok: false,
        error:
          "Apenas o dono da fórmula pode registrar fornadas neste diário. Faça um fork para manter o seu próprio diário ou deixe um comentário.",
      };
    }

    let resolvedVersionId: string | null = null;
    if (data.versionId) {
      const matchedVersion = await prisma.recipeVersion.findFirst({
        where: {
          id: data.versionId,
          recipeId,
        },
        select: { id: true },
      });
      resolvedVersionId = matchedVersion?.id ?? null;
    }

    if (!resolvedVersionId) {
      const fallbackVersion = await prisma.recipeVersion.findFirst({
        where: {
          recipeId,
          versionNumber: data.versionNumber,
        },
        select: { id: true },
      });
      resolvedVersionId = fallbackVersion?.id ?? null;
    }

    // Proteção contra duplo envio acidental em janela curta
    const recentWindowStart = new Date(Date.now() - 8000);
    const duplicate = await prisma.bakeLog.findFirst({
      where: {
        recipeId,
        authorId: user.id,
        versionNumber: data.versionNumber,
        outcome: data.outcome,
        ovenTempC: data.ovenTempC,
        bakeTimeMinutes: data.bakeTimeMinutes,
        fermentationTime: data.fermentationTime,
        ambientTempC: data.ambientTempC,
        doughTempC: data.doughTempC,
        scaleUsed: data.scaleUsed,
        notes: data.notes,
        bakedAt: { gte: recentWindowStart },
      },
      select: { id: true },
    });

    if (duplicate) {
      return {
        ok: false,
        error:
          "Esta fornada acabou de ser registrada. Limpe ou altere os campos antes de enviar outro registro.",
      };
    }

    const storedPhotos = await Promise.all(
      data.photos.map(async (photo, idx) => {
        const stored = await storeBakePhoto({
          dataOrUrl: photo.url,
          userId: user.id,
          recipeId,
          photoIndex: idx,
        });
        return {
          url: stored.url,
          caption: photo.caption ?? null,
          sortOrder: idx,
        };
      })
    );

    const log = await prisma.bakeLog.create({
      data: {
        recipeId,
        authorId: user.id,
        versionId: resolvedVersionId,
        versionNumber: data.versionNumber,
        outcome: data.outcome,
        ovenTempC: data.ovenTempC,
        bakeTimeMinutes: data.bakeTimeMinutes,
        fermentationTime: data.fermentationTime,
        ambientTempC: data.ambientTempC,
        doughTempC: data.doughTempC,
        scaleUsed: data.scaleUsed,
        photoUrl: storedPhotos[0]?.url ?? null,
        ...(storedPhotos.length > 0
          ? { photos: { create: storedPhotos } }
          : {}),
        notes: data.notes,
      },
    });

    revalidatePath("/", "layout");
    return { ok: true, data: { id: log.id } };
  } catch (err) {
    console.error("Erro ao adicionar diário de fornada:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Erro ao salvar registro no Diário de Fornada.",
        "Error saving entry in the Bake Diary."
      ),
    };
  }
}

export async function deleteBakeLogAction(
  recipeId: string,
  logId: string
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Faça login para remover registros do diário.",
        "Sign in to remove diary entries."
      ),
    };
  }

  try {
    const log = await prisma.bakeLog.findFirst({
      where: { id: logId, recipeId },
      select: {
        id: true,
        authorId: true,
        photoUrl: true,
        photos: { select: { url: true } },
        recipe: { select: { authorId: true } },
      },
    });

    if (!log) {
      return {
        ok: false,
        error: tErr(
          locale,
          "Registro de fornada não encontrado.",
          "Bake diary entry not found."
        ),
      };
    }

    if (
      !canDeleteBakeLog(
        { authorId: log.authorId, recipeAuthorId: log.recipe.authorId },
        user.id
      )
    ) {
      return {
        ok: false,
        error: tErr(
          locale,
          "Você só pode remover registros do seu próprio diário.",
          "You can only remove entries from your own diary."
        ),
      };
    }

    await prisma.bakeLog.delete({ where: { id: log.id } });

    const photoUrlsToDelete = Array.from(
      new Set(
        [log.photoUrl, ...log.photos.map((p) => p.url)].filter(
          (u): u is string => typeof u === "string" && u.length > 0
        )
      )
    );
    if (photoUrlsToDelete.length > 0) {
      await Promise.allSettled(
        photoUrlsToDelete.map((url) => deleteBakePhoto(url))
      );
    }

    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    console.error("Erro ao remover nota de fornada:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível remover o registro do diário.",
        "Could not remove the diary entry."
      ),
    };
  }
}

export async function addRecipeCommentAction(
  recipeId: string,
  payload: { body: string }
): Promise<ActionResult<{ comment: RecipeCommentEntry }>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Entre ou crie uma conta para comentar nesta fórmula.",
        "Sign in or create an account to comment on this formula."
      ),
    };
  }

  const bodyCheck = validateRecipeCommentBody(payload?.body, locale);
  if (!bodyCheck.ok) {
    return { ok: false, error: bodyCheck.error };
  }

  try {
    const recipe = await prisma.recipe.findUnique({
      where: { id: recipeId },
      select: { id: true, isPublic: true, authorId: true },
    });

    if (!recipe) {
      return {
        ok: false,
        error: tErr(locale, "Receita não encontrada.", "Recipe not found."),
      };
    }

    if (!recipe.isPublic) {
      return {
        ok: false,
        error: tErr(
          locale,
          "Comentários estão desativados em receitas privadas. Use o Diário de Fornada para suas notas privadas.",
          "Comments are disabled on private recipes. Use the Bake Diary for your private notes."
        ),
      };
    }

    if (!canWriteRecipeComment(recipe, user.id)) {
      return {
        ok: false,
        error: tErr(locale, "Receita não encontrada.", "Recipe not found."),
      };
    }

    const recentWindowStart = new Date(Date.now() - 8000);
    const duplicate = await prisma.recipeComment.findFirst({
      where: {
        recipeId,
        authorId: user.id,
        body: bodyCheck.body,
        createdAt: { gte: recentWindowStart },
      },
      select: { id: true },
    });

    if (duplicate) {
      return {
        ok: false,
        error: tErr(
          locale,
          "Este comentário acabou de ser publicado.",
          "This comment was just posted."
        ),
      };
    }

    const created = await prisma.recipeComment.create({
      data: {
        recipeId,
        authorId: user.id,
        body: bodyCheck.body,
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    });

    revalidatePath("/", "layout");
    return {
      ok: true,
      data: {
        comment: {
          id: created.id,
          authorId: created.author.id,
          authorName: created.author.name,
          authorUsername: created.author.username,
          authorAvatarUrl: created.author.avatarUrl ?? null,
          body: created.body,
          createdAt: created.createdAt.toISOString(),
        },
      },
    };
  } catch (err) {
    console.error("Erro ao adicionar comentário na receita:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Erro ao publicar comentário na fórmula.",
        "Error posting comment on the formula."
      ),
    };
  }
}

export async function deleteRecipeCommentAction(
  recipeId: string,
  commentId: string
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Faça login para remover comentários.",
        "Sign in to delete comments."
      ),
    };
  }

  try {
    const comment = await prisma.recipeComment.findFirst({
      where: { id: commentId, recipeId },
      select: {
        id: true,
        authorId: true,
        recipe: { select: { authorId: true } },
      },
    });

    if (!comment) {
      return {
        ok: false,
        error: tErr(locale, "Comentário não encontrado.", "Comment not found."),
      };
    }

    if (
      !canDeleteRecipeComment(
        {
          authorId: comment.authorId,
          recipeAuthorId: comment.recipe.authorId,
        },
        user.id
      )
    ) {
      return {
        ok: false,
        error: tErr(
          locale,
          "Você só pode remover seus próprios comentários ou comentários nas suas fórmulas.",
          "You can only delete your own comments or comments on your formulas."
        ),
      };
    }

    await prisma.recipeComment.delete({ where: { id: comment.id } });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    console.error("Erro ao remover comentário:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível remover o comentário.",
        "Could not delete comment."
      ),
    };
  }
}

export async function deleteRecipeAction(
  recipeId: string
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para excluir uma receita.",
        "You must be signed in to delete a recipe."
      ),
    };
  }

  try {
    const existing = await prisma.recipe.findUnique({
      where: { id: recipeId },
      select: { authorId: true },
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
          "Você não tem permissão para excluir a receita de outro usuário.",
          "You do not have permission to delete another user's recipe."
        ),
      };
    }

    await prisma.recipe.delete({
      where: { id: recipeId },
    });

    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    console.error("Erro ao excluir receita:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível excluir a receita.",
        "Could not delete recipe."
      ),
    };
  }
}

export interface UpdateRecipeMetadataPayload {
  title: string;
  category: string;
  contentLocale?: AppLocale;
}

export async function updateRecipeYieldAction(
  recipeId: string,
  payload: UpdateRecipeYieldPayload
): Promise<ActionResult<NormalizedRecipeYieldData>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para atualizar o rendimento.",
        "You must be signed in to update the yield."
      ),
    };
  }

  const validation = validateRecipeYieldPayload(payload, locale);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  try {
    const existing = await prisma.recipe.findUnique({
      where: { id: recipeId },
      select: {
        id: true,
        authorId: true,
        currentVersionNumber: true,
      },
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
          "Você só pode atualizar o rendimento de receitas criadas por você.",
          "You can only update the yield of recipes you created."
        ),
      };
    }

    if (
      typeof payload.versionNumber === "number" &&
      payload.versionNumber !== existing.currentVersionNumber
    ) {
      return {
        ok: false,
        error: tErr(
          locale,
          "O rendimento só pode ser atualizado na versão atual. Volte para a versão mais recente para editar.",
          "Yield can only be updated on the current version. Switch back to the latest version to edit."
        ),
      };
    }

    const updated = await prisma.recipeVersion.updateMany({
      where: {
        recipeId: existing.id,
        versionNumber: existing.currentVersionNumber,
      },
      data: {
        yieldUnits: validation.data.yieldUnits,
        yieldUnitWeightGrams: validation.data.yieldUnitWeightGrams,
        yieldPanSize: validation.data.yieldPanSize,
      },
    });

    if (updated.count === 0) {
      return {
        ok: false,
        error: tErr(
          locale,
          "Versão atual da receita não encontrada.",
          "Current recipe version not found."
        ),
      };
    }

    revalidatePath("/", "layout");
    return { ok: true, data: validation.data };
  } catch (err) {
    console.error("Erro ao atualizar rendimento da receita:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível atualizar o rendimento.",
        "Could not update the recipe yield."
      ),
    };
  }
}

export async function updateRecipeMetadataAction(
  recipeId: string,
  payload: UpdateRecipeMetadataPayload
): Promise<ActionResult<{ title: string; category: string; contentLocale: AppLocale }>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para renomear ou recategorizar.",
        "You must be signed in to rename or recategorize."
      ),
    };
  }

  const cleanTitle = payload.title?.trim() ?? "";
  const cleanCategory = toStoredCategory(payload.category);
  const explicitContentLocale = isAppLocale(payload.contentLocale)
    ? payload.contentLocale
    : undefined;

  if (cleanTitle.length < 2) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Informe um título com pelo menos 2 caracteres.",
        "Enter a title with at least 2 characters."
      ),
    };
  }

  if (cleanCategory.length === 0) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Selecione ou informe uma categoria.",
        "Select or enter a category."
      ),
    };
  }

  try {
    const existing = await prisma.recipe.findUnique({
      where: { id: recipeId },
      select: { authorId: true },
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
          "Você só pode renomear ou recategorizar receitas criadas por você.",
          "You can only rename or recategorize recipes you created."
        ),
      };
    }

    const updated = await prisma.recipe.update({
      where: { id: recipeId },
      data: {
        title: cleanTitle,
        category: cleanCategory,
        ...(explicitContentLocale
          ? { contentLocale: explicitContentLocale }
          : {}),
      },
      select: {
        title: true,
        category: true,
        contentLocale: true,
      },
    });

    revalidatePath("/", "layout");

    return {
      ok: true,
      data: {
        title: updated.title,
        category: updated.category,
        contentLocale: isAppLocale(updated.contentLocale)
          ? updated.contentLocale
          : "pt",
      },
    };
  } catch (err) {
    console.error("Erro ao atualizar nome/categoria da receita:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível atualizar o título ou a categoria da receita.",
        "Could not update recipe title or category."
      ),
    };
  }
}

export async function toggleFollowAction(
  targetUserId: string
): Promise<ActionResult<{ following: boolean; followersCount: number }>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para seguir outros padeiros.",
        "You must be signed in to follow other bakers."
      ),
    };
  }

  const cleanTargetId = targetUserId?.trim() ?? "";
  if (!cleanTargetId) {
    return {
      ok: false,
      error: tErr(locale, "Usuário inválido.", "Invalid user."),
    };
  }

  if (cleanTargetId === user.id) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você não pode seguir a si mesmo.",
        "You cannot follow yourself."
      ),
    };
  }

  try {
    const targetUser = await prisma.user.findUnique({
      where: { id: cleanTargetId },
      select: { id: true, username: true },
    });

    if (!targetUser) {
      return {
        ok: false,
        error: tErr(locale, "Usuário não encontrado.", "User not found."),
      };
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: user.id,
            followingId: cleanTargetId,
          },
        },
        select: { followerId: true },
      });

      let following: boolean;
      if (existing) {
        await tx.follow.delete({
          where: {
            followerId_followingId: {
              followerId: user.id,
              followingId: cleanTargetId,
            },
          },
        });
        following = false;
      } else {
        await tx.follow.create({
          data: {
            followerId: user.id,
            followingId: cleanTargetId,
          },
        });
        following = true;
      }

      const followersCount = await tx.follow.count({
        where: { followingId: cleanTargetId },
      });

      return { following, followersCount };
    });

    revalidatePath("/", "layout");

    return { ok: true, data: result };
  } catch (err) {
    console.error("Erro ao alternar follow de usuário:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível atualizar o status de seguidor.",
        "Could not update follow status."
      ),
    };
  }
}

export async function toggleRecipeLikeAction(
  recipeId: string
): Promise<ActionResult<{ liked: boolean; likesCount: number }>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para curtir receitas.",
        "You must be signed in to like recipes."
      ),
    };
  }

  const cleanRecipeId = recipeId?.trim() ?? "";
  if (!cleanRecipeId) {
    return {
      ok: false,
      error: tErr(locale, "Receita inválida.", "Invalid recipe."),
    };
  }

  try {
    const recipe = await prisma.recipe.findUnique({
      where: { id: cleanRecipeId },
      select: { id: true, isPublic: true, authorId: true },
    });

    if (!recipe || (!recipe.isPublic && recipe.authorId !== user.id)) {
      return {
        ok: false,
        error: tErr(locale, "Receita não encontrada.", "Recipe not found."),
      };
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.recipeLike.findUnique({
        where: {
          userId_recipeId: {
            userId: user.id,
            recipeId: cleanRecipeId,
          },
        },
        select: { userId: true },
      });

      let liked: boolean;
      if (existing) {
        await tx.recipeLike.delete({
          where: {
            userId_recipeId: {
              userId: user.id,
              recipeId: cleanRecipeId,
            },
          },
        });
        liked = false;
      } else {
        await tx.recipeLike.create({
          data: {
            userId: user.id,
            recipeId: cleanRecipeId,
          },
        });
        liked = true;
      }

      const likesCount = await tx.recipeLike.count({
        where: { recipeId: cleanRecipeId },
      });

      return { liked, likesCount };
    });

    revalidatePath("/", "layout");

    return { ok: true, data: result };
  } catch (err) {
    console.error("Erro ao alternar curtida na receita:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível atualizar a curtida da receita.",
        "Could not update recipe like."
      ),
    };
  }
}

export interface UpdateProfilePayload {
  avatarUrl: string;
  bio: string;
}

const MAX_BIO_LENGTH = 300;
const MAX_AVATAR_URL_LENGTH = 500;
const MAX_AVATAR_DATA_URL_LENGTH = 350_000;

function validateAvatarUrl(
  raw: string,
  locale: AppLocale = "pt"
): {
  valid: boolean;
  value: string | null;
  error?: string;
} {
  return validateImageInput(raw, {
    maxDataUrlLength: MAX_AVATAR_DATA_URL_LENGTH,
    maxHttpUrlLength: MAX_AVATAR_URL_LENGTH,
    label: locale === "en" ? "for the avatar" : "do avatar",
    locale,
  });
}

export async function updateProfileAction(
  payload: UpdateProfilePayload
): Promise<ActionResult<{ avatarUrl: string | null; bio: string | null }>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para atualizar seu perfil.",
        "You must be signed in to update your profile."
      ),
    };
  }

  const avatarCheck = validateAvatarUrl(payload.avatarUrl ?? "", locale);
  if (!avatarCheck.valid) {
    return { ok: false, error: avatarCheck.error };
  }

  const cleanBio = (payload.bio ?? "").trim();
  if (cleanBio.length > MAX_BIO_LENGTH) {
    return {
      ok: false,
      error: tErr(
        locale,
        `A bio deve ter no máximo ${MAX_BIO_LENGTH} caracteres.`,
        `Bio must be at most ${MAX_BIO_LENGTH} characters.`
      ),
    };
  }

  try {
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        avatarUrl: avatarCheck.value,
        bio: cleanBio.length > 0 ? cleanBio : null,
      },
      select: {
        avatarUrl: true,
        bio: true,
      },
    });

    revalidatePath("/", "layout");

    return { ok: true, data: updated };
  } catch (err) {
    console.error("Erro ao atualizar perfil do usuário:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível salvar as alterações do perfil.",
        "Could not save profile changes."
      ),
    };
  }
}

export async function updateRecipeVisibilityAction(
  recipeId: string,
  isPublic: boolean
): Promise<ActionResult<{ isPublic: boolean }>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para alterar a visibilidade.",
        "You must be signed in to change visibility."
      ),
    };
  }

  try {
    const existing = await prisma.recipe.findUnique({
      where: { id: recipeId },
      select: { authorId: true, isPublic: true },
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
          "Apenas o autor da fórmula pode alterar a visibilidade.",
          "Only the formula author can change visibility."
        ),
      };
    }

    if (!Boolean(isPublic) && existing.isPublic && !isProPlan(user.plan)) {
      const privateCount = await prisma.recipe.count({
        where: { authorId: user.id, isPublic: false },
      });
      if (privateCount >= FREE_MAX_PRIVATE_RECIPES) {
        return {
          ok: false,
          error: tErr(
            locale,
            `Você atingiu o limite de ${FREE_MAX_PRIVATE_RECIPES} receitas privadas no plano gratuito. Publique uma receita existente ou faça upgrade para o PRO.`,
            `You reached the limit of ${FREE_MAX_PRIVATE_RECIPES} private recipes on the Free plan. Publish an existing recipe or upgrade to PRO.`
          ),
        };
      }
    }

    const updated = await prisma.recipe.update({
      where: { id: recipeId },
      data: { isPublic: Boolean(isPublic) },
      select: { isPublic: true },
    });

    revalidatePath("/", "layout");

    return { ok: true, data: updated };
  } catch (err) {
    console.error("Erro ao alterar visibilidade da receita:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível alterar a visibilidade da receita.",
        "Could not update recipe visibility."
      ),
    };
  }
}

export async function searchUsersByHandleAction(
  rawQuery: string
): Promise<ActionResult<UserSearchSummary[]>> {
  try {
    const users = await searchUsersByHandle(rawQuery, 6);
    return { ok: true, data: users };
  } catch (err) {
    const locale = await getActionLocale();
    console.error("Erro ao buscar usuários por @handle:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível buscar padeiros agora.",
        "Could not search bakers right now."
      ),
    };
  }
}

export async function updateUserCurrencyAction(
  rawCurrency: string
): Promise<ActionResult<{ currency: CurrencyCode }>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para alterar sua moeda.",
        "You must be signed in to change your currency."
      ),
    };
  }

  const upper = (rawCurrency ?? "").trim().toUpperCase();
  const match = SUPPORTED_CURRENCIES.find((c) => c.code === upper);
  if (!match) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Moeda inválida. Escolha uma das moedas suportadas.",
        "Invalid currency. Choose one of the supported currencies."
      ),
    };
  }

  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { currency: match.code },
      select: { currency: true },
    });

    revalidatePath("/", "layout");

    return { ok: true, data: { currency: match.code } };
  } catch (err) {
    console.error("Erro ao atualizar moeda do usuário:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível salvar a moeda escolhida.",
        "Could not save selected currency."
      ),
    };
  }
}

export async function updateUserLocaleAction(
  rawLocale: string
): Promise<ActionResult<{ locale: AppLocale }>> {
  if (!isAppLocale(rawLocale)) {
    return { ok: false, error: "Unsupported language." };
  }

  try {
    await setLocalePreferenceCookie(rawLocale);
    const user = await getCurrentUser();
    if (user) {
      await prisma.user.update({
        where: { id: user.id },
        data: { locale: rawLocale },
        select: { id: true },
      });
    }
    revalidatePath("/", "layout");
    return { ok: true, data: { locale: rawLocale } };
  } catch (err) {
    console.error("Error updating user locale:", err);
    return { ok: false, error: "Could not save language preference." };
  }
}

export async function updateUserOnlyMyLanguageAction(
  enabled: boolean
): Promise<ActionResult<{ onlyMyLanguage: boolean }>> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "Authentication required." };
  }

  try {
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { onlyMyLanguage: Boolean(enabled) },
      select: { onlyMyLanguage: true },
    });
    revalidatePath("/", "layout");
    return { ok: true, data: { onlyMyLanguage: updated.onlyMyLanguage } };
  } catch (err) {
    console.error("Error updating onlyMyLanguage preference:", err);
    return { ok: false, error: "Could not save discovery preference." };
  }
}

export interface UpdateRecipePriceItemInput {
  ingredientId: string;
  pricePerKg: number | null;
  isPriceOverride?: boolean;
  saveToCatalog?: boolean;
}

export async function updateRecipePricesAction(
  recipeId: string,
  items: UpdateRecipePriceItemInput[]
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para atualizar os preços.",
        "You must be signed in to update prices."
      ),
    };
  }

  if (!canUseCostFeatures(user.plan)) {
    return {
      ok: false,
      error: tErr(
        locale,
        "A precificação e atualização de custos estão disponíveis apenas no plano PRO.",
        "Pricing and cost updates are available only on the PRO plan."
      ),
    };
  }

  if (!Array.isArray(items) || items.length === 0) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Nenhum ingrediente informado.",
        "No ingredients provided."
      ),
    };
  }

  for (const item of items) {
    if (
      item.pricePerKg !== null &&
      item.pricePerKg !== undefined &&
      (!Number.isFinite(item.pricePerKg) || item.pricePerKg < 0)
    ) {
      return {
        ok: false,
        error: tErr(
          locale,
          "O preço por kg dos ingredientes não pode ser negativo.",
          "Ingredient price per kg cannot be negative."
        ),
      };
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      const recipe = await tx.recipe.findUnique({
        where: { id: recipeId },
        select: {
          id: true,
          authorId: true,
          versions: {
            orderBy: { versionNumber: "desc" },
            take: 1,
            select: {
              id: true,
              ingredients: {
                select: { id: true, name: true },
              },
            },
          },
        },
      });

      if (!recipe) {
        throw new Error("RECIPE_NOT_FOUND");
      }

      if (recipe.authorId !== user.id) {
        throw new Error("FORBIDDEN");
      }

      const currentVersion = recipe.versions[0];
      if (!currentVersion) {
        throw new Error("RECIPE_NOT_FOUND");
      }

      const ingredientById = new Map(
        currentVersion.ingredients.map((ing) => [ing.id, ing])
      );

      for (const item of items) {
        const existingIng = ingredientById.get(item.ingredientId);
        if (!existingIng) continue;

        const cleanPrice =
          item.pricePerKg !== null &&
          item.pricePerKg !== undefined &&
          Number.isFinite(item.pricePerKg) &&
          item.pricePerKg >= 0
            ? Number(item.pricePerKg)
            : null;

        const shouldSaveCatalog =
          user.plan === "PRO" &&
          Boolean(item.saveToCatalog) &&
          cleanPrice !== null;

        if (shouldSaveCatalog && cleanPrice !== null) {
          const normalized = normalizeIngredientName(existingIng.name);
          if (normalized) {
            await tx.userIngredientPrice.upsert({
              where: {
                userId_normalizedName: {
                  userId: user.id,
                  normalizedName: normalized,
                },
              },
              update: {
                name: existingIng.name.trim(),
                pricePerKg: cleanPrice,
              },
              create: {
                userId: user.id,
                name: existingIng.name.trim(),
                normalizedName: normalized,
                pricePerKg: cleanPrice,
              },
            });
          }
        }

        const isOverride =
          user.plan === "PRO" && !shouldSaveCatalog
            ? Boolean(item.isPriceOverride)
            : false;

        await tx.ingredient.update({
          where: { id: existingIng.id },
          data: {
            pricePerKg: cleanPrice,
            isPriceOverride: isOverride,
          },
        });
      }
    });

    revalidatePath("/", "layout");
    if (user.plan === "PRO") {
      revalidatePath("/", "layout");
    }

    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.message === "PRIVATE_RECIPE_LIMIT_REACHED") {
      return {
        ok: false,
        error: tErr(
          locale,
          `O plano gratuito permite no máximo ${FREE_MAX_PRIVATE_RECIPES} receitas privadas. Mantenha como pública ou faça upgrade para o PRO.`,
          `The Free plan allows up to ${FREE_MAX_PRIVATE_RECIPES} private recipes. Keep it public or upgrade to PRO.`
        ),
      };
    }
    if (err instanceof Error && err.message === "RECIPE_NOT_FOUND") {
      return {
        ok: false,
        error: tErr(locale, "Receita não encontrada.", "Recipe not found."),
      };
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return {
        ok: false,
        error: tErr(
          locale,
          "Apenas o autor da fórmula pode atualizar os preços.",
          "Only the formula author can update prices."
        ),
      };
    }
    console.error("Erro ao atualizar preços da receita:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível salvar os preços da receita.",
        "Could not save recipe prices."
      ),
    };
  }
}

export interface UpsertCatalogIngredientPayload {
  id?: string;
  name: string;
  pricePerKg?: number | null;
  ingredientType?: string | null;
  hydrationContributionPct?: number | null;
}

export async function upsertCatalogIngredientAction(
  payload: UpsertCatalogIngredientPayload
): Promise<
  ActionResult<{
    id: string;
    name: string;
    normalizedName: string;
    pricePerKg: number | null;
    ingredientType: string | null;
    hydrationContributionPct: number | null;
    updatedAt: string;
  }>
> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para gerenciar seus insumos.",
        "You must be signed in to manage your ingredients."
      ),
    };
  }

  if (user.plan !== "PRO") {
    return {
      ok: false,
      error: tErr(
        locale,
        "O catálogo global de insumos está disponível apenas no plano PRO.",
        "The global ingredient catalog is available only on the PRO plan."
      ),
    };
  }

  const cleanName = payload.name?.trim() ?? "";
  if (cleanName.length < 1 || cleanName.length > 100) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Informe o nome do ingrediente (entre 1 e 100 caracteres).",
        "Enter the ingredient name (between 1 and 100 characters)."
      ),
    };
  }

  const cleanPrice =
    payload.pricePerKg !== undefined && payload.pricePerKg !== null
      ? Number(payload.pricePerKg)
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

  const cleanType = normalizeIngredientType(payload.ingredientType);
  const cleanHydration = sanitizeHydrationContributionPct(
    payload.hydrationContributionPct
  );
  if (
    payload.hydrationContributionPct !== undefined &&
    payload.hydrationContributionPct !== null &&
    cleanHydration === null
  ) {
    return {
      ok: false,
      error: tErr(
        locale,
        "A fração de água deve estar entre 0% e 100%.",
        "Water fraction must be between 0% and 100%."
      ),
    };
  }

  const normalizedName = normalizeIngredientName(cleanName);

  try {
    let saved;
    let previousPricePerKg: number | null = null;

    if (payload.id) {
      const existingById = await prisma.userIngredientPrice.findUnique({
        where: { id: payload.id },
        select: { id: true, userId: true, pricePerKg: true },
      });

      if (!existingById || existingById.userId !== user.id) {
        return {
          ok: false,
          error: tErr(locale, "Insumo não encontrado.", "Ingredient not found."),
        };
      }

      previousPricePerKg = existingById.pricePerKg ?? null;

      const conflict = await prisma.userIngredientPrice.findUnique({
        where: {
          userId_normalizedName: {
            userId: user.id,
            normalizedName,
          },
        },
        select: { id: true },
      });

      if (conflict && conflict.id !== payload.id) {
        return {
          ok: false,
          error: tErr(
            locale,
            "Já existe outro insumo cadastrado com esse mesmo nome.",
            "Another ingredient with that same name already exists."
          ),
        };
      }

      saved = await prisma.userIngredientPrice.update({
        where: { id: payload.id },
        data: {
          name: cleanName,
          normalizedName,
          pricePerKg: cleanPrice,
          ...(payload.ingredientType !== undefined
            ? { ingredientType: cleanType }
            : {}),
          ...(payload.hydrationContributionPct !== undefined
            ? { hydrationContributionPct: cleanHydration }
            : {}),
        },
      });
    } else {
      const existingByName = await prisma.userIngredientPrice.findUnique({
        where: {
          userId_normalizedName: {
            userId: user.id,
            normalizedName,
          },
        },
        select: {
          pricePerKg: true,
        },
      });

      previousPricePerKg = existingByName?.pricePerKg ?? null;

      saved = await prisma.userIngredientPrice.upsert({
        where: {
          userId_normalizedName: {
            userId: user.id,
            normalizedName,
          },
        },
        update: {
          name: cleanName,
          ...(payload.pricePerKg !== undefined
            ? { pricePerKg: cleanPrice }
            : {}),
          ...(payload.ingredientType !== undefined
            ? { ingredientType: cleanType }
            : {}),
          ...(payload.hydrationContributionPct !== undefined
            ? { hydrationContributionPct: cleanHydration }
            : {}),
        },
        create: {
          userId: user.id,
          name: cleanName,
          normalizedName,
          pricePerKg: cleanPrice ?? existingByName?.pricePerKg ?? null,
          ingredientType: cleanType,
          hydrationContributionPct: cleanHydration,
        },
      });
    }

    if ((previousPricePerKg ?? null) !== (saved.pricePerKg ?? null)) {
      await prisma.userIngredientPriceHistory.create({
        data: {
          userId: user.id,
          catalogItemId: saved.id,
          normalizedName: saved.normalizedName,
          ingredientName: saved.name,
          previousPricePerKg: previousPricePerKg ?? null,
          newPricePerKg: saved.pricePerKg ?? null,
        },
      });
    }

    revalidatePath("/", "layout");

    return {
      ok: true,
      data: {
        id: saved.id,
        name: saved.name,
        normalizedName: saved.normalizedName,
        pricePerKg: saved.pricePerKg ?? null,
        ingredientType: saved.ingredientType ?? null,
        hydrationContributionPct: saved.hydrationContributionPct ?? null,
        updatedAt: saved.updatedAt.toISOString(),
      },
    };
  } catch (err) {
    console.error("Erro ao salvar insumo no catálogo:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível salvar o insumo no catálogo.",
        "Could not save ingredient to catalog."
      ),
    };
  }
}

export async function deleteCatalogIngredientAction(
  id: string
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);
  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para remover insumos.",
        "You must be signed in to remove ingredients."
      ),
    };
  }

  if (user.plan !== "PRO") {
    return {
      ok: false,
      error: tErr(
        locale,
        "O catálogo global de insumos está disponível apenas no plano PRO.",
        "The global ingredient catalog is available only on the PRO plan."
      ),
    };
  }

  try {
    const existing = await prisma.userIngredientPrice.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });

    if (!existing || existing.userId !== user.id) {
      return {
        ok: false,
        error: tErr(locale, "Insumo não encontrado.", "Ingredient not found."),
      };
    }

    await prisma.userIngredientPrice.delete({ where: { id } });

    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    console.error("Erro ao excluir insumo do catálogo:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível remover o insumo do catálogo.",
        "Could not remove ingredient from catalog."
      ),
    };
  }
}
