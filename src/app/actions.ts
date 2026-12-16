"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canUseCostFeatures,
  isDemoPlanSwitcherEnabled,
  normalizeIngredientType,
  normalizePercentageBaseMode,
  normalizePrefermentType,
  SUPPORTED_CURRENCIES,
  USER_PLANS,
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

export interface CommitRecipePayload {
  title: string;
  category: string;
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

function validateRecipePayload(payload: CommitRecipePayload): string | null {
  if (!payload.title || payload.title.trim().length < 2) {
    return "Informe um título com pelo menos 2 caracteres.";
  }
  if (!payload.category || payload.category.trim().length === 0) {
    return "Selecione ou informe uma categoria.";
  }
  if (!payload.commitMessage || payload.commitMessage.trim().length < 3) {
    return "Descreva a nota da revisão (o que mudou na receita) com pelo menos 3 caracteres.";
  }

  const validIngredients = payload.ingredients.filter(
    (ing) => ing.name.trim().length > 0
  );
  if (validIngredients.length === 0) {
    return "Adicione pelo menos um ingrediente à fórmula.";
  }

  const hasInvalidWeight = validIngredients.some(
    (ing) => !Number.isFinite(ing.weightGrams) || ing.weightGrams <= 0
  );
  if (hasInvalidWeight) {
    return "Todos os ingredientes devem ter peso maior que 0 g.";
  }

  const hasInvalidPrice = validIngredients.some(
    (ing) =>
      ing.pricePerKg !== undefined &&
      ing.pricePerKg !== null &&
      (!Number.isFinite(ing.pricePerKg) || ing.pricePerKg < 0)
  );
  if (hasInvalidPrice) {
    return "O preço por kg dos ingredientes não pode ser negativo.";
  }

  const hasInvalidGroup = validIngredients.some(
    (ing) =>
      typeof ing.groupName === "string" && ing.groupName.trim().length > 60
  );
  if (hasInvalidGroup) {
    return "O nome da seção/grupo de um ingrediente deve ter no máximo 60 caracteres.";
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
    return "A contribuição de água de um ingrediente deve estar entre 0% e 100%.";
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
        return `Informe valores válidos de farinha e água para o pré-fermento "${ing.name.trim()}".`;
      }
      if (flour + water > ing.weightGrams + 0.01) {
        return `A soma de farinha e água do pré-fermento "${ing.name.trim()}" não pode exceder seu peso total (${ing.weightGrams} g).`;
      }
    } else if (
      ing.prefermentHydrationPct !== undefined &&
      ing.prefermentHydrationPct !== null &&
      (!Number.isFinite(ing.prefermentHydrationPct) ||
        ing.prefermentHydrationPct < 0 ||
        ing.prefermentHydrationPct > 1000)
    ) {
      return `A hidratação do pré-fermento "${ing.name.trim()}" deve ser maior ou igual a 0%.`;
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
        ? "Marque pelo menos um ingrediente na Base Selecionada (100%) ou mude o modo para Massa Total."
        : "Marque pelo menos um ingrediente como Farinha Base (100%) para calcular a Porcentagem do Padeiro.";
    }
  }

  if (payload.yieldUnits !== undefined && payload.yieldUnits !== null) {
    if (
      !Number.isFinite(payload.yieldUnits) ||
      !Number.isInteger(payload.yieldUnits) ||
      payload.yieldUnits <= 0
    ) {
      return "O número de unidades/porções deve ser um número inteiro maior que zero.";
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
      return "O peso por unidade deve ser maior que 0 g.";
    }
  }

  if (payload.yieldPanSize !== undefined && payload.yieldPanSize !== null) {
    if (payload.yieldPanSize.trim().length > 120) {
      return "O tamanho da forma deve ter no máximo 120 caracteres.";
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
  if (!user) {
    return {
      ok: false,
      error: "Você precisa estar autenticado para criar uma fórmula.",
    };
  }

  const validationError = validateRecipePayload(payload);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  const cleanTitle = payload.title.trim();
  const cleanCategory = payload.category.trim();
  const cleanCommit = payload.commitMessage.trim();
  const cleanInstructions = payload.instructions.trim();
  const cleanIngredients = normalizeIngredients(payload.ingredients);
  const cleanYield = normalizeYield(payload);
  const cleanSettings = normalizeFormulaVersionSettings(
    payload,
    cleanIngredients
  );
  const cleanForkedFromId = payload.forkedFromId?.trim() || null;

  try {
    const created = await prisma.$transaction(async (tx) => {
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

    revalidatePath("/");
    revalidatePath("/explorar");
    revalidatePath(`/perfil/${user.username}`);
    if (cleanForkedFromId) {
      revalidatePath(`/recipes/${cleanForkedFromId}`);
    }
    return {
      ok: true,
      data: { recipeId: created.id, versionNumber: 1 },
    };
  } catch (err) {
    if (err instanceof Error && err.message === "FORK_SOURCE_INVALID") {
      return {
        ok: false,
        error: "A fórmula original selecionada para fork não existe ou é privada.",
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
  if (!user) {
    return {
      ok: false,
      error: "Você precisa estar autenticado para editar uma fórmula.",
    };
  }

  const validationError = validateRecipePayload(payload);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  const cleanTitle = payload.title.trim();
  const cleanCategory = payload.category.trim();
  const cleanCommit = payload.commitMessage.trim();
  const cleanInstructions = payload.instructions.trim();
  const cleanIngredients = normalizeIngredients(payload.ingredients);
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
          ...(typeof payload.isPublic === "boolean"
            ? { isPublic: payload.isPublic }
            : {}),
          currentVersionNumber: nextVersionNumber,
        },
      });

      return { recipeId: existing.id, versionNumber: nextVersionNumber };
    });

    revalidatePath("/");
    revalidatePath("/explorar");
    revalidatePath(`/recipes/${recipeId}`);
    revalidatePath(`/perfil/${user.username}`);
    return { ok: true, data: result };
  } catch (err) {
    if (err instanceof Error && err.message === "RECIPE_NOT_FOUND") {
      return { ok: false, error: "Receita não encontrada." };
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return {
        ok: false,
        error: "Você não tem permissão para alterar a fórmula de outro usuário.",
      };
    }
    console.error("Erro ao criar nova versão:", err);
    return {
      ok: false,
      error: "Erro ao registrar nova versão no banco de dados.",
    };
  }
}

export interface AddBakeLogPayload {
  versionId?: string | null;
  versionNumber: number;
  outcome: string;
  notes: string;
}

export async function addBakeLogAction(
  recipeId: string,
  payload: AddBakeLogPayload
): Promise<ActionResult<{ id: string }>> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error: "Entre ou crie uma conta para registrar notas no Diário de Fornada.",
    };
  }

  const cleanNotes = payload.notes.trim();
  if (cleanNotes.length < 2) {
    return {
      ok: false,
      error: "Escreva uma nota sobre o resultado da fornada.",
    };
  }

  try {
    const recipe = await prisma.recipe.findUnique({
      where: { id: recipeId },
      select: { id: true, isPublic: true, authorId: true },
    });

    if (!recipe || (!recipe.isPublic && recipe.authorId !== user.id)) {
      return { ok: false, error: "Receita não encontrada." };
    }

    const log = await prisma.bakeLog.create({
      data: {
        recipeId,
        authorId: user.id,
        versionId: payload.versionId ?? null,
        versionNumber: payload.versionNumber,
        outcome: payload.outcome || "sucesso",
        notes: cleanNotes,
      },
    });

    revalidatePath(`/recipes/${recipeId}`);
    revalidatePath("/");
    revalidatePath("/explorar");
    revalidatePath(`/perfil/${user.username}`);
    return { ok: true, data: { id: log.id } };
  } catch (err) {
    console.error("Erro ao adicionar diário de fornada:", err);
    return {
      ok: false,
      error: "Erro ao salvar nota no Diário de Fornada.",
    };
  }
}

export async function deleteBakeLogAction(
  recipeId: string,
  logId: string
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error: "Faça login para remover anotações.",
    };
  }

  try {
    const log = await prisma.bakeLog.findFirst({
      where: { id: logId, recipeId },
      select: {
        id: true,
        authorId: true,
        recipe: { select: { authorId: true } },
      },
    });

    if (!log) {
      return { ok: false, error: "Anotação não encontrada." };
    }

    const isAllowed =
      log.authorId === user.id || log.recipe.authorId === user.id;
    if (!isAllowed) {
      return {
        ok: false,
        error: "Você só pode remover suas próprias anotações ou anotações nas suas receitas.",
      };
    }

    await prisma.bakeLog.delete({ where: { id: log.id } });

    revalidatePath(`/recipes/${recipeId}`);
    revalidatePath("/");
    revalidatePath("/explorar");
    revalidatePath(`/perfil/${user.username}`);
    return { ok: true };
  } catch (err) {
    console.error("Erro ao remover nota de fornada:", err);
    return {
      ok: false,
      error: "Não foi possível remover a anotação.",
    };
  }
}

export async function deleteRecipeAction(
  recipeId: string
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error: "Você precisa estar autenticado para excluir uma receita.",
    };
  }

  try {
    const existing = await prisma.recipe.findUnique({
      where: { id: recipeId },
      select: { authorId: true },
    });

    if (!existing) {
      return { ok: false, error: "Receita não encontrada." };
    }

    if (existing.authorId !== user.id) {
      return {
        ok: false,
        error: "Você não tem permissão para excluir a receita de outro usuário.",
      };
    }

    await prisma.recipe.delete({
      where: { id: recipeId },
    });

    revalidatePath("/");
    revalidatePath("/explorar");
    revalidatePath(`/perfil/${user.username}`);
    return { ok: true };
  } catch (err) {
    console.error("Erro ao excluir receita:", err);
    return {
      ok: false,
      error: "Não foi possível excluir a receita.",
    };
  }
}

export interface UpdateRecipeMetadataPayload {
  title: string;
  category: string;
}

export async function updateRecipeMetadataAction(
  recipeId: string,
  payload: UpdateRecipeMetadataPayload
): Promise<ActionResult<{ title: string; category: string }>> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error: "Você precisa estar autenticado para renomear ou recategorizar.",
    };
  }

  const cleanTitle = payload.title?.trim() ?? "";
  const cleanCategory = payload.category?.trim() ?? "";

  if (cleanTitle.length < 2) {
    return {
      ok: false,
      error: "Informe um título com pelo menos 2 caracteres.",
    };
  }

  if (cleanCategory.length === 0) {
    return {
      ok: false,
      error: "Selecione ou informe uma categoria.",
    };
  }

  try {
    const existing = await prisma.recipe.findUnique({
      where: { id: recipeId },
      select: { authorId: true },
    });

    if (!existing) {
      return { ok: false, error: "Receita não encontrada." };
    }

    if (existing.authorId !== user.id) {
      return {
        ok: false,
        error: "Você só pode renomear ou recategorizar receitas criadas por você.",
      };
    }

    const updated = await prisma.recipe.update({
      where: { id: recipeId },
      data: {
        title: cleanTitle,
        category: cleanCategory,
      },
      select: {
        title: true,
        category: true,
      },
    });

    revalidatePath("/");
    revalidatePath("/explorar");
    revalidatePath(`/recipes/${recipeId}`);
    revalidatePath(`/recipes/${recipeId}/edit`);
    revalidatePath(`/perfil/${user.username}`);

    return { ok: true, data: updated };
  } catch (err) {
    console.error("Erro ao atualizar nome/categoria da receita:", err);
    return {
      ok: false,
      error: "Não foi possível atualizar o título ou a categoria da receita.",
    };
  }
}

export async function toggleFollowAction(
  targetUserId: string
): Promise<ActionResult<{ following: boolean; followersCount: number }>> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error: "Você precisa estar autenticado para seguir outros padeiros.",
    };
  }

  const cleanTargetId = targetUserId?.trim() ?? "";
  if (!cleanTargetId) {
    return { ok: false, error: "Usuário inválido." };
  }

  if (cleanTargetId === user.id) {
    return { ok: false, error: "Você não pode seguir a si mesmo." };
  }

  try {
    const targetUser = await prisma.user.findUnique({
      where: { id: cleanTargetId },
      select: { id: true, username: true },
    });

    if (!targetUser) {
      return { ok: false, error: "Usuário não encontrado." };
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

    revalidatePath("/");
    revalidatePath("/explorar");
    revalidatePath(`/perfil/${targetUser.username}`);
    revalidatePath(`/perfil/${user.username}`);

    return { ok: true, data: result };
  } catch (err) {
    console.error("Erro ao alternar follow de usuário:", err);
    return {
      ok: false,
      error: "Não foi possível atualizar o status de seguidor.",
    };
  }
}

export async function toggleRecipeLikeAction(
  recipeId: string
): Promise<ActionResult<{ liked: boolean; likesCount: number }>> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error: "Você precisa estar autenticado para curtir receitas.",
    };
  }

  const cleanRecipeId = recipeId?.trim() ?? "";
  if (!cleanRecipeId) {
    return { ok: false, error: "Receita inválida." };
  }

  try {
    const recipe = await prisma.recipe.findUnique({
      where: { id: cleanRecipeId },
      select: { id: true, isPublic: true, authorId: true },
    });

    if (!recipe || (!recipe.isPublic && recipe.authorId !== user.id)) {
      return { ok: false, error: "Receita não encontrada." };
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

    revalidatePath("/");
    revalidatePath("/explorar");
    revalidatePath(`/recipes/${cleanRecipeId}`);

    return { ok: true, data: result };
  } catch (err) {
    console.error("Erro ao alternar curtida na receita:", err);
    return {
      ok: false,
      error: "Não foi possível atualizar a curtida da receita.",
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
const SAFE_IMAGE_DATA_URL_REGEX =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

function validateAvatarUrl(raw: string): {
  valid: boolean;
  value: string | null;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, value: null };
  }

  if (trimmed.startsWith("data:image/")) {
    if (trimmed.length > MAX_AVATAR_DATA_URL_LENGTH) {
      return {
        valid: false,
        value: null,
        error:
          "A imagem selecionada é muito grande. Escolha uma foto menor ou informe uma URL.",
      };
    }
    if (!SAFE_IMAGE_DATA_URL_REGEX.test(trimmed)) {
      return {
        valid: false,
        value: null,
        error: "Formato de imagem inválido. Use PNG, JPG, WEBP ou GIF.",
      };
    }
    return { valid: true, value: trimmed };
  }

  if (trimmed.length > MAX_AVATAR_URL_LENGTH) {
    return {
      valid: false,
      value: null,
      error: "A URL do avatar deve ter no máximo 500 caracteres.",
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return {
        valid: false,
        value: null,
        error:
          "Informe uma URL de imagem válida iniciando com http:// ou https://.",
      };
    }
    return { valid: true, value: trimmed };
  } catch {
    return {
      valid: false,
      value: null,
      error:
        "Informe uma URL de imagem válida iniciando com http:// ou https://.",
    };
  }
}

export async function updateProfileAction(
  payload: UpdateProfilePayload
): Promise<ActionResult<{ avatarUrl: string | null; bio: string | null }>> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error: "Você precisa estar autenticado para atualizar seu perfil.",
    };
  }

  const avatarCheck = validateAvatarUrl(payload.avatarUrl ?? "");
  if (!avatarCheck.valid) {
    return { ok: false, error: avatarCheck.error };
  }

  const cleanBio = (payload.bio ?? "").trim();
  if (cleanBio.length > MAX_BIO_LENGTH) {
    return {
      ok: false,
      error: `A bio deve ter no máximo ${MAX_BIO_LENGTH} caracteres.`,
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

    revalidatePath(`/perfil/${user.username}`);
    revalidatePath("/", "layout");

    return { ok: true, data: updated };
  } catch (err) {
    console.error("Erro ao atualizar perfil do usuário:", err);
    return {
      ok: false,
      error: "Não foi possível salvar as alterações do perfil.",
    };
  }
}

export async function updateRecipeVisibilityAction(
  recipeId: string,
  isPublic: boolean
): Promise<ActionResult<{ isPublic: boolean }>> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error: "Você precisa estar autenticado para alterar a visibilidade.",
    };
  }

  try {
    const existing = await prisma.recipe.findUnique({
      where: { id: recipeId },
      select: { authorId: true },
    });

    if (!existing) {
      return { ok: false, error: "Receita não encontrada." };
    }

    if (existing.authorId !== user.id) {
      return {
        ok: false,
        error: "Apenas o autor da fórmula pode alterar a visibilidade.",
      };
    }

    const updated = await prisma.recipe.update({
      where: { id: recipeId },
      data: { isPublic: Boolean(isPublic) },
      select: { isPublic: true },
    });

    revalidatePath("/");
    revalidatePath("/explorar");
    revalidatePath(`/recipes/${recipeId}`);
    revalidatePath(`/recipes/${recipeId}/edit`);
    revalidatePath(`/perfil/${user.username}`);

    return { ok: true, data: updated };
  } catch (err) {
    console.error("Erro ao alterar visibilidade da receita:", err);
    return {
      ok: false,
      error: "Não foi possível alterar a visibilidade da receita.",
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
    console.error("Erro ao buscar usuários por @handle:", err);
    return { ok: false, error: "Não foi possível buscar padeiros agora." };
  }
}

export async function updateUserCurrencyAction(
  rawCurrency: string
): Promise<ActionResult<{ currency: CurrencyCode }>> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error: "Você precisa estar autenticado para alterar sua moeda.",
    };
  }

  const upper = (rawCurrency ?? "").trim().toUpperCase();
  const match = SUPPORTED_CURRENCIES.find((c) => c.code === upper);
  if (!match) {
    return {
      ok: false,
      error: "Moeda inválida. Escolha uma das moedas suportadas.",
    };
  }

  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { currency: match.code },
      select: { currency: true },
    });

    revalidatePath("/conta");
    revalidatePath("/", "layout");

    return { ok: true, data: { currency: match.code } };
  } catch (err) {
    console.error("Erro ao atualizar moeda do usuário:", err);
    return {
      ok: false,
      error: "Não foi possível salvar a moeda escolhida.",
    };
  }
}

export async function updateUserPlanAction(
  rawPlan: string
): Promise<ActionResult<{ plan: UserPlan }>> {
  if (!isDemoPlanSwitcherEnabled()) {
    return {
      ok: false,
      error: "A troca manual de plano está desabilitada neste ambiente.",
    };
  }

  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error: "Você precisa estar autenticado para alterar o plano.",
    };
  }

  const upper = (rawPlan ?? "").trim().toUpperCase();
  const match = USER_PLANS.find((p) => p === upper);
  if (!match) {
    return { ok: false, error: "Plano inválido." };
  }

  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { plan: match },
      select: { plan: true },
    });

    revalidatePath("/conta");
    revalidatePath("/insumos");
    revalidatePath("/", "layout");

    return { ok: true, data: { plan: match } };
  } catch (err) {
    console.error("Erro ao atualizar plano do usuário:", err);
    return {
      ok: false,
      error: "Não foi possível atualizar o plano da conta.",
    };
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
  if (!user) {
    return {
      ok: false,
      error: "Você precisa estar autenticado para atualizar os preços.",
    };
  }

  if (!canUseCostFeatures(user.plan)) {
    return {
      ok: false,
      error:
        "A precificação e atualização de custos estão disponíveis apenas no plano PRO.",
    };
  }

  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, error: "Nenhum ingrediente informado." };
  }

  for (const item of items) {
    if (
      item.pricePerKg !== null &&
      item.pricePerKg !== undefined &&
      (!Number.isFinite(item.pricePerKg) || item.pricePerKg < 0)
    ) {
      return {
        ok: false,
        error: "O preço por kg dos ingredientes não pode ser negativo.",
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

    revalidatePath(`/recipes/${recipeId}`);
    revalidatePath(`/recipes/${recipeId}/edit`);
    if (user.plan === "PRO") {
      revalidatePath("/insumos");
    }

    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.message === "RECIPE_NOT_FOUND") {
      return { ok: false, error: "Receita não encontrada." };
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return {
        ok: false,
        error: "Apenas o autor da fórmula pode atualizar os preços.",
      };
    }
    console.error("Erro ao atualizar preços da receita:", err);
    return {
      ok: false,
      error: "Não foi possível salvar os preços da receita.",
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
  if (!user) {
    return {
      ok: false,
      error: "Você precisa estar autenticado para gerenciar seus insumos.",
    };
  }

  if (user.plan !== "PRO") {
    return {
      ok: false,
      error:
        "O catálogo global de insumos está disponível apenas no plano PRO.",
    };
  }

  const cleanName = payload.name?.trim() ?? "";
  if (cleanName.length < 1 || cleanName.length > 100) {
    return {
      ok: false,
      error: "Informe o nome do ingrediente (entre 1 e 100 caracteres).",
    };
  }

  const cleanPrice =
    payload.pricePerKg !== undefined && payload.pricePerKg !== null
      ? Number(payload.pricePerKg)
      : null;
  if (cleanPrice !== null && (!Number.isFinite(cleanPrice) || cleanPrice < 0)) {
    return {
      ok: false,
      error: "Informe um preço por kg válido (maior ou igual a 0).",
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
      error: "A fração de água deve estar entre 0% e 100%.",
    };
  }

  const normalizedName = normalizeIngredientName(cleanName);

  try {
    let saved;

    if (payload.id) {
      const existingById = await prisma.userIngredientPrice.findUnique({
        where: { id: payload.id },
        select: { id: true, userId: true },
      });

      if (!existingById || existingById.userId !== user.id) {
        return { ok: false, error: "Insumo não encontrado." };
      }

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
          error: "Já existe outro insumo cadastrado com esse mesmo nome.",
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

    revalidatePath("/insumos");
    revalidatePath("/recipes", "layout");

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
      error: "Não foi possível salvar o insumo no catálogo.",
    };
  }
}

export async function deleteCatalogIngredientAction(
  id: string
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error: "Você precisa estar autenticado para remover insumos.",
    };
  }

  if (user.plan !== "PRO") {
    return {
      ok: false,
      error:
        "O catálogo global de insumos está disponível apenas no plano PRO.",
    };
  }

  try {
    const existing = await prisma.userIngredientPrice.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });

    if (!existing || existing.userId !== user.id) {
      return { ok: false, error: "Insumo não encontrado." };
    }

    await prisma.userIngredientPrice.delete({ where: { id } });

    revalidatePath("/insumos");
    revalidatePath("/recipes", "layout");
    return { ok: true };
  } catch (err) {
    console.error("Erro ao excluir insumo do catálogo:", err);
    return {
      ok: false,
      error: "Não foi possível remover o insumo do catálogo.",
    };
  }
}
