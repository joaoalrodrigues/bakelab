import { cookies } from "next/headers";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { generateSessionToken, hashSessionToken } from "@/lib/password";
import {
  normalizeCurrency,
  normalizeUserPlan,
  type CurrencyCode,
  type UserPlan,
} from "@/lib/constants";

export const SESSION_COOKIE_NAME = "fornolab_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 dias

export interface AuthUser {
  id: string;
  name: string;
  username: string;
  email: string;
  currency: CurrencyCode;
  plan: UserPlan;
}

export async function createUserSession(userId: string): Promise<void> {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    expires: expiresAt,
  });
}

export async function destroyCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (token) {
    const tokenHash = hashSessionToken(token);
    await prisma.session
      .deleteMany({
        where: { tokenHash },
      })
      .catch(() => {});
  }

  cookieStore.delete(SESSION_COOKIE_NAME);
}

export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    const tokenHash = hashSessionToken(token);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        expiresAt: true,
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            currency: true,
            plan: true,
          },
        },
      },
    });

    if (!session) return null;

    if (session.expiresAt.getTime() <= Date.now()) {
      await prisma.session
        .delete({ where: { id: session.id } })
        .catch(() => {});
      return null;
    }

    return {
      ...session.user,
      currency: normalizeCurrency(session.user.currency),
      plan: normalizeUserPlan(session.user.plan),
    };
  } catch {
    // Gracefully return null when DB isn't reachable yet
    return null;
  }
});
