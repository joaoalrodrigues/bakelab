"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import type { FormulaIngredientInput } from "@/lib/formula";

export interface CommitRecipePayload {
  title: string;
  category: string;
  commitMessage: string;
  instructions: string;
  ingredients: FormulaIngredientInput[];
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

  const hasBaseFlour = validIngredients.some((ing) => ing.isBaseFlour);
  if (!hasBaseFlour) {
    return "Marque pelo menos um ingrediente como Farinha Base (100%) para calcular a Porcentagem do Padeiro.";
  }

  return null;
}

function normalizeIngredients(ingredients: FormulaIngredientInput[]) {
  return ingredients
    .filter((ing) => ing.name.trim().length > 0)
    .map((ing, index) => ({
      name: ing.name.trim(),
      weightGrams: Number(ing.weightGrams),
      isBaseFlour: Boolean(ing.isBaseFlour),
      sortOrder: index,
    }));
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

  try {
    const created = await prisma.$transaction(async (tx) => {
      const recipe = await tx.recipe.create({
        data: {
          authorId: user.id,
          title: cleanTitle,
          category: cleanCategory,
          currentVersionNumber: 1,
        },
      });

      await tx.recipeVersion.create({
        data: {
          recipeId: recipe.id,
          versionNumber: 1,
          title: cleanTitle,
          category: cleanCategory,
          commitMessage: cleanCommit,
          instructions: cleanInstructions,
          ingredients: {
            create: cleanIngredients,
          },
        },
      });

      return recipe;
    });

    revalidatePath("/");
    revalidatePath("/explorar");
    return {
      ok: true,
      data: { recipeId: created.id, versionNumber: 1 },
    };
  } catch (err) {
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

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.recipe.findUnique({
        where: { id: recipeId },
        include: {
          versions: {
            orderBy: { versionNumber: "desc" },
            take: 1,
            select: { versionNumber: true },
          },
        },
      });

      if (!existing) {
        throw new Error("RECIPE_NOT_FOUND");
      }

      if (existing.authorId !== user.id) {
        throw new Error("FORBIDDEN");
      }

      const latestNum =
        existing.versions[0]?.versionNumber ?? existing.currentVersionNumber;
      const nextVersionNumber = latestNum + 1;

      await tx.recipeVersion.create({
        data: {
          recipeId: existing.id,
          versionNumber: nextVersionNumber,
          title: cleanTitle,
          category: cleanCategory,
          commitMessage: cleanCommit,
          instructions: cleanInstructions,
          ingredients: {
            create: cleanIngredients,
          },
        },
      });

      await tx.recipe.update({
        where: { id: existing.id },
        data: {
          title: cleanTitle,
          category: cleanCategory,
          currentVersionNumber: nextVersionNumber,
        },
      });

      return { recipeId: existing.id, versionNumber: nextVersionNumber };
    });

    revalidatePath("/");
    revalidatePath("/explorar");
    revalidatePath(`/recipes/${recipeId}`);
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
      select: { id: true },
    });

    if (!recipe) {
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
      select: { id: true },
    });

    if (!recipe) {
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
