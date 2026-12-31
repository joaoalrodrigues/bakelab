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
import { getIngredientSearchSpec } from "@/lib/ingredient-defaults";
import { normalizeAppLocale, type AppLocale } from "@/i18n/routing";
import {
  DEFAULT_TRENDING_PERIOD,
  DEFAULT_TRENDING_SORT,
  getTrendingWindowStart,
  hasRequiredTrendingSignal,
  rankTrendingCandidates,
  type TrendingPeriod,
  type TrendingSignals,
  type TrendingSort,
} from "@/lib/trending";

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
  importSource: string | null;
  importSourceUrl: string | null;
  importSourceAuthor: string | null;
  importedAt: string | null;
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
  trendingPeriod?: TrendingPeriod;
  trendingSort?: TrendingSort;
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

const DASHBOARD_RECIPE_INCLUDE = {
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
    orderBy: { versionNumber: "desc" as const },
    take: 1,
    include: {
      ingredients: {
        orderBy: { sortOrder: "asc" as const },
      },
    },
  },
  bakeLogs: {
    orderBy: { bakedAt: "desc" as const },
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
} as const;

type DashboardRecipeRow = Awaited<
  ReturnType<
    typeof prisma.recipe.findMany<{ include: typeof DASHBOARD_RECIPE_INCLUDE }>
  >
>[number];

function mapRecipeRowToDashboardItem(
  recipe: DashboardRecipeRow,
  likedRecipeIds: ReadonlySet<string>
): DashboardRecipeItem {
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
    ingredientNames: (latestVersion?.ingredients ?? []).map((ing) => ing.name),
    versionsCount: recipe._count.versions,
    bakeLogsCount: recipe._count.bakeLogs,
    likesCount: recipe._count.likes,
    forksCount: recipe._count.forks,
    likedByCurrentUser: likedRecipeIds.has(recipe.id),
    lastOutcome: recipe.bakeLogs[0]?.outcome ?? null,
    hasInstructions: Boolean(
      latestVersion?.instructions &&
        latestVersion.instructions.trim().length >= 20
    ),
    hasYield: Boolean(
      latestVersion?.yieldUnits ||
        latestVersion?.yieldUnitWeightGrams ||
        latestVersion?.yieldPanSize
    ),
  };
}

export interface GetTrendingRecipesOptions {
  currentUserId?: string | null;
  preferredLocale?: AppLocale | null;
  onlyMyLanguage?: boolean;
  category?: string;
  period?: TrendingPeriod;
  sort?: TrendingSort;
  limit?: number;
}

/**
 * Two-stage PostgreSQL trending query:
 * 1. Aggregates engagement signals (likes, forks, bake logs, comments) within
 *    the requested time window and filters out all zero-signal recipes.
 * 2. Hydrates heavy version/ingredient rows ONLY for the final Top N IDs.
 */
export async function getTrendingRecipes(
  options: GetTrendingRecipesOptions = {}
): Promise<{
  status: DatabaseStatus;
  recipes: DashboardRecipeItem[];
}> {
  try {
    const period = options.period ?? DEFAULT_TRENDING_PERIOD;
    const sort = options.sort ?? DEFAULT_TRENDING_SORT;
    const limit =
      typeof options.limit === "number" && options.limit > 0
        ? options.limit
        : 100;
    const since = getTrendingWindowStart(period);
    const categoryValues = expandCategoryFilterValues(options.category);
    const filterByLocale =
      options.onlyMyLanguage && options.preferredLocale
        ? options.preferredLocale
        : null;

    // Stage 1: Lightweight parallel aggregations inside the selected window
    const [likesGrouped, forksGrouped, bakesGrouped, commentsGrouped] =
      await Promise.all([
        prisma.recipeLike.groupBy({
          by: ["recipeId"],
          ...(since ? { where: { createdAt: { gte: since } } } : {}),
          _count: { recipeId: true },
        }),
        prisma.recipe.groupBy({
          by: ["forkedFromId"],
          where: {
            forkedFromId: { not: null },
            ...(since ? { createdAt: { gte: since } } : {}),
          },
          _count: { forkedFromId: true },
        }),
        prisma.bakeLog.groupBy({
          by: ["recipeId"],
          ...(since ? { where: { bakedAt: { gte: since } } } : {}),
          _count: { recipeId: true },
        }),
        prisma.recipeComment.groupBy({
          by: ["recipeId"],
          ...(since ? { where: { createdAt: { gte: since } } } : {}),
          _count: { recipeId: true },
        }),
      ]);

    const signalsByRecipeId = new Map<string, TrendingSignals>();
    const ensureSignals = (recipeId: string): TrendingSignals => {
      let entry = signalsByRecipeId.get(recipeId);
      if (!entry) {
        entry = { likes: 0, forks: 0, bakes: 0, comments: 0 };
        signalsByRecipeId.set(recipeId, entry);
      }
      return entry;
    };

    for (const row of likesGrouped) {
      ensureSignals(row.recipeId).likes = row._count.recipeId;
    }
    for (const row of forksGrouped) {
      if (row.forkedFromId) {
        ensureSignals(row.forkedFromId).forks = row._count.forkedFromId;
      }
    }
    for (const row of bakesGrouped) {
      ensureSignals(row.recipeId).bakes = row._count.recipeId;
    }
    for (const row of commentsGrouped) {
      ensureSignals(row.recipeId).comments = row._count.recipeId;
    }

    const candidateIds: string[] = [];
    for (const [recipeId, signals] of signalsByRecipeId) {
      if (hasRequiredTrendingSignal(signals, sort)) {
        candidateIds.push(recipeId);
      }
    }

    if (candidateIds.length === 0) {
      return { status: { ready: true }, recipes: [] };
    }

    // Lightweight eligibility filter (public + optional locale/category)
    const eligibleRows = await prisma.recipe.findMany({
      where: {
        id: { in: candidateIds },
        isPublic: true,
        ...(filterByLocale ? { contentLocale: filterByLocale } : {}),
        ...(categoryValues.length > 0
          ? { category: { in: categoryValues } }
          : {}),
      },
      select: {
        id: true,
        contentLocale: true,
        updatedAt: true,
        _count: { select: { likes: true } },
      },
    });

    if (eligibleRows.length === 0) {
      return { status: { ready: true }, recipes: [] };
    }

    const ranked = rankTrendingCandidates(
      eligibleRows.map((row) => ({
        id: row.id,
        contentLocale: normalizeAppLocale(row.contentLocale, "pt"),
        updatedAt: row.updatedAt,
        totalLikesCount: row._count.likes,
        signals: signalsByRecipeId.get(row.id) ?? {
          likes: 0,
          forks: 0,
          bakes: 0,
          comments: 0,
        },
      })),
      {
        sort,
        preferredLocale: options.preferredLocale ?? null,
      }
    );

    const topIds = ranked.slice(0, limit).map((item) => item.id);
    if (topIds.length === 0) {
      return { status: { ready: true }, recipes: [] };
    }

    // Stage 2: Hydrate versions & ingredients ONLY for the Top N IDs
    const [hydratedRows, likedRows] = await Promise.all([
      prisma.recipe.findMany({
        where: { id: { in: topIds } },
        include: DASHBOARD_RECIPE_INCLUDE,
      }),
      options.currentUserId
        ? prisma.recipeLike.findMany({
            where: {
              userId: options.currentUserId,
              recipeId: { in: topIds },
            },
            select: { recipeId: true },
          })
        : Promise.resolve([]),
    ]);

    const likedRecipeIds = new Set(likedRows.map((row) => row.recipeId));
    const mappedById = new Map(
      hydratedRows.map((row) => [
        row.id,
        mapRecipeRowToDashboardItem(row, likedRecipeIds),
      ])
    );

    const recipes: DashboardRecipeItem[] = [];
    for (const id of topIds) {
      const item = mappedById.get(id);
      if (item) recipes.push(item);
    }

    return { status: { ready: true }, recipes };
  } catch (err) {
    return { status: classifyPrismaError(err), recipes: [] };
  }
}

export async function getDashboardRecipes(
  options: GetRecipesOptions = {}
): Promise<{
  status: DatabaseStatus;
  recipes: DashboardRecipeItem[];
}> {
  if (
    options.sortBy === "trending7d" &&
    !options.query?.trim() &&
    !options.authorId &&
    !options.onlyFollowed &&
    !options.includePrivate
  ) {
    return getTrendingRecipes({
      currentUserId: options.currentUserId,
      preferredLocale: options.preferredLocale,
      onlyMyLanguage: options.onlyMyLanguage,
      category: options.category,
      period: options.trendingPeriod ?? DEFAULT_TRENDING_PERIOD,
      sort: options.trendingSort ?? DEFAULT_TRENDING_SORT,
      limit: options.limit,
    });
  }

  try {
    const cleanQuery = options.query?.trim();
    const categoryValues = expandCategoryFilterValues(options.category);
    const isExploreRanked =
      options.sortBy === "explore" && Boolean(options.preferredLocale);
    const searchSpec = cleanQuery
      ? getIngredientSearchSpec(cleanQuery)
      : { terms: [], excludeTerms: [] };
    const effectiveSearchTerms =
      searchSpec.terms.length > 0
        ? searchSpec.terms
        : cleanQuery
          ? [cleanQuery]
          : [];
    const buildTermCondition = (field: "title" | "commitMessage" | "name") => ({
      OR: effectiveSearchTerms.map((term) => ({
        [field]: {
          contains: term,
          mode: "insensitive" as const,
        },
        ...(searchSpec.excludeTerms.length > 0
          ? {
              NOT: searchSpec.excludeTerms.map((ex) => ({
                [field]: {
                  contains: ex,
                  mode: "insensitive" as const,
                },
              })),
            }
          : {}),
      })),
    });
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

    const recipeWhere = {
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
              buildTermCondition("title"),
              {
                category: {
                  contains: cleanQuery,
                  mode: "insensitive" as const,
                },
              },
              ...(matchedCategoryValues.length > 0
                ? [{ category: { in: matchedCategoryValues } }]
                : []),
              {
                author: {
                  is: {
                    OR: [
                      {
                        name: {
                          contains: cleanQuery,
                          mode: "insensitive" as const,
                        },
                      },
                      {
                        username: {
                          contains: cleanQuery.replace(/^@/, ""),
                          mode: "insensitive" as const,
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
                      buildTermCondition("commitMessage"),
                      {
                        ingredients: {
                          some: buildTermCondition("name"),
                        },
                      },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    };

    // Two-stage optimization for Explore ranking (Landing Page top 6 & /explorar feed):
    // Rank lightweight metadata first, then hydrate versions/ingredients/author ONLY for Top N IDs.
    if (isExploreRanked && options.preferredLocale && options.limit) {
      const targetLocale = options.preferredLocale;
      const candidates = await prisma.recipe.findMany({
        where: recipeWhere,
        select: {
          id: true,
          contentLocale: true,
          updatedAt: true,
          _count: {
            select: {
              versions: true,
              bakeLogs: true,
              likes: true,
              forks: true,
            },
          },
          versions: {
            orderBy: { versionNumber: "desc" },
            take: 1,
            select: {
              instructions: true,
              yieldUnits: true,
              yieldUnitWeightGrams: true,
              yieldPanSize: true,
              _count: { select: { ingredients: true } },
            },
          },
        },
      });

      if (candidates.length === 0) {
        return { status: { ready: true }, recipes: [] };
      }

      const scored = candidates.map((c) => {
        const latestV = c.versions[0];
        const locale = normalizeAppLocale(c.contentLocale, "pt");
        const updatedAtIso = c.updatedAt.toISOString();
        const quality = computeRecipeQualityScore({
          forksCount: c._count.forks,
          bakeLogsCount: c._count.bakeLogs,
          likesCount: c._count.likes,
          versionsCount: c._count.versions,
          ingredientCount: latestV?._count.ingredients ?? 0,
          hasInstructions: Boolean(
            latestV?.instructions && latestV.instructions.trim().length >= 20
          ),
          hasYield: Boolean(
            latestV?.yieldUnits ||
              latestV?.yieldUnitWeightGrams ||
              latestV?.yieldPanSize
          ),
          updatedAt: updatedAtIso,
        });
        const localeMatch = locale === targetLocale ? 1 : 0;
        return {
          id: c.id,
          score: quality + (localeMatch ? LANGUAGE_MATCH_BOOST : 0),
          localeMatch,
          updatedAtMs: c.updatedAt.getTime(),
        };
      });

      scored.sort((a, b) => {
        if (Math.abs(b.score - a.score) > 0.001) return b.score - a.score;
        if (b.localeMatch !== a.localeMatch) return b.localeMatch - a.localeMatch;
        return b.updatedAtMs - a.updatedAtMs;
      });

      const topIds = scored.slice(0, options.limit).map((s) => s.id);
      if (topIds.length === 0) {
        return { status: { ready: true }, recipes: [] };
      }

      const [hydratedRows, likedRows] = await Promise.all([
        prisma.recipe.findMany({
          where: { id: { in: topIds } },
          include: DASHBOARD_RECIPE_INCLUDE,
        }),
        options.currentUserId
          ? prisma.recipeLike.findMany({
              where: {
                userId: options.currentUserId,
                recipeId: { in: topIds },
              },
              select: { recipeId: true },
            })
          : Promise.resolve([]),
      ]);

      const likedRecipeIds = new Set(likedRows.map((row) => row.recipeId));
      const mappedById = new Map(
        hydratedRows.map((row) => [
          row.id,
          mapRecipeRowToDashboardItem(row, likedRecipeIds),
        ])
      );

      const recipes: DashboardRecipeItem[] = [];
      for (const id of topIds) {
        const item = mappedById.get(id);
        if (item) recipes.push(item);
      }

      return { status: { ready: true }, recipes };
    }

    const rows = await prisma.recipe.findMany({
      where: recipeWhere,
      orderBy: { updatedAt: "desc" },
      ...(options.limit && !isExploreRanked
        ? { take: options.limit }
        : {}),
      include: DASHBOARD_RECIPE_INCLUDE,
    });

    const recipeIds = rows.map((r) => r.id);

    const likedRows =
      options.currentUserId && recipeIds.length > 0
        ? await prisma.recipeLike.findMany({
            where: {
              userId: options.currentUserId,
              recipeId: { in: recipeIds },
            },
            select: { recipeId: true },
          })
        : [];

    const likedRecipeIds = new Set(likedRows.map((row) => row.recipeId));
    const mapped: DashboardRecipeItem[] = rows.map((recipe) =>
      mapRecipeRowToDashboardItem(recipe, likedRecipeIds)
    );

    let recipes = mapped;
    if (isExploreRanked && options.preferredLocale) {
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
      importSource: row.importSource ?? null,
      importSourceUrl: row.importSourceUrl ?? null,
      importSourceAuthor: row.importSourceAuthor ?? null,
      importedAt: row.importedAt ? row.importedAt.toISOString() : null,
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

export interface RecipeEditorSourceData {
  id: string;
  authorId: string | null;
  authorUsername: string | null;
  title: string;
  category: string;
  contentLocale: AppLocale;
  isPublic: boolean;
  currentVersionNumber: number;
  version: {
    id: string;
    versionNumber: number;
    instructions: string;
    yieldUnits: number | null;
    yieldUnitWeightGrams: number | null;
    yieldPanSize: string | null;
    percentageBaseMode: PercentageBaseMode;
    showHydration: boolean | null;
    prefermentGroups: string[];
    ingredients: Array<FormulaIngredientInput & { id: string }>;
  };
}

/**
 * Lightweight query for /recipes/new (fork) and /recipes/[id]/edit.
 * Fetches only the recipe metadata and a single target version + ingredients,
 * skipping full version history, comments, and BakeLogs (which may contain base64 photos).
 */
export async function getRecipeVersionForEditor(
  id: string,
  viewerUserId?: string | null,
  requestedVersionNumber?: number | null
): Promise<{
  status: DatabaseStatus;
  recipe: RecipeEditorSourceData | null;
}> {
  try {
    const validRequestedVersion =
      typeof requestedVersionNumber === "number" &&
      Number.isInteger(requestedVersionNumber) &&
      requestedVersionNumber > 0
        ? requestedVersionNumber
        : null;

    const row = await prisma.recipe.findUnique({
      where: { id },
      select: {
        id: true,
        authorId: true,
        title: true,
        category: true,
        contentLocale: true,
        isPublic: true,
        currentVersionNumber: true,
        author: {
          select: {
            username: true,
            plan: true,
          },
        },
        versions: {
          where: validRequestedVersion
            ? { versionNumber: validRequestedVersion }
            : undefined,
          orderBy: { versionNumber: "desc" },
          take: 1,
          include: {
            ingredients: {
              orderBy: { sortOrder: "asc" },
            },
          },
        },
      },
    });

    if (!row || !canViewRecipe(row, viewerUserId)) {
      return { status: { ready: true }, recipe: null };
    }

    let versionRow: (typeof row.versions)[number] | null =
      row.versions[0] ?? null;

    // Fallback to latest version if requested version number does not exist
    if (!versionRow && validRequestedVersion) {
      versionRow = await prisma.recipeVersion.findFirst({
        where: { recipeId: row.id },
        orderBy: { versionNumber: "desc" },
        include: {
          ingredients: {
            orderBy: { sortOrder: "asc" },
          },
        },
      });
    }

    if (!versionRow) {
      return { status: { ready: true }, recipe: null };
    }

    const ownerPlan = normalizeUserPlan(row.author?.plan);
    const isOwnerPro = canViewRecipeCosts({
      authorId: row.authorId ?? null,
      viewerUserId,
      viewerPlan: ownerPlan,
    });

    let ownerCatalogMap: Map<string, number> | null = null;
    if (
      isOwnerPro &&
      row.authorId &&
      versionRow.versionNumber === row.currentVersionNumber
    ) {
      const catalogRows = await prisma.userIngredientPrice.findMany({
        where: { userId: row.authorId },
        select: { name: true, normalizedName: true, pricePerKg: true },
      });
      ownerCatalogMap = buildCatalogPriceMap(catalogRows);
    }

    const rawIngredients: Array<FormulaIngredientInput & { id: string }> =
      versionRow.ingredients.map((ing) => ({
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
      isOwnerPro && ownerCatalogMap
        ? applyCatalogPricesToIngredients(rawIngredients, ownerCatalogMap, "PRO")
        : rawIngredients;

    return {
      status: { ready: true },
      recipe: {
        id: row.id,
        authorId: row.authorId ?? null,
        authorUsername: row.author?.username ?? null,
        title: row.title,
        category: row.category,
        contentLocale: normalizeAppLocale(row.contentLocale, "pt"),
        isPublic: row.isPublic,
        currentVersionNumber: row.currentVersionNumber,
        version: {
          id: versionRow.id,
          versionNumber: versionRow.versionNumber,
          instructions: versionRow.instructions,
          yieldUnits: versionRow.yieldUnits ?? null,
          yieldUnitWeightGrams: versionRow.yieldUnitWeightGrams ?? null,
          yieldPanSize: versionRow.yieldPanSize ?? null,
          percentageBaseMode: normalizePercentageBaseMode(
            versionRow.percentageBaseMode
          ),
          showHydration: versionRow.showHydration ?? null,
          prefermentGroups: normalizePrefermentGroups(
            versionRow.prefermentGroups
          ),
          ingredients: resolvedIngredients,
        },
      },
    };
  } catch (err) {
    return { status: classifyPrismaError(err), recipe: null };
  }
}
