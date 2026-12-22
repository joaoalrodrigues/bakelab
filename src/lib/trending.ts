import type { AppLocale } from "@/i18n/routing";

export const TRENDING_PERIODS = ["7d", "30d", "all"] as const;
export type TrendingPeriod = (typeof TRENDING_PERIODS)[number];
export const DEFAULT_TRENDING_PERIOD: TrendingPeriod = "7d";

export const TRENDING_SORTS = [
  "trending",
  "likes",
  "forks",
  "bakes",
  "comments",
] as const;
export type TrendingSort = (typeof TRENDING_SORTS)[number];
export const DEFAULT_TRENDING_SORT: TrendingSort = "trending";

export const TRENDING_WEIGHTS = {
  likes: 2,
  forks: 5,
  bakes: 4,
  comments: 3,
} as const;

export interface TrendingSignals {
  likes: number;
  forks: number;
  bakes: number;
  comments: number;
}

export interface TrendingCandidate {
  id: string;
  contentLocale: AppLocale;
  updatedAt: string | Date;
  totalLikesCount: number;
  signals: TrendingSignals;
}

export function normalizeTrendingPeriod(
  raw?: string | null
): TrendingPeriod {
  if (!raw) return DEFAULT_TRENDING_PERIOD;
  const clean = raw.trim().toLowerCase();
  if (clean === "7d" || clean === "30d" || clean === "all") {
    return clean;
  }
  return DEFAULT_TRENDING_PERIOD;
}

export function normalizeTrendingSort(raw?: string | null): TrendingSort {
  if (!raw) return DEFAULT_TRENDING_SORT;
  const clean = raw.trim().toLowerCase();
  if (
    clean === "trending" ||
    clean === "likes" ||
    clean === "forks" ||
    clean === "bakes" ||
    clean === "comments"
  ) {
    return clean;
  }
  return DEFAULT_TRENDING_SORT;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getTrendingWindowStart(
  period: TrendingPeriod,
  now: Date = new Date()
): Date | null {
  if (period === "all") return null;
  const days = period === "30d" ? 30 : 7;
  return new Date(now.getTime() - days * MS_PER_DAY);
}

function sanitizeCount(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

export function computeTrendingScore(signals: TrendingSignals): number {
  const likes = sanitizeCount(signals.likes);
  const forks = sanitizeCount(signals.forks);
  const bakes = sanitizeCount(signals.bakes);
  const comments = sanitizeCount(signals.comments);

  return (
    likes * TRENDING_WEIGHTS.likes +
    forks * TRENDING_WEIGHTS.forks +
    bakes * TRENDING_WEIGHTS.bakes +
    comments * TRENDING_WEIGHTS.comments
  );
}

export function getTrendingPrimaryMetric(
  signals: TrendingSignals,
  sort: TrendingSort
): number {
  switch (sort) {
    case "likes":
      return sanitizeCount(signals.likes);
    case "forks":
      return sanitizeCount(signals.forks);
    case "bakes":
      return sanitizeCount(signals.bakes);
    case "comments":
      return sanitizeCount(signals.comments);
    case "trending":
    default:
      return computeTrendingScore(signals);
  }
}

/**
 * Enforces strict zero-signal exclusion:
 * - In composite "trending" mode, a recipe must have at least one engagement
 *   signal (like, fork, bake log, or comment) within the selected window.
 * - In specific sort modes, a recipe must have > 0 of that selected signal
 *   within the selected window.
 * Newly created recipes without activity are always excluded.
 */
export function hasRequiredTrendingSignal(
  signals: TrendingSignals,
  sort: TrendingSort
): boolean {
  return getTrendingPrimaryMetric(signals, sort) > 0;
}

function toTimestampMs(value: string | Date): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

export function rankTrendingCandidates<T extends TrendingCandidate>(
  candidates: readonly T[],
  options: {
    sort?: TrendingSort;
    preferredLocale?: AppLocale | null;
  } = {}
): T[] {
  const sort = options.sort ?? DEFAULT_TRENDING_SORT;
  const preferredLocale = options.preferredLocale ?? null;

  return candidates
    .filter((candidate) => hasRequiredTrendingSignal(candidate.signals, sort))
    .sort((a, b) => {
      const primaryDiff =
        getTrendingPrimaryMetric(b.signals, sort) -
        getTrendingPrimaryMetric(a.signals, sort);
      if (primaryDiff !== 0) return primaryDiff;

      const compositeDiff =
        computeTrendingScore(b.signals) - computeTrendingScore(a.signals);
      if (compositeDiff !== 0) return compositeDiff;

      if (preferredLocale) {
        const aLocaleMatch = a.contentLocale === preferredLocale ? 1 : 0;
        const bLocaleMatch = b.contentLocale === preferredLocale ? 1 : 0;
        if (bLocaleMatch !== aLocaleMatch) return bLocaleMatch - aLocaleMatch;
      }

      const totalLikesDiff = b.totalLikesCount - a.totalLikesCount;
      if (totalLikesDiff !== 0) return totalLikesDiff;

      return toTimestampMs(b.updatedAt) - toTimestampMs(a.updatedAt);
    });
}
