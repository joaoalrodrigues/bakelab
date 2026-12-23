import {
  FREE_MONTHLY_IMPORT_LIMIT,
  isProPlan,
  type UserPlan,
} from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import type { ImportQuotaStatus } from "./types";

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
      createdAt: { gte: monthStart },
    },
  });

  const remaining = Math.max(0, FREE_MONTHLY_IMPORT_LIMIT - usedThisMonth);
  return {
    plan: "FREE",
    usedThisMonth,
    monthlyLimit: FREE_MONTHLY_IMPORT_LIMIT,
    remaining,
    canImport: remaining > 0,
  };
}
