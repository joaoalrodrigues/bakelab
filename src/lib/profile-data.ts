import { prisma } from "@/lib/prisma";
import { normalizeUsername } from "@/lib/password";
import {
  normalizeCurrency,
  normalizeUserPlan,
  type CurrencyCode,
  type UserPlan,
} from "@/lib/constants";
import {
  getDashboardRecipes,
  type DashboardRecipeItem,
  type DatabaseStatus,
} from "@/lib/recipes-data";
import { isAppLocale, type AppLocale } from "@/i18n/routing";
import { formatMonthShort, formatShortMonthDate } from "@/lib/locale-format";

export interface ProfileUserData {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  bio: string | null;
  plan: UserPlan;
  createdAt: string;
  followersCount: number;
  followingCount: number;
  recipesCount: number;
  totalLikesReceived: number;
  isFollowing: boolean;
}

export interface UserAccountDetails {
  id: string;
  name: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  bio: string | null;
  bakeryName: string | null;
  bakeryLogoUrl: string | null;
  currency: CurrencyCode;
  plan: UserPlan;
  hasStripeCustomer: boolean;
  subscriptionStatus: string | null;
  stripeCurrentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  trialEndsAt: string | null;
  hasUsedTrial: boolean;
  locale: AppLocale | null;
  onlyMyLanguage: boolean;
  createdAt: string;
  publicRecipesCount: number;
  privateRecipesCount: number;
}

export interface ContributionDay {
  dateKey: string;
  label: string;
  total: number;
  recipesCount: number;
  versionsCount: number;
  bakeLogsCount: number;
  level: 0 | 1 | 2 | 3 | 4;
  isFuture: boolean;
  isOutOfRange: boolean;
}

export interface ContributionMonthLabel {
  label: string;
  weekIndex: number;
}

export interface ContributionHeatmapData {
  weeks: ContributionDay[][];
  monthLabels: ContributionMonthLabel[];
  totalContributions: number;
  recipesCreatedCount: number;
  versionsCommittedCount: number;
  bakeLogsCount: number;
  activeDaysCount: number;
  rangeStartLabel: string;
  rangeEndLabel: string;
}

export type ProfileActivityType =
  | "recipe_created"
  | "version_commit"
  | "bake_log";

export interface ProfileActivityItem {
  id: string;
  type: ProfileActivityType;
  date: string;
  dateKey: string;
  recipeId: string;
  recipeTitle: string;
  recipeCategory: string;
  versionNumber?: number;
  commitMessage?: string;
  outcome?: string;
  notes?: string;
}

export interface PublicProfileData {
  user: ProfileUserData;
  recipes: DashboardRecipeItem[];
  heatmap: ContributionHeatmapData;
  recentActivities: ProfileActivityItem[];
}

export interface UserSearchSummary {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  recipesCount: number;
}

export interface ContributionEventInput {
  type: ProfileActivityType;
  date: Date;
}

const MONTH_SHORT_PT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
] as const;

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

export function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addUtcDays(date: Date, days: number): Date {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() + days
    )
  );
}

function formatUtcDayLabel(date: Date, locale: AppLocale): string {
  return formatShortMonthDate(date, locale, "UTC");
}

function getMonthLabel(monthIndex: number, locale: AppLocale): string {
  const ref = new Date(Date.UTC(2026, monthIndex, 15));
  const raw = formatMonthShort(ref, locale, "UTC");
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function computeIntensityLevel(
  total: number,
  maxCount: number
): 0 | 1 | 2 | 3 | 4 {
  if (total <= 0) return 0;
  if (maxCount <= 4) {
    if (total === 1) return 1;
    if (total === 2) return 2;
    if (total === 3) return 3;
    return 4;
  }
  const ratio = total / maxCount;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

export function getSixMonthRangeStart(referenceDate: Date = new Date()): Date {
  return new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth() - 6,
      referenceDate.getUTCDate()
    )
  );
}

export function buildContributionHeatmap(
  events: ContributionEventInput[],
  referenceDate: Date = new Date(),
  locale: AppLocale = "pt"
): ContributionHeatmapData {
  const endUtc = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate()
    )
  );
  const rangeStartUtc = getSixMonthRangeStart(endUtc);
  const rangeStartMs = rangeStartUtc.getTime();
  const endMs = endUtc.getTime();

  const dailyBuckets = new Map<
    string,
    { recipesCount: number; versionsCount: number; bakeLogsCount: number }
  >();

  let recipesCreatedCount = 0;
  let versionsCommittedCount = 0;
  let bakeLogsCount = 0;

  for (const event of events) {
    const eventDayUtc = new Date(
      Date.UTC(
        event.date.getUTCFullYear(),
        event.date.getUTCMonth(),
        event.date.getUTCDate()
      )
    );
    const eventMs = eventDayUtc.getTime();
    if (eventMs < rangeStartMs || eventMs > endMs) {
      continue;
    }

    const key = toUtcDateKey(eventDayUtc);
    const bucket = dailyBuckets.get(key) ?? {
      recipesCount: 0,
      versionsCount: 0,
      bakeLogsCount: 0,
    };

    if (event.type === "recipe_created") {
      bucket.recipesCount += 1;
      recipesCreatedCount += 1;
    } else if (event.type === "version_commit") {
      bucket.versionsCount += 1;
      versionsCommittedCount += 1;
    } else {
      bucket.bakeLogsCount += 1;
      bakeLogsCount += 1;
    }

    dailyBuckets.set(key, bucket);
  }

  let maxDailyCount = 0;
  let activeDaysCount = 0;
  for (const bucket of dailyBuckets.values()) {
    const dayTotal =
      bucket.recipesCount + bucket.versionsCount + bucket.bakeLogsCount;
    if (dayTotal > 0) {
      activeDaysCount += 1;
      if (dayTotal > maxDailyCount) {
        maxDailyCount = dayTotal;
      }
    }
  }

  const gridStartUtc = addUtcDays(rangeStartUtc, -rangeStartUtc.getUTCDay());
  const gridEndUtc = addUtcDays(endUtc, 6 - endUtc.getUTCDay());

  const weeks: ContributionDay[][] = [];
  const monthLabels: ContributionMonthLabel[] = [];
  let lastLabeledMonthKey = "";

  let cursor = gridStartUtc;
  let currentWeek: ContributionDay[] = [];

  while (cursor.getTime() <= gridEndUtc.getTime()) {
    const cursorMs = cursor.getTime();
    const isOutOfRange = cursorMs < rangeStartMs;
    const isFuture = cursorMs > endMs;
    const dateKey = toUtcDateKey(cursor);
    const bucket =
      !isOutOfRange && !isFuture ? dailyBuckets.get(dateKey) : undefined;

    const recipesCount = bucket?.recipesCount ?? 0;
    const versionsCount = bucket?.versionsCount ?? 0;
    const bakeCount = bucket?.bakeLogsCount ?? 0;
    const total = recipesCount + versionsCount + bakeCount;

    currentWeek.push({
      dateKey,
      label: formatUtcDayLabel(cursor, locale),
      total,
      recipesCount,
      versionsCount,
      bakeLogsCount: bakeCount,
      level:
        isOutOfRange || isFuture
          ? 0
          : computeIntensityLevel(total, maxDailyCount),
      isFuture,
      isOutOfRange,
    });

    if (currentWeek.length === 7) {
      const weekIndex = weeks.length;
      const anchorDay =
        currentWeek.find((d) => !d.isOutOfRange && !d.isFuture) ??
        currentWeek[0];

      if (anchorDay) {
        const [yearStr, monthStr] = anchorDay.dateKey.split("-");
        const monthNum = Number(monthStr) - 1;
        const monthKey = `${yearStr}-${monthStr}`;
        if (monthKey !== lastLabeledMonthKey) {
          const prevLabel = monthLabels[monthLabels.length - 1];
          // Avoid cramped month labels when first partial column is only 1 week wide
          if (prevLabel && weekIndex - prevLabel.weekIndex < 2) {
            monthLabels[monthLabels.length - 1] = {
              label: getMonthLabel(monthNum, locale),
              weekIndex,
            };
          } else {
            monthLabels.push({
              label: getMonthLabel(monthNum, locale),
              weekIndex,
            });
          }
          lastLabeledMonthKey = monthKey;
        }
      }

      weeks.push(currentWeek);
      currentWeek = [];
    }

    cursor = addUtcDays(cursor, 1);
  }

  return {
    weeks,
    monthLabels,
    totalContributions:
      recipesCreatedCount + versionsCommittedCount + bakeLogsCount,
    recipesCreatedCount,
    versionsCommittedCount,
    bakeLogsCount,
    activeDaysCount,
    rangeStartLabel: formatUtcDayLabel(rangeStartUtc, locale),
    rangeEndLabel: formatUtcDayLabel(endUtc, locale),
  };
}

export async function getPublicProfileByUsername(
  rawUsername: string,
  currentUserId?: string | null,
  locale: AppLocale = "pt"
): Promise<{
  status: DatabaseStatus;
  profile: PublicProfileData | null;
}> {
  const cleanUsername = normalizeUsername(decodeURIComponent(rawUsername));
  if (!cleanUsername) {
    return { status: { ready: true }, profile: null };
  }

  try {
    const userRow = await prisma.user.findFirst({
      where: {
        username: {
          equals: cleanUsername,
          mode: "insensitive",
        },
      },
      select: {
        id: true,
        name: true,
        username: true,
        avatarUrl: true,
        bio: true,
        plan: true,
        createdAt: true,
        _count: {
          select: {
            followers: true,
            following: true,
            recipes: {
              where: { isPublic: true },
            },
          },
        },
      },
    });

    if (!userRow) {
      return { status: { ready: true }, profile: null };
    }

    const now = new Date();
    const sixMonthsAgo = getSixMonthRangeStart(now);

    const [
      recipesResult,
      followRow,
      recentRecipeRows,
      recentVersionRows,
      recentBakeLogRows,
      heatmapRecipeRows,
      heatmapVersionRows,
      heatmapBakeLogRows,
    ] = await Promise.all([
      getDashboardRecipes({
        authorId: userRow.id,
        currentUserId: currentUserId ?? null,
      }),
      currentUserId && currentUserId !== userRow.id
        ? prisma.follow.findUnique({
            where: {
              followerId_followingId: {
                followerId: currentUserId,
                followingId: userRow.id,
              },
            },
            select: { followerId: true },
          })
        : Promise.resolve(null),
      prisma.recipe.findMany({
        where: { authorId: userRow.id, isPublic: true },
        orderBy: { createdAt: "desc" },
        take: 15,
        select: {
          id: true,
          title: true,
          category: true,
          createdAt: true,
        },
      }),
      prisma.recipeVersion.findMany({
        where: { recipe: { authorId: userRow.id, isPublic: true } },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          recipeId: true,
          versionNumber: true,
          commitMessage: true,
          createdAt: true,
          recipe: {
            select: {
              title: true,
              category: true,
            },
          },
        },
      }),
      prisma.bakeLog.findMany({
        where: {
          recipe: { isPublic: true },
          OR: [
            { authorId: userRow.id },
            { authorId: null, recipe: { authorId: userRow.id } },
          ],
        },
        orderBy: { bakedAt: "desc" },
        take: 20,
        select: {
          id: true,
          recipeId: true,
          versionNumber: true,
          outcome: true,
          notes: true,
          bakedAt: true,
          recipe: {
            select: {
              title: true,
              category: true,
            },
          },
        },
      }),
      prisma.recipe.findMany({
        where: {
          authorId: userRow.id,
          isPublic: true,
          createdAt: { gte: sixMonthsAgo },
        },
        select: { createdAt: true },
      }),
      prisma.recipeVersion.findMany({
        where: {
          recipe: { authorId: userRow.id, isPublic: true },
          createdAt: { gte: sixMonthsAgo },
        },
        select: { createdAt: true },
      }),
      prisma.bakeLog.findMany({
        where: {
          recipe: { isPublic: true },
          OR: [
            { authorId: userRow.id },
            { authorId: null, recipe: { authorId: userRow.id } },
          ],
          bakedAt: { gte: sixMonthsAgo },
        },
        select: { bakedAt: true },
      }),
    ]);

    if (!recipesResult.status.ready) {
      return { status: recipesResult.status, profile: null };
    }

    const sortedRecipes = [...recipesResult.recipes].sort((a, b) => {
      const likesDiff = b.likesCount - a.likesCount;
      if (likesDiff !== 0) return likesDiff;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    const totalLikesReceived = sortedRecipes.reduce(
      (sum, recipe) => sum + recipe.likesCount,
      0
    );

    const contributionEvents: ContributionEventInput[] = [
      ...heatmapRecipeRows.map((row) => ({
        type: "recipe_created" as const,
        date: row.createdAt,
      })),
      ...heatmapVersionRows.map((row) => ({
        type: "version_commit" as const,
        date: row.createdAt,
      })),
      ...heatmapBakeLogRows.map((row) => ({
        type: "bake_log" as const,
        date: row.bakedAt,
      })),
    ];

    const heatmap = buildContributionHeatmap(contributionEvents, now, locale);

    const activities: ProfileActivityItem[] = [
      ...recentRecipeRows.map((row) => ({
        id: `recipe-${row.id}`,
        type: "recipe_created" as const,
        date: row.createdAt.toISOString(),
        dateKey: toUtcDateKey(row.createdAt),
        recipeId: row.id,
        recipeTitle: row.title,
        recipeCategory: row.category,
      })),
      ...recentVersionRows.map((row) => ({
        id: `version-${row.id}`,
        type: "version_commit" as const,
        date: row.createdAt.toISOString(),
        dateKey: toUtcDateKey(row.createdAt),
        recipeId: row.recipeId,
        recipeTitle: row.recipe.title,
        recipeCategory: row.recipe.category,
        versionNumber: row.versionNumber,
        commitMessage: row.commitMessage,
      })),
      ...recentBakeLogRows.map((row) => ({
        id: `bakelog-${row.id}`,
        type: "bake_log" as const,
        date: row.bakedAt.toISOString(),
        dateKey: toUtcDateKey(row.bakedAt),
        recipeId: row.recipeId,
        recipeTitle: row.recipe.title,
        recipeCategory: row.recipe.category,
        versionNumber: row.versionNumber,
        outcome: row.outcome,
        notes: row.notes,
      })),
    ]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 25);

    return {
      status: { ready: true },
      profile: {
        user: {
          id: userRow.id,
          name: userRow.name,
          username: userRow.username,
          avatarUrl: userRow.avatarUrl,
          bio: userRow.bio,
          plan: normalizeUserPlan(userRow.plan),
          createdAt: userRow.createdAt.toISOString(),
          followersCount: userRow._count.followers,
          followingCount: userRow._count.following,
          recipesCount: userRow._count.recipes,
          totalLikesReceived,
          isFollowing: Boolean(followRow),
        },
        recipes: sortedRecipes,
        heatmap,
        recentActivities: activities,
      },
    };
  } catch (err) {
    return { status: classifyPrismaError(err), profile: null };
  }
}

export async function searchUsersByHandle(
  rawQuery: string,
  limit = 6
): Promise<UserSearchSummary[]> {
  const cleanQuery = normalizeUsername(rawQuery);

  try {
    const rows = await prisma.user.findMany({
      where: cleanQuery
        ? {
            OR: [
              { username: { contains: cleanQuery, mode: "insensitive" } },
              { name: { contains: cleanQuery, mode: "insensitive" } },
            ],
          }
        : undefined,
      take: Math.max(limit * 2, 12),
      orderBy: [{ username: "asc" }],
      select: {
        id: true,
        name: true,
        username: true,
        avatarUrl: true,
        _count: {
          select: {
            recipes: {
              where: { isPublic: true },
            },
          },
        },
      },
    });

    const mapped: UserSearchSummary[] = rows.map((row) => ({
      id: row.id,
      name: row.name,
      username: row.username,
      avatarUrl: row.avatarUrl,
      recipesCount: row._count.recipes,
    }));

    if (!cleanQuery) {
      return mapped
        .sort((a, b) => b.recipesCount - a.recipesCount)
        .slice(0, limit);
    }

    return mapped
      .sort((a, b) => {
        const aUser = a.username.toLowerCase();
        const bUser = b.username.toLowerCase();
        const aExact = aUser === cleanQuery ? 0 : aUser.startsWith(cleanQuery) ? 1 : 2;
        const bExact = bUser === cleanQuery ? 0 : bUser.startsWith(cleanQuery) ? 1 : 2;
        if (aExact !== bExact) return aExact - bExact;
        return b.recipesCount - a.recipesCount;
      })
      .slice(0, limit);
  } catch {
    return [];
  }
}

export async function getPrivateAccountDetails(
  userId: string
): Promise<{ status: DatabaseStatus; account: UserAccountDetails | null }> {
  try {
    const [userRow, publicCount, privateCount] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          avatarUrl: true,
          bio: true,
          bakeryName: true,
          bakeryLogoUrl: true,
          currency: true,
          plan: true,
          stripeCustomerId: true,
          subscriptionStatus: true,
          stripeCurrentPeriodEnd: true,
          cancelAtPeriodEnd: true,
          trialEndsAt: true,
          hasUsedTrial: true,
          locale: true,
          onlyMyLanguage: true,
          createdAt: true,
        },
      }),
      prisma.recipe.count({
        where: { authorId: userId, isPublic: true },
      }),
      prisma.recipe.count({
        where: { authorId: userId, isPublic: false },
      }),
    ]);

    if (!userRow) {
      return { status: { ready: true }, account: null };
    }

    return {
      status: { ready: true },
      account: {
        id: userRow.id,
        name: userRow.name,
        username: userRow.username,
        email: userRow.email,
        avatarUrl: userRow.avatarUrl,
        bio: userRow.bio,
        bakeryName: userRow.bakeryName,
        bakeryLogoUrl: userRow.bakeryLogoUrl,
        currency: normalizeCurrency(userRow.currency),
        plan: normalizeUserPlan(userRow.plan),
        hasStripeCustomer: Boolean(userRow.stripeCustomerId),
        subscriptionStatus: userRow.subscriptionStatus,
        stripeCurrentPeriodEnd: userRow.stripeCurrentPeriodEnd
          ? userRow.stripeCurrentPeriodEnd.toISOString()
          : null,
        cancelAtPeriodEnd: Boolean(userRow.cancelAtPeriodEnd),
        trialEndsAt: userRow.trialEndsAt
          ? userRow.trialEndsAt.toISOString()
          : null,
        hasUsedTrial: Boolean(userRow.hasUsedTrial),
        locale: isAppLocale(userRow.locale) ? userRow.locale : null,
        onlyMyLanguage: Boolean(userRow.onlyMyLanguage),
        createdAt: userRow.createdAt.toISOString(),
        publicRecipesCount: publicCount,
        privateRecipesCount: privateCount,
      },
    };
  } catch (err) {
    return { status: classifyPrismaError(err), account: null };
  }
}
