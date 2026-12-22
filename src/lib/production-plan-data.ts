import { prisma } from "@/lib/prisma";
import {
  isProPlan,
  normalizeIngredientType,
  normalizePercentageBaseMode,
  normalizePrefermentType,
  type UserPlan,
} from "@/lib/constants";
import { normalizePrefermentGroups } from "@/lib/formula";
import {
  applyCatalogPricesToIngredients,
  buildCatalogPriceMap,
} from "@/lib/ingredient-catalog";
import type {
  PlannerRecipeSource,
  SavedProductionPlan,
} from "@/lib/production-plan";
import type { DatabaseStatus } from "@/lib/recipes-data";

export interface ProductionPlannerData {
  status: DatabaseStatus;
  plans: SavedProductionPlan[];
  recipes: PlannerRecipeSource[];
}

function classifyError(err: unknown): DatabaseStatus {
  const message = err instanceof Error ? err.message : String(err);
  if (
    message.includes("P2021") ||
    message.includes("does not exist") ||
    message.includes("relation")
  ) {
    return {
      ready: false,
      reason: "schema",
      message:
        "As tabelas ainda não foram criadas no PostgreSQL. Execute `npx prisma db push` para sincronizar o schema.",
    };
  }
  return {
    ready: false,
    reason: "connection",
    message:
      "Banco PostgreSQL não conectado. Configure `DATABASE_URL` no arquivo `.env` e execute `npx prisma db push`.",
  };
}

export async function getProductionPlannerData(
  userId: string,
  userPlan: UserPlan
): Promise<ProductionPlannerData> {
  if (!isProPlan(userPlan)) {
    return {
      status: { ready: true },
      plans: [],
      recipes: [],
    };
  }

  try {
    const [catalogRows, planRows, recipeRows] = await Promise.all([
      prisma.userIngredientPrice.findMany({
        where: { userId },
        select: {
          name: true,
          normalizedName: true,
          pricePerKg: true,
        },
      }),
      prisma.productionPlan.findMany({
        where: { userId },
        orderBy: { updatedAt: "desc" },
        include: {
          items: {
            orderBy: { sortOrder: "asc" },
          },
        },
      }),
      prisma.recipe.findMany({
        where: { authorId: userId },
        orderBy: { updatedAt: "desc" },
        include: {
          versions: {
            orderBy: { versionNumber: "desc" },
            include: {
              ingredients: {
                orderBy: { sortOrder: "asc" },
              },
            },
          },
        },
      }),
    ]);

    const catalogPriceMap = buildCatalogPriceMap(catalogRows);

    const recipes: PlannerRecipeSource[] = [];
    for (const recipe of recipeRows) {
      const currentVersion =
        recipe.versions.find(
          (v) => v.versionNumber === recipe.currentVersionNumber
        ) ?? recipe.versions[0];
      if (!currentVersion) continue;

      const resolvedIngredients = applyCatalogPricesToIngredients(
        currentVersion.ingredients.map((ing) => ({
          id: ing.id,
          name: ing.name,
          weightGrams: ing.weightGrams,
          pricePerKg: ing.pricePerKg ?? null,
          isPriceOverride: ing.isPriceOverride,
          groupName: ing.groupName ?? null,
          ingredientType: normalizeIngredientType(ing.ingredientType),
          isBaseFlour: ing.isBaseFlour,
          isPreferment: ing.isPreferment,
          prefermentType: normalizePrefermentType(ing.prefermentType),
          prefermentHydrationPct: ing.prefermentHydrationPct ?? null,
          prefermentFlourGrams: ing.prefermentFlourGrams ?? null,
          prefermentWaterGrams: ing.prefermentWaterGrams ?? null,
          hydrationContributionPct: ing.hydrationContributionPct ?? null,
          isSalt: ing.isSalt ?? null,
          sortOrder: ing.sortOrder,
        })),
        catalogPriceMap,
        "PRO"
      );

      recipes.push({
        id: recipe.id,
        title: currentVersion.title || recipe.title,
        category: currentVersion.category || recipe.category,
        currentVersionNumber: currentVersion.versionNumber,
        yieldUnits: currentVersion.yieldUnits ?? null,
        yieldUnitWeightGrams: currentVersion.yieldUnitWeightGrams ?? null,
        yieldPanSize: currentVersion.yieldPanSize ?? null,
        percentageBaseMode: normalizePercentageBaseMode(
          currentVersion.percentageBaseMode
        ),
        showHydration: currentVersion.showHydration ?? null,
        prefermentGroups: normalizePrefermentGroups(
          currentVersion.prefermentGroups
        ),
        ingredients: resolvedIngredients,
      });
    }

    const plans: SavedProductionPlan[] = planRows.map((plan) => ({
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
    }));

    return {
      status: { ready: true },
      plans,
      recipes,
    };
  } catch (err) {
    return {
      status: classifyError(err),
      plans: [],
      recipes: [],
    };
  }
}
