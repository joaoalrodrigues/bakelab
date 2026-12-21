import { prisma } from "@/lib/prisma";
import {
  canUseCostFeatures,
  normalizeCurrency,
  normalizeIngredientType,
  normalizePercentageBaseMode,
  normalizePrefermentType,
  normalizeUserPlan,
  type CurrencyCode,
  type PercentageBaseMode,
  type UserPlan,
} from "@/lib/constants";
import {
  computeFormulaSummary,
  normalizePrefermentGroups,
  type FormulaIngredientInput,
} from "@/lib/formula";
import type { BakeLogEntry, RecipeCommentEntry } from "@/lib/bake-log";
import type { RecipeEconomicsFields } from "@/lib/pricing";
import {
  applyCatalogPricesToIngredients,
  buildCatalogPriceMap,
} from "@/lib/ingredient-catalog";
import {
  expandCategoryFilterValues,
  findMatchingCategoryValues,
} from "@/lib/categories";
import { expandIngredientSearchTerms } from "@/lib/ingredient-defaults";
import { normalizeAppLocale, type AppLocale } from "@/i18n/routing";

export interface DashboardRecipeItem {
  id: string;
  authorId: string | null;
  authorName: string | null;
  authorUsername: string | null;
  title: string;
  category: string;
  contentLocale: AppLocale;
  isPublic: boolean;
  currentVersionNumber: number;
  updatedAt: string;
  latestCommitMessage: string | null;
  totalWeightGrams: number;
  baseFlourGrams: number;
  ingredientCount: number;
  ingredientNames: string[];
  versionsCount: number;
  bakeLogsCount: number;
  likesCount: number;
  forksCount: number;
  likedByCurrentUser: boolean;
  lastOutcome: string | null;
  hasInstructions?: boolean;
  hasYield?: boolean;
}

export interface RecipeForkOrigin {
  id: string;
  title: string;
  authorUsername: string | null;
  isAccessible: boolean;
}

export interface RecipeDetailData {
  id: string;
  authorId: string | null;
  authorName: string | null;
  authorUsername: string | null;
  authorCurrency: CurrencyCode;
  authorPlan: UserPlan;
  economics: RecipeEconomicsFields | null;
  title: string;
  category: string;
  contentLocale: AppLocale;
  isPublic: boolean;
  currentVersionNumber: number;
  forksCount: number;
  forkedFrom: RecipeForkOrigin | null;
  createdAt: string;
  updatedAt: string;
  versions: Array<{
    id: string;
    versionNumber: number;
    title: string;
    category: string;
    commitMessage: string;
    instructions: string;
    yieldUnits: number | null;
    yieldUnitWeightGrams: number | null;
    yieldPanSize: string | null;
    percentageBaseMode: PercentageBaseMode;
    showHydration: boolean | null;
    prefermentGroups: string[];
    createdAt: string;
    ingredients: Array<FormulaIngredientInput & { id: string }>;
  }>;
  bakeLogs: BakeLogEntry[];
  comments: RecipeCommentEntry[];
}

export type DatabaseStatus =
  | { ready: true }
  | { ready: false; reason: "connection" | "schema"; message: string };

function classifyPrismaError(err: unknown): DatabaseStatus {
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

export function canViewRecipe(
  recipe: { isPublic: boolean; authorId: string | null },
  viewerUserId?: string | null
): boolean {
  if (recipe.isPublic) return true;
  return Boolean(
    viewerUserId && recipe.authorId && recipe.authorId === viewerUserId
  );
}

/**
 * Costs and any PRO-tier recipe pricing belong strictly to the recipe owner
 * when the owner has an active PRO plan. Other users and guests must never
 * see or receive ingredient pricing data.
 */
export function canViewRecipeCosts(params: {
  authorId: string | null;
  viewerUserId?: string | null;
  viewerPlan?: string | null;
}): boolean {
  return Boolean(
    params.viewerUserId &&
      params.authorId &&
      params.authorId === params.viewerUserId &&
      canUseCostFeatures(params.viewerPlan)
  );
}

export interface GetRecipesOptions {
  authorId?: string;
  currentUserId?: string | null;
  includePrivate?: boolean;
  followedByUserId?: string | null;
  onlyFollowed?: boolean;
  sortBy?: "recent" | "trending7d" | "explore";
  preferredLocale?: AppLocale | null;
  onlyMyLanguage?: boolean;
  query?: string;
  category?: string;
  limit?: number;
}

/**
 * Quality score used by Explore ranking so strong recipes in another language
 * stay above weak recipes in the viewer's language, while language acts as a
 * gentle boost / tiebreaker without hiding content.
 */
export function computeRecipeQualityScore(item: {
  forksCount: number;
  bakeLogsCount: number;
  likesCount: number;
  versionsCount: number;
  ingredientCount: number;
  hasInstructions?: boolean;
  hasYield?: boolean;
  updatedAt?: string;
}): number {
  let score = 0;
  // Strong engagement & validation signals
  score += Math.min(item.forksCount, 20) * 6;
  score += Math.min(item.bakeLogsCount, 20) * 5;
  score += Math.min(item.likesCount, 50) * 2;
  score += Math.min(Math.max(0, item.versionsCount - 1), 10) * 3;
  // Completeness of the technical sheet
  if (item.hasInstructions) score += 8;
  if (item.hasYield) score += 5;
  if (item.ingredientCount >= 3) score += 3;
  if (item.ingredientCount >= 5) score += 2;
  // Mild freshness nudge (max ~5 points for recently updated formulas)
  if (item.updatedAt) {
    const ageDays = Math.max(
      0,
      (Date.now() - new Date(item.updatedAt).getTime()) / (1000 * 60 * 60 * 24)
    );
    score += Math.max(0, 5 - ageDays / 14);
  }
  return score;
}

const LANGUAGE_MATCH_BOOST = 4;

export async function getDashboardRecipes(
  options: GetRecipesOptions = {}
): Promise<{
  status: DatabaseStatus;
  recipes: DashboardRecipeItem[];
}> {
  try {
    const cleanQuery = options.query?.trim();
    const categoryValues = expandCategoryFilterValues(options.category);
    const isTrending = options.sortBy === "trending7d";
    const isExploreRanked =
      options.sortBy === "explore" && Boolean(options.preferredLocale);
    const expandedIngredientTerms = cleanQuery
      ? expandIngredientSearchTerms(cleanQuery)
      : [];
    const matchedCategoryValues = cleanQuery
      ? findMatchingCategoryValues(cleanQuery)
      : [];
    const allowPrivateForOwner = Boolean(
      options.includePrivate &&
        options.authorId &&
        options.currentUserId &&
        options.authorId === options.currentUserId
    );
    const filterByLocale =
      options.onlyMyLanguage && options.preferredLocale
        ? options.preferredLocale
        : null;

    const rows = await prisma.recipe.findMany({
      where: {
        ...(!allowPrivateForOwner ? { isPublic: true } : {}),
        ...(options.authorId ? { authorId: options.authorId } : {}),
        ...(filterByLocale ? { contentLocale: filterByLocale } : {}),
        ...(options.onlyFollowed
          ? {
              author: {
                is: {
                  followers: {
                    some: {
                      followerId: options.followedByUserId ?? "__none__",
                    },
                  },
                },
              },
            }
          : {}),
        ...(categoryValues.length > 0
          ? { category: { in: categoryValues } }
          : {}),
        ...(cleanQuery
          ? {
              OR: [
                { title: { contains: cleanQuery, mode: "insensitive" } },
                { category: { contains: cleanQuery, mode: "insensitive" } },
                ...(matchedCategoryValues.length > 0
                  ? [{ category: { in: matchedCategoryValues } }]
                  : []),
                {
                  author: {
                    is: {
                      OR: [
                        { name: { contains: cleanQuery, mode: "insensitive" } },
                        {
                          username: {
                            contains: cleanQuery.replace(/^@/, ""),
                            mode: "insensitive",
                          },
                        },
                      ],
                    },
                  },
                },
                {
                  versions: {
                    some: {
                      OR: [
                        {
                          commitMessage: {
                            contains: cleanQuery,
                            mode: "insensitive",
                          },
                        },
                        {
                          ingredients: {
                            some: {
                              OR: (expandedIngredientTerms.length > 0
                                ? expandedIngredientTerms
                                : [cleanQuery]
                              ).map((term) => ({
                                name: {
                                  contains: term,
                                  mode: "insensitive" as const,
                                },
                              })),
                            },
                          },
                        },
                      ],
                    },
                  },
                },
              ],
            }
          : {}),
      },
      orderBy: { updatedAt: "desc" },
      ...(options.limit && !isTrending && !isExploreRanked
        ? { take: options.limit }
        : {}),
      include: {
        author: {
          select: {
            id: true,
            name: true,
            username: true,
            currency: true,
            plan: true,
          },
        },
        versions: {
          orderBy: { versionNumber: "desc" },
          take: 1,
          include: {
            ingredients: {
              orderBy: { sortOrder: "asc" },
            },
          },
        },
        bakeLogs: {
          orderBy: { bakedAt: "desc" },
          take: 1,
          select: { outcome: true },
        },
        _count: {
          select: {
            versions: true,
            bakeLogs: true,
            likes: true,
            forks: true,
          },
        },
      },
    });

    const recipeIds = rows.map((r) => r.id);

    const [likedRows, recentLikesGrouped] = await Promise.all([
      options.currentUserId && recipeIds.length > 0
        ? prisma.recipeLike.findMany({
            where: {
              userId: options.currentUserId,
              recipeId: { in: recipeIds },
            },
            select: { recipeId: true },
          })
        : Promise.resolve([]),
      isTrending && recipeIds.length > 0
        ? prisma.recipeLike.groupBy({
            by: ["recipeId"],
            where: {
              recipeId: { in: recipeIds },
              createdAt: {
                gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
              },
            },
            _count: { recipeId: true },
          })
        : Promise.resolve([]),
    ]);

    const likedRecipeIds = new Set(likedRows.map((row) => row.recipeId));
    const recentLikesMap = new Map(
      recentLikesGrouped.map((group) => [group.recipeId, group._count.recipeId])
    );

    const mapped: DashboardRecipeItem[] = rows.map((recipe) => {
      const latestVersion = recipe.versions[0];
      const summary = computeFormulaSummary(
        latestVersion?.ingredients ?? [],
        1,
        latestVersion
          ? {
              percentageBaseMode: latestVersion.percentageBaseMode,
              showHydration: latestVersion.showHydration,
              prefermentGroups: latestVersion.prefermentGroups,
            }
          : undefined
      );

      return {
        id: recipe.id,
        authorId: recipe.authorId ?? null,
        authorName: recipe.author?.name ?? null,
        authorUsername: recipe.author?.username ?? null,
        title: recipe.title,
        category: recipe.category,
        contentLocale: normalizeAppLocale(recipe.contentLocale, "pt"),
        isPublic: recipe.isPublic,
        currentVersionNumber: recipe.currentVersionNumber,
        updatedAt: recipe.updatedAt.toISOString(),
        latestCommitMessage: latestVersion?.commitMessage ?? null,
        totalWeightGrams: summary.totalWeightGrams,
        baseFlourGrams: summary.totalBaseFlourGrams,
        ingredientCount: latestVersion?.ingredients.length ?? 0,
        ingredientNames: (latestVersion?.ingredients ?? []).map(
          (ing) => ing.name
        ),
        versionsCount: recipe._count.versions,
        bakeLogsCount: recipe._count.bakeLogs,
        likesCount: recipe._count.likes,
        forksCount: recipe._count.forks,
        likedByCurrentUser: likedRecipeIds.has(recipe.id),
        lastOutcome: recipe.bakeLogs[0]?.outcome ?? null,
        hasInstructions: Boolean(
          latestVersion?.instructions && latestVersion.instructions.trim().length >= 20
        ),
        hasYield: Boolean(
          latestVersion?.yieldUnits ||
            latestVersion?.yieldUnitWeightGrams ||
            latestVersion?.yieldPanSize
        ),
      };
    });

    let recipes = mapped;
    if (isTrending) {
      recipes = [...mapped].sort((a, b) => {
        const recentDiff =
          (recentLikesMap.get(b.id) ?? 0) - (recentLikesMap.get(a.id) ?? 0);
        if (recentDiff !== 0) return recentDiff;
        const totalDiff = b.likesCount - a.likesCount;
        if (totalDiff !== 0) return totalDiff;
        if (options.preferredLocale) {
          const aMatch = a.contentLocale === options.preferredLocale ? 1 : 0;
          const bMatch = b.contentLocale === options.preferredLocale ? 1 : 0;
          if (bMatch !== aMatch) return bMatch - aMatch;
        }
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
      if (options.limit) {
        recipes = recipes.slice(0, options.limit);
      }
    } else if (isExploreRanked && options.preferredLocale) {
      const targetLocale = options.preferredLocale;
      recipes = [...mapped].sort((a, b) => {
        const aScore =
          computeRecipeQualityScore(a) +
          (a.contentLocale === targetLocale ? LANGUAGE_MATCH_BOOST : 0);
        const bScore =
          computeRecipeQualityScore(b) +
          (b.contentLocale === targetLocale ? LANGUAGE_MATCH_BOOST : 0);
        if (Math.abs(bScore - aScore) > 0.001) return bScore - aScore;
        const aMatch = a.contentLocale === targetLocale ? 1 : 0;
        const bMatch = b.contentLocale === targetLocale ? 1 : 0;
        if (bMatch !== aMatch) return bMatch - aMatch;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
      if (options.limit) {
        recipes = recipes.slice(0, options.limit);
      }
    }

    return { status: { ready: true }, recipes };
  } catch (err) {
    return { status: classifyPrismaError(err), recipes: [] };
  }
}

export async function getUserFollowingIds(userId: string): Promise<string[]> {
  try {
    const rows = await prisma.follow.findMany({
      where: { followerId: userId },
      select: { followingId: true },
    });
    return rows.map((row) => row.followingId);
  } catch {
    return [];
  }
}

export async function getRecipeById(
  id: string,
  viewerUserId?: string | null
): Promise<{
  status: DatabaseStatus;
  recipe: RecipeDetailData | null;
}> {
  try {
    const row = await prisma.recipe.findUnique({
      where: { id },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            username: true,
            currency: true,
            plan: true,
          },
        },
        forkedFrom: {
          select: {
            id: true,
            title: true,
            isPublic: true,
            authorId: true,
            author: {
              select: {
                username: true,
              },
            },
          },
        },
        _count: {
          select: {
            forks: true,
          },
        },
        versions: {
          orderBy: { versionNumber: "desc" },
          include: {
            ingredients: {
              orderBy: { sortOrder: "asc" },
            },
          },
        },
        bakeLogs: {
          orderBy: { bakedAt: "desc" },
          include: {
            author: {
              select: {
                id: true,
                name: true,
                username: true,
              },
            },
            photos: {
              orderBy: { sortOrder: "asc" },
            },
          },
        },
        comments: {
          orderBy: { createdAt: "desc" },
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
        },
      },
    });

    if (!row || !canViewRecipe(row, viewerUserId)) {
      return { status: { ready: true }, recipe: null };
    }

    const forkOriginAccessible = row.forkedFrom
      ? canViewRecipe(row.forkedFrom, viewerUserId)
      : false;

    const isAuthenticated = Boolean(viewerUserId);
    const isOwner = Boolean(
      viewerUserId && row.authorId && row.authorId === viewerUserId
    );
    const ownerPlan = normalizeUserPlan(row.author?.plan);
    const isOwnerPro = canViewRecipeCosts({
      authorId: row.authorId ?? null,
      viewerUserId,
      viewerPlan: ownerPlan,
    });

    let ownerCatalogMap: Map<string, number> | null = null;
    if (isOwnerPro && row.authorId) {
      const catalogRows = await prisma.userIngredientPrice.findMany({
        where: { userId: row.authorId },
        select: { name: true, normalizedName: true, pricePerKg: true },
      });
      ownerCatalogMap = buildCatalogPriceMap(catalogRows);
    }

    const visibleVersions = isAuthenticated
      ? row.versions
      : row.versions.slice(0, 1);

    const recipe: RecipeDetailData = {
      id: row.id,
      authorId: row.authorId ?? null,
      authorName: row.author?.name ?? null,
      authorUsername: row.author?.username ?? null,
      authorCurrency: normalizeCurrency(row.author?.currency),
      authorPlan: isOwner ? ownerPlan : "FREE",
      economics: isOwnerPro
        ? {
            packagingCostPerBatch: row.packagingCostPerBatch ?? null,
            laborCostPerBatch: row.laborCostPerBatch ?? null,
            overheadPct: row.overheadPct ?? null,
            targetMarginPct: row.targetMarginPct ?? null,
            salePricePerUnit: row.salePricePerUnit ?? null,
          }
        : null,
      title: row.title,
      category: row.category,
      contentLocale: normalizeAppLocale(row.contentLocale, "pt"),
      isPublic: row.isPublic,
      currentVersionNumber: row.currentVersionNumber,
      forksCount: row._count.forks,
      forkedFrom: row.forkedFrom
        ? {
            id: row.forkedFrom.id,
            title: forkOriginAccessible
              ? row.forkedFrom.title
              : "Fórmula privada",
            authorUsername: row.forkedFrom.author?.username ?? null,
            isAccessible: forkOriginAccessible,
          }
        : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      versions: visibleVersions.map((v) => {
        const rawIngredients: Array<FormulaIngredientInput & { id: string }> =
          v.ingredients.map((ing) => ({
            id: ing.id,
            name: ing.name,
            weightGrams: ing.weightGrams,
            pricePerKg: isOwnerPro ? (ing.pricePerKg ?? null) : null,
            isPriceOverride: isOwnerPro ? ing.isPriceOverride : false,
            priceSource: null,
            catalogPricePerKg: null,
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
          }));

        const resolvedIngredients =
          isOwnerPro &&
          ownerCatalogMap &&
          v.versionNumber === row.currentVersionNumber
            ? applyCatalogPricesToIngredients(
                rawIngredients,
                ownerCatalogMap,
                "PRO"
              )
            : rawIngredients;

        return {
          id: v.id,
          versionNumber: v.versionNumber,
          title: v.title,
          category: v.category,
          commitMessage: v.commitMessage,
          instructions: v.instructions,
          yieldUnits: v.yieldUnits ?? null,
          yieldUnitWeightGrams: v.yieldUnitWeightGrams ?? null,
          yieldPanSize: v.yieldPanSize ?? null,
          percentageBaseMode: normalizePercentageBaseMode(v.percentageBaseMode),
          showHydration: v.showHydration ?? null,
          prefermentGroups: normalizePrefermentGroups(v.prefermentGroups),
          createdAt: v.createdAt.toISOString(),
          ingredients: resolvedIngredients,
        };
      }),
      bakeLogs: row.bakeLogs.map((log) => ({
        id: log.id,
        authorId: log.authorId ?? null,
        authorName: log.author?.name ?? null,
        authorUsername: log.author?.username ?? null,
        versionId: log.versionId,
        versionNumber: log.versionNumber,
        outcome: log.outcome,
        ovenTempC: log.ovenTempC ?? null,
        bakeTimeMinutes: log.bakeTimeMinutes ?? null,
        fermentationTime: log.fermentationTime ?? null,
        ambientTempC: log.ambientTempC ?? null,
        doughTempC: log.doughTempC ?? null,
        scaleUsed: log.scaleUsed ?? null,
        photoUrl: log.photoUrl ?? null,
        photos: log.photos.map((photo) => ({
          id: photo.id,
          url: photo.url,
          caption: photo.caption ?? null,
          sortOrder: photo.sortOrder,
        })),
        notes: log.notes,
        bakedAt: log.bakedAt.toISOString(),
      })),
      comments: row.comments.map((comment) => ({
        id: comment.id,
        authorId: comment.author.id,
        authorName: comment.author.name,
        authorUsername: comment.author.username,
        authorAvatarUrl: comment.author.avatarUrl ?? null,
        body: comment.body,
        createdAt: comment.createdAt.toISOString(),
      })),
    };

    return { status: { ready: true }, recipe };
  } catch (err) {
    return { status: classifyPrismaError(err), recipe: null };
  }
}
