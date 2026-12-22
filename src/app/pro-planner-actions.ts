"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { isProPlan } from "@/lib/constants";
import type { SavedProductionPlan } from "@/lib/production-plan";
import {
  DEFAULT_APP_LOCALE,
  isAppLocale,
  LOCALE_COOKIE_NAME,
  type AppLocale,
} from "@/i18n/routing";

export interface PlannerActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface SaveProductionPlanItemPayload {
  recipeId: string;
  versionNumber?: number | null;
  scaleFactor?: number | null;
  targetUnits?: number | null;
  sortOrder?: number;
}

export interface SaveProductionPlanPayload {
  id?: string | null;
  name: string;
  scheduledFor?: string | null;
  notes?: string | null;
  checkedKeys?: string[];
  items: SaveProductionPlanItemPayload[];
}

async function getActionLocale(userLocale?: string | null): Promise<AppLocale> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
    if (isAppLocale(raw)) return raw;
  } catch {
    // Ignore outside request context
  }
  if (isAppLocale(userLocale)) return userLocale;
  return DEFAULT_APP_LOCALE;
}

function tErr(locale: AppLocale, pt: string, en: string): string {
  return locale === "en" ? en : pt;
}

function revalidatePlannerPaths() {
  revalidatePath("/pt/planejador");
  revalidatePath("/en/planner");
}

function serializePlan(plan: {
  id: string;
  name: string;
  scheduledFor: Date | null;
  notes: string | null;
  checkedKeys: string[];
  createdAt: Date;
  updatedAt: Date;
  items: Array<{
    id: string;
    recipeId: string;
    versionNumber: number | null;
    scaleFactor: number;
    targetUnits: number | null;
    sortOrder: number;
  }>;
}): SavedProductionPlan {
  return {
    id: plan.id,
    name: plan.name,
    scheduledFor: plan.scheduledFor ? plan.scheduledFor.toISOString() : null,
    notes: plan.notes ?? null,
    checkedKeys: plan.checkedKeys ?? [],
    items: plan.items.map((item) => ({
      id: item.id,
      recipeId: item.recipeId,
      versionNumber: item.versionNumber ?? null,
      scaleFactor: item.scaleFactor,
      targetUnits: item.targetUnits ?? null,
      sortOrder: item.sortOrder,
    })),
    createdAt: plan.createdAt.toISOString(),
    updatedAt: plan.updatedAt.toISOString(),
  };
}

export async function saveProductionPlanAction(
  payload: SaveProductionPlanPayload
): Promise<PlannerActionResult<SavedProductionPlan>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);

  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para salvar planos de produção.",
        "You must be signed in to save production plans."
      ),
    };
  }

  if (!isProPlan(user.plan)) {
    return {
      ok: false,
      error: tErr(
        locale,
        "O Planejador de Produção é exclusivo do plano PRO.",
        "The Production Planner is exclusive to the PRO plan."
      ),
    };
  }

  const trimmedName = (payload.name ?? "").trim();
  if (trimmedName.length < 2 || trimmedName.length > 120) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Informe um nome para o plano com 2 a 120 caracteres.",
        "Enter a plan name between 2 and 120 characters."
      ),
    };
  }

  let scheduledForDate: Date | null = null;
  if (payload.scheduledFor && payload.scheduledFor.trim().length > 0) {
    const parsed = new Date(payload.scheduledFor);
    if (Number.isNaN(parsed.getTime())) {
      return {
        ok: false,
        error: tErr(
          locale,
          "Data agendada inválida.",
          "Invalid scheduled date."
        ),
      };
    }
    scheduledForDate = parsed;
  }

  const trimmedNotes = payload.notes?.trim() ?? "";
  if (trimmedNotes.length > 2000) {
    return {
      ok: false,
      error: tErr(
        locale,
        "As notas do plano devem ter no máximo 2.000 caracteres.",
        "Plan notes must be at most 2,000 characters."
      ),
    };
  }

  const rawItems = Array.isArray(payload.items) ? payload.items : [];
  if (rawItems.length > 50) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Um plano pode conter no máximo 50 receitas.",
        "A plan can contain at most 50 recipes."
      ),
    };
  }

  const cleanCheckedKeys = Array.from(
    new Set(
      (Array.isArray(payload.checkedKeys) ? payload.checkedKeys : [])
        .map((k) => (typeof k === "string" ? k.trim() : ""))
        .filter((k) => k.length > 0 && k.length <= 200)
    )
  );

  // Verify ownership of all referenced recipes
  const uniqueRecipeIds = Array.from(
    new Set(
      rawItems
        .map((item) => item.recipeId?.trim())
        .filter((id): id is string => Boolean(id))
    )
  );

  const ownedRecipes =
    uniqueRecipeIds.length > 0
      ? await prisma.recipe.findMany({
          where: {
            id: { in: uniqueRecipeIds },
            authorId: user.id,
          },
          select: {
            id: true,
            currentVersionNumber: true,
          },
        })
      : [];

  const ownedRecipeMap = new Map(
    ownedRecipes.map((r) => [r.id, r.currentVersionNumber])
  );

  for (const recipeId of uniqueRecipeIds) {
    if (!ownedRecipeMap.has(recipeId)) {
      return {
        ok: false,
        error: tErr(
          locale,
          "Uma ou mais receitas selecionadas não pertencem à sua conta.",
          "One or more selected recipes do not belong to your account."
        ),
      };
    }
  }

  const preparedItems = rawItems
    .filter((item) => ownedRecipeMap.has(item.recipeId))
    .map((item, index) => {
      const scaleFactor =
        typeof item.scaleFactor === "number" &&
        Number.isFinite(item.scaleFactor) &&
        item.scaleFactor > 0
          ? Math.min(item.scaleFactor, 1000)
          : 1;

      const targetUnits =
        typeof item.targetUnits === "number" &&
        Number.isFinite(item.targetUnits) &&
        item.targetUnits > 0
          ? Math.min(Math.round(item.targetUnits), 100_000)
          : null;

      const versionNumber =
        typeof item.versionNumber === "number" &&
        Number.isInteger(item.versionNumber) &&
        item.versionNumber > 0
          ? item.versionNumber
          : ownedRecipeMap.get(item.recipeId) ?? null;

      return {
        recipeId: item.recipeId,
        versionNumber,
        scaleFactor,
        targetUnits,
        sortOrder: typeof item.sortOrder === "number" ? item.sortOrder : index,
      };
    });

  try {
    if (payload.id) {
      const existing = await prisma.productionPlan.findUnique({
        where: { id: payload.id },
        select: { id: true, userId: true },
      });

      if (!existing || existing.userId !== user.id) {
        return {
          ok: false,
          error: tErr(
            locale,
            "Plano de produção não encontrado.",
            "Production plan not found."
          ),
        };
      }

      const updated = await prisma.$transaction(async (tx) => {
        await tx.productionPlanItem.deleteMany({
          where: { planId: existing.id },
        });

        return tx.productionPlan.update({
          where: { id: existing.id },
          data: {
            name: trimmedName,
            scheduledFor: scheduledForDate,
            notes: trimmedNotes || null,
            checkedKeys: cleanCheckedKeys,
            items: {
              create: preparedItems,
            },
          },
          include: {
            items: {
              orderBy: { sortOrder: "asc" },
            },
          },
        });
      });

      revalidatePlannerPaths();
      return { ok: true, data: serializePlan(updated) };
    }

    const created = await prisma.productionPlan.create({
      data: {
        userId: user.id,
        name: trimmedName,
        scheduledFor: scheduledForDate,
        notes: trimmedNotes || null,
        checkedKeys: cleanCheckedKeys,
        items: {
          create: preparedItems,
        },
      },
      include: {
        items: {
          orderBy: { sortOrder: "asc" },
        },
      },
    });

    revalidatePlannerPaths();
    return { ok: true, data: serializePlan(created) };
  } catch {
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível salvar o plano de produção. Tente novamente.",
        "Could not save the production plan. Please try again."
      ),
    };
  }
}

export async function deleteProductionPlanAction(
  planId: string
): Promise<PlannerActionResult<{ id: string }>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);

  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para excluir planos.",
        "You must be signed in to delete plans."
      ),
    };
  }

  if (!isProPlan(user.plan)) {
    return {
      ok: false,
      error: tErr(
        locale,
        "O Planejador de Produção é exclusivo do plano PRO.",
        "The Production Planner is exclusive to the PRO plan."
      ),
    };
  }

  const trimmedId = (planId ?? "").trim();
  if (!trimmedId) {
    return {
      ok: false,
      error: tErr(locale, "Plano inválido.", "Invalid plan."),
    };
  }

  try {
    const existing = await prisma.productionPlan.findUnique({
      where: { id: trimmedId },
      select: { id: true, userId: true },
    });

    if (!existing || existing.userId !== user.id) {
      return {
        ok: false,
        error: tErr(
          locale,
          "Plano de produção não encontrado.",
          "Production plan not found."
        ),
      };
    }

    await prisma.productionPlan.delete({
      where: { id: existing.id },
    });

    revalidatePlannerPaths();
    return { ok: true, data: { id: existing.id } };
  } catch {
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível excluir o plano de produção.",
        "Could not delete the production plan."
      ),
    };
  }
}

export async function toggleProductionChecklistAction(
  planId: string,
  ingredientKey: string
): Promise<PlannerActionResult<{ planId: string; checkedKeys: string[] }>> {
  const user = await getCurrentUser();
  const locale = await getActionLocale(user?.locale);

  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para atualizar a lista.",
        "You must be signed in to update the checklist."
      ),
    };
  }

  if (!isProPlan(user.plan)) {
    return {
      ok: false,
      error: tErr(
        locale,
        "O Planejador de Produção é exclusivo do plano PRO.",
        "The Production Planner is exclusive to the PRO plan."
      ),
    };
  }

  const trimmedPlanId = (planId ?? "").trim();
  const trimmedKey = (ingredientKey ?? "").trim();
  if (!trimmedPlanId || !trimmedKey || trimmedKey.length > 200) {
    return {
      ok: false,
      error: tErr(locale, "Item de lista inválido.", "Invalid checklist item."),
    };
  }

  try {
    const existing = await prisma.productionPlan.findUnique({
      where: { id: trimmedPlanId },
      select: { id: true, userId: true, checkedKeys: true },
    });

    if (!existing || existing.userId !== user.id) {
      return {
        ok: false,
        error: tErr(
          locale,
          "Plano de produção não encontrado.",
          "Production plan not found."
        ),
      };
    }

    const currentSet = new Set(existing.checkedKeys ?? []);
    if (currentSet.has(trimmedKey)) {
      currentSet.delete(trimmedKey);
    } else {
      currentSet.add(trimmedKey);
    }
    const nextKeys = Array.from(currentSet);

    await prisma.productionPlan.update({
      where: { id: existing.id },
      data: { checkedKeys: nextKeys },
    });

    revalidatePlannerPaths();
    return {
      ok: true,
      data: { planId: existing.id, checkedKeys: nextKeys },
    };
  } catch {
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível atualizar o item da lista.",
        "Could not update the checklist item."
      ),
    };
  }
}
