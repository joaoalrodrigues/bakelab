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
import {
  isAppLocale,
  LOCALE_COOKIE_NAME,
  type AppLocale,
} from "@/i18n/routing";

export const SESSION_COOKIE_NAME = "fornolab_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const LOCALE_COOKIE_MAX_AGE_S = 60 * 60 * 24 * 365; // 1 year

export interface AuthUser {
  id: string;
  name: string;
  username: string;
  email: string;
  currency: CurrencyCode;
  plan: UserPlan;
  locale: AppLocale | null;
  onlyMyLanguage: boolean;
}

export async function setLocalePreferenceCookie(
  locale: AppLocale
): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE_NAME, locale, {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: LOCALE_COOKIE_MAX_AGE_S,
  });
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
            locale: true,
            onlyMyLanguage: true,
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
      locale: isAppLocale(session.user.locale) ? session.user.locale : null,
      onlyMyLanguage: Boolean(session.user.onlyMyLanguage),
    };
  } catch {
    // Gracefully return null when DB isn't reachable yet
    return null;
  }
});
