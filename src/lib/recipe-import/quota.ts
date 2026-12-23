import {
  FREE_MONTHLY_IMPORT_LIMIT,
  isProPlan,
  URL_IMPORT_RATE_LIMIT_PER_HOUR,
  type UserPlan,
} from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import type { ImportQuotaStatus } from "./types";

const COMPLETED_IMPORT_SOURCES = ["text", "url", "backup"] as const;
const URL_FETCH_EVENT_SOURCE = "url_fetch";

export function getCurrentMonthStartUtc(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

export async function getUserImportQuota(
  userId: string,
  plan: UserPlan
): Promise<ImportQuotaStatus> {
  if (isProPlan(plan)) {
    return {
      plan: "PRO",
      usedThisMonth: 0,
      monthlyLimit: null,
      remaining: null,
      canImport: true,
    };
  }

  const monthStart = getCurrentMonthStartUtc();
  const usedThisMonth = await prisma.recipeImportEvent.count({
    where: {
      userId,
      source: { in: [...COMPLETED_IMPORT_SOURCES] },
      createdAt: { gte: monthStart },
    },
  });

  const remaining = Math.max(0, FREE_MONTHLY_IMPORT_LIMIT - usedThisMonth);
  return {
    plan: "FREE",
    usedThisMonth,
    monthlyLimit: FREE_MONTHLY_IMPORT_LIMIT,
    remaining,
    canImport: FREE_MONTHLY_IMPORT_LIMIT > 0 && remaining > 0,
  };
}

/**
 * Per-account hourly rate limiter for outbound URL fetches.
 * Uses `source = "url_fetch"` so fetch attempts are isolated from the FREE
 * monthly completed-import quota.
 */
export async function checkAndRecordUrlFetchRateLimit(
  userId: string
): Promise<{ allowed: boolean; usedLastHour: number; limit: number }> {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const usedLastHour = await prisma.recipeImportEvent.count({
    where: {
      userId,
      source: URL_FETCH_EVENT_SOURCE,
      createdAt: { gte: oneHourAgo },
    },
  });

  if (usedLastHour >= URL_IMPORT_RATE_LIMIT_PER_HOUR) {
    return {
      allowed: false,
      usedLastHour,
      limit: URL_IMPORT_RATE_LIMIT_PER_HOUR,
    };
  }

  await prisma.recipeImportEvent.create({
    data: {
      userId,
      recipeId: null,
      source: URL_FETCH_EVENT_SOURCE,
    },
  });

  return {
    allowed: true,
    usedLastHour: usedLastHour + 1,
    limit: URL_IMPORT_RATE_LIMIT_PER_HOUR,
  };
}
