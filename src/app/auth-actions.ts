"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  createUserSession,
  destroyCurrentSession,
  setLocalePreferenceCookie,
} from "@/lib/auth";
import {
  buildLocalizedPath,
  DEFAULT_APP_LOCALE,
  isAppLocale,
  normalizeAppLocale,
  type AppLocale,
} from "@/i18n/routing";
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  normalizeEmail,
  normalizeUsername,
  sanitizeNextPath,
  validatePasswordStrength,
  validateSignupInput,
  verifyPassword,
} from "@/lib/password";
import {
  buildPasswordResetUrl,
  buildSignupConfirmationUrl,
  getEmailConfigStatus,
  sendPasswordResetEmail,
  sendSignupConfirmationEmail,
} from "@/lib/email";
import type { ActionResult } from "@/app/actions";

export interface SignupPayload {
  name: string;
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
  nextPath?: string;
  locale?: AppLocale;
}

export interface LoginPayload {
  identifier: string;
  password: string;
  nextPath?: string;
  locale?: AppLocale;
}

const AUTH_COPY: Record<AppLocale, Record<string, string>> = {
  pt: {
    emailUnavailableSignup:
      "O cadastro requer confirmação por e-mail, mas o envio de e-mails está temporariamente indisponível neste ambiente.",
    emailExists: "Já existe uma conta cadastrada com este e-mail.",
    usernameExists: "Este nome de usuário já está em uso.",
    signupCooldown:
      "Já enviamos um e-mail de confirmação há poucos instantes. Verifique sua caixa de entrada (ou spam) e aguarde 1 minuto antes de tentar novamente.",
    signupSent:
      "Enviamos um link de confirmação para o seu e-mail. Abra o link em até 24 horas para ativar sua conta no FornoLab.",
    signupFailed:
      "Não foi possível iniciar seu cadastro agora. Verifique a conexão com o banco de dados.",
    confirmInvalid: "Link de confirmação inválido. Faça um novo cadastro.",
    confirmUsed: "Este link de confirmação é inválido ou já foi utilizado.",
    confirmExpired:
      "Este link de confirmação expirou (validade de 24 horas). Preencha o cadastro novamente para receber um novo link.",
    confirmAlreadyUsed: "Este link de confirmação já foi utilizado ou expirou.",
    confirmEmailConflict:
      "Já existe uma conta confirmada com este e-mail. Tente fazer login.",
    confirmUsernameConflict:
      "Este nome de usuário acabou de ser registrado por outra conta. Faça o cadastro novamente escolhendo outro @usuario.",
    confirmFailed:
      "Não foi possível confirmar seu cadastro agora. Tente novamente em instantes.",
    loginMissing: "Informe seu e-mail (ou usuário) e senha.",
    loginInvalid: "E-mail/usuário ou senha incorretos.",
    loginFailed:
      "Não foi possível entrar agora. Verifique a conexão com o banco de dados.",
    resetUnavailable:
      "A redefinição de senha por e-mail está temporariamente indisponível no momento.",
    resetInvalidEmail: "Informe um endereço de e-mail válido.",
    resetNeutral:
      "Se existir uma conta cadastrada com este e-mail, enviaremos um link de redefinição válido por 1 hora.",
    resetRequestFailed:
      "Não foi possível processar a solicitação agora. Tente novamente em instantes.",
    resetInvalidToken: "Link de redefinição inválido. Solicite um novo link.",
    resetPasswordMismatch: "As senhas informadas não conferem.",
    resetExpired:
      "Este link de redefinição é inválido ou expirou. Solicite um novo link.",
    resetAlreadyUsed:
      "Este link de redefinição já foi utilizado ou expirou. Solicite um novo link.",
    resetFailed:
      "Não foi possível redefinir sua senha agora. Tente novamente em instantes.",
  },
  en: {
    emailUnavailableSignup:
      "Signup requires email confirmation, but email delivery is temporarily unavailable in this environment.",
    emailExists: "An account with this email already exists.",
    usernameExists: "This username is already taken.",
    signupCooldown:
      "We just sent a confirmation email. Check your inbox (or spam folder) and wait 1 minute before trying again.",
    signupSent:
      "We sent a confirmation link to your email. Open it within 24 hours to activate your FornoLab account.",
    signupFailed:
      "We couldn't start your signup right now. Please check the database connection.",
    confirmInvalid: "Invalid confirmation link. Please sign up again.",
    confirmUsed: "This confirmation link is invalid or has already been used.",
    confirmExpired:
      "This confirmation link has expired (valid for 24 hours). Please sign up again to receive a new link.",
    confirmAlreadyUsed:
      "This confirmation link has already been used or expired.",
    confirmEmailConflict:
      "A confirmed account with this email already exists. Try signing in.",
    confirmUsernameConflict:
      "This username was just taken by another account. Please sign up again with a different @handle.",
    confirmFailed:
      "We couldn't confirm your signup right now. Please try again shortly.",
    loginMissing: "Enter your email (or username) and password.",
    loginInvalid: "Incorrect email/username or password.",
    loginFailed:
      "We couldn't sign you in right now. Please check the database connection.",
    resetUnavailable:
      "Password reset via email is temporarily unavailable right now.",
    resetInvalidEmail: "Enter a valid email address.",
    resetNeutral:
      "If an account exists for this email, we'll send a password reset link valid for 1 hour.",
    resetRequestFailed:
      "We couldn't process your request right now. Please try again shortly.",
    resetInvalidToken: "Invalid reset link. Please request a new one.",
    resetPasswordMismatch: "The passwords do not match.",
    resetExpired:
      "This reset link is invalid or has expired. Please request a new one.",
    resetAlreadyUsed:
      "This reset link has already been used or expired. Please request a new one.",
    resetFailed:
      "We couldn't reset your password right now. Please try again shortly.",
  },
};

// Precomputed dummy scrypt hash to prevent timing user-enumeration
const DUMMY_HASH =
  "0123456789abcdef0123456789abcdef:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const SIGNUP_CONFIRMATION_TTL_MS = 1000 * 60 * 60 * 24; // 24 horas
const SIGNUP_RESEND_COOLDOWN_MS = 1000 * 60; // 60 segundos

export async function signupAction(
  payload: SignupPayload
): Promise<
  ActionResult<{ pendingVerification: true; email: string; message: string }>
> {
  const locale = normalizeAppLocale(payload.locale, DEFAULT_APP_LOCALE);
  const copy = AUTH_COPY[locale];

  const validationError = validateSignupInput(payload, locale);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  const emailConfig = getEmailConfigStatus();
  if (!emailConfig.configured || !emailConfig.appUrl) {
    return {
      ok: false,
      error: copy.emailUnavailableSignup,
    };
  }

  const cleanName = payload.name.trim();
  const cleanUsername = normalizeUsername(payload.username);
  const cleanEmail = normalizeEmail(payload.email);
  const safeNext = sanitizeNextPath(payload.nextPath);

  try {
    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email: cleanEmail }, { username: cleanUsername }],
      },
      select: { email: true, username: true },
    });

    if (existing) {
      if (existing.email === cleanEmail) {
        return {
          ok: false,
          error: copy.emailExists,
        };
      }
      return {
        ok: false,
        error: copy.usernameExists,
      };
    }

    const now = new Date();
    const existingPending = await prisma.pendingSignup.findUnique({
      where: { email: cleanEmail },
      select: { createdAt: true, expiresAt: true },
    });

    if (
      existingPending &&
      existingPending.expiresAt > now &&
      now.getTime() - existingPending.createdAt.getTime() <
        SIGNUP_RESEND_COOLDOWN_MS
    ) {
      return {
        ok: false,
        error: copy.signupCooldown,
      };
    }

    const passwordHash = await hashPassword(payload.password);
    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(now.getTime() + SIGNUP_CONFIRMATION_TTL_MS);

    await prisma.pendingSignup.upsert({
      where: { email: cleanEmail },
      update: {
        tokenHash,
        name: cleanName,
        username: cleanUsername,
        passwordHash,
        nextPath: safeNext,
        locale,
        expiresAt,
        createdAt: now,
      },
      create: {
        tokenHash,
        name: cleanName,
        username: cleanUsername,
        email: cleanEmail,
        passwordHash,
        nextPath: safeNext,
        locale,
        expiresAt,
        createdAt: now,
      },
    });

    const confirmUrl = buildSignupConfirmationUrl(
      emailConfig.appUrl,
      rawToken,
      locale
    );
    const sendResult = await sendSignupConfirmationEmail({
      to: cleanEmail,
      name: cleanName,
      username: cleanUsername,
      confirmUrl,
      locale,
    });

    if (!sendResult.ok) {
      await prisma.pendingSignup
        .deleteMany({ where: { email: cleanEmail, tokenHash } })
        .catch(() => {});
      return {
        ok: false,
        error: sendResult.error,
      };
    }

    return {
      ok: true,
      data: {
        pendingVerification: true,
        email: cleanEmail,
        message: copy.signupSent,
      },
    };
  } catch (err) {
    console.error("Erro ao iniciar cadastro de usuário:", err);
    return {
      ok: false,
      error: copy.signupFailed,
    };
  }
}

export async function confirmSignupAction(
  rawToken: string,
  pageLocale?: AppLocale
): Promise<ActionResult<{ redirectTo: string }>> {
  const fallbackLocale = normalizeAppLocale(pageLocale, DEFAULT_APP_LOCALE);
  const cleanToken = rawToken?.trim() ?? "";
  if (!cleanToken) {
    return {
      ok: false,
      error: AUTH_COPY[fallbackLocale].confirmInvalid,
    };
  }

  const tokenHash = hashSessionToken(cleanToken);
  const now = new Date();

  try {
    const pending = await prisma.pendingSignup.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        passwordHash: true,
        nextPath: true,
        locale: true,
        expiresAt: true,
      },
    });

    if (!pending) {
      return {
        ok: false,
        error: AUTH_COPY[fallbackLocale].confirmUsed,
      };
    }

    const locale = normalizeAppLocale(pending.locale, fallbackLocale);
    const copy = AUTH_COPY[locale];

    if (pending.expiresAt <= now) {
      await prisma.pendingSignup
        .deleteMany({ where: { id: pending.id } })
        .catch(() => {});
      return {
        ok: false,
        error: copy.confirmExpired,
      };
    }

    const result = await prisma.$transaction(async (tx) => {
      const claimed = await tx.pendingSignup.deleteMany({
        where: {
          id: pending.id,
          expiresAt: { gt: now },
        },
      });

      if (claimed.count === 0) {
        return { kind: "already_used" as const };
      }

      const conflict = await tx.user.findFirst({
        where: {
          OR: [{ email: pending.email }, { username: pending.username }],
        },
        select: { email: true, username: true },
      });

      if (conflict) {
        return {
          kind: "conflict" as const,
          field: conflict.email === pending.email ? "email" : "username",
        };
      }

      const user = await tx.user.create({
        data: {
          name: pending.name,
          username: pending.username,
          email: pending.email,
          passwordHash: pending.passwordHash,
          locale,
        },
        select: { id: true },
      });

      return { kind: "created" as const, userId: user.id };
    });

    if (result.kind === "already_used") {
      return {
        ok: false,
        error: copy.confirmAlreadyUsed,
      };
    }

    if (result.kind === "conflict") {
      return {
        ok: false,
        error:
          result.field === "email"
            ? copy.confirmEmailConflict
            : copy.confirmUsernameConflict,
      };
    }

    await createUserSession(result.userId);
    await setLocalePreferenceCookie(locale);
    revalidatePath("/", "layout");

    return {
      ok: true,
      data: {
        redirectTo: buildLocalizedPath(locale, sanitizeNextPath(pending.nextPath)),
      },
    };
  } catch (err) {
    console.error("Erro ao confirmar cadastro:", err);
    return {
      ok: false,
      error: AUTH_COPY[fallbackLocale].confirmFailed,
    };
  }
}

export async function loginAction(
  payload: LoginPayload
): Promise<ActionResult<{ redirectTo: string }>> {
  const pageLocale = normalizeAppLocale(payload.locale, DEFAULT_APP_LOCALE);
  const rawIdentifier = payload.identifier?.trim() ?? "";
  const password = payload.password ?? "";

  if (!rawIdentifier || !password) {
    return {
      ok: false,
      error: AUTH_COPY[pageLocale].loginMissing,
    };
  }

  const normalizedEmail = normalizeEmail(rawIdentifier);
  const normalizedUsername = normalizeUsername(rawIdentifier);

  try {
    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: normalizedEmail }, { username: normalizedUsername }],
      },
      select: {
        id: true,
        passwordHash: true,
        locale: true,
      },
    });

    const isValid = user
      ? await verifyPassword(password, user.passwordHash)
      : await verifyPassword(password, DUMMY_HASH).then(() => false);

    if (!user || !isValid) {
      return {
        ok: false,
        error: AUTH_COPY[pageLocale].loginInvalid,
      };
    }

    await createUserSession(user.id);
    const targetLocale = isAppLocale(user.locale) ? user.locale : pageLocale;
    if (isAppLocale(user.locale)) {
      await setLocalePreferenceCookie(user.locale);
    }
    revalidatePath("/", "layout");

    return {
      ok: true,
      data: {
        redirectTo: buildLocalizedPath(
          targetLocale,
          sanitizeNextPath(payload.nextPath)
        ),
      },
    };
  } catch (err) {
    console.error("Erro ao autenticar usuário:", err);
    return {
      ok: false,
      error: AUTH_COPY[pageLocale].loginFailed,
    };
  }
}

export async function logoutAction(locale?: AppLocale): Promise<void> {
  const safeLocale = normalizeAppLocale(locale, DEFAULT_APP_LOCALE);
  await destroyCurrentSession();
  revalidatePath("/", "layout");
  redirect(buildLocalizedPath(safeLocale, "/"));
}

const PASSWORD_RESET_TTL_MS = 1000 * 60 * 60; // 1 hora
const PASSWORD_RESET_COOLDOWN_MS = 1000 * 60; // 60 segundos

export interface RequestPasswordResetPayload {
  email: string;
  locale?: AppLocale;
}

export interface ResetPasswordPayload {
  token: string;
  password: string;
  confirmPassword: string;
  locale?: AppLocale;
}

export async function requestPasswordResetAction(
  payload: RequestPasswordResetPayload
): Promise<ActionResult<{ message: string }>> {
  const pageLocale = normalizeAppLocale(payload.locale, DEFAULT_APP_LOCALE);
  const copy = AUTH_COPY[pageLocale];

  const emailConfig = getEmailConfigStatus();
  if (!emailConfig.configured || !emailConfig.appUrl) {
    return {
      ok: false,
      error: copy.resetUnavailable,
    };
  }

  const cleanEmail = normalizeEmail(payload.email ?? "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      ok: false,
      error: copy.resetInvalidEmail,
    };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
      select: { id: true, name: true, email: true, locale: true },
    });

    // Não revelar se o e-mail existe ou não na base
    if (!user) {
      return {
        ok: true,
        data: { message: copy.resetNeutral },
      };
    }

    const emailLocale = isAppLocale(user.locale) ? user.locale : pageLocale;

    const now = new Date();
    const cooldownSince = new Date(now.getTime() - PASSWORD_RESET_COOLDOWN_MS);

    const recentToken = await prisma.passwordResetToken.findFirst({
      where: {
        userId: user.id,
        createdAt: { gte: cooldownSince },
      },
      select: { id: true },
    });

    if (recentToken) {
      return {
        ok: true,
        data: { message: copy.resetNeutral },
      };
    }

    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);

    const createdToken = await prisma.$transaction(async (tx) => {
      // Remove tokens expirados ou antigos ainda não utilizados do usuário
      await tx.passwordResetToken.deleteMany({
        where: {
          userId: user.id,
          OR: [{ usedAt: null }, { expiresAt: { lte: now } }],
        },
      });

      return tx.passwordResetToken.create({
        data: {
          tokenHash,
          userId: user.id,
          expiresAt,
        },
        select: { id: true },
      });
    });

    const resetUrl = buildPasswordResetUrl(
      emailConfig.appUrl,
      rawToken,
      emailLocale
    );
    const sendResult = await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
      locale: emailLocale,
    });

    if (!sendResult.ok) {
      await prisma.passwordResetToken
        .delete({ where: { id: createdToken.id } })
        .catch(() => {});
      return {
        ok: false,
        error: sendResult.error,
      };
    }

    return {
      ok: true,
      data: { message: copy.resetNeutral },
    };
  } catch (err) {
    console.error("Erro ao solicitar redefinição de senha:", err);
    return {
      ok: false,
      error: copy.resetRequestFailed,
    };
  }
}

export async function resetPasswordAction(
  payload: ResetPasswordPayload
): Promise<ActionResult<{ redirectTo: string }>> {
  const locale = normalizeAppLocale(payload.locale, DEFAULT_APP_LOCALE);
  const copy = AUTH_COPY[locale];

  const rawToken = payload.token?.trim() ?? "";
  const password = payload.password ?? "";
  const confirmPassword = payload.confirmPassword ?? "";

  if (!rawToken) {
    return {
      ok: false,
      error: copy.resetInvalidToken,
    };
  }

  const passwordError = validatePasswordStrength(password, locale);
  if (passwordError) {
    return { ok: false, error: passwordError };
  }

  if (password !== confirmPassword) {
    return {
      ok: false,
      error: copy.resetPasswordMismatch,
    };
  }

  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();

  try {
    const existing = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        usedAt: true,
      },
    });

    if (!existing || existing.usedAt !== null || existing.expiresAt <= now) {
      return {
        ok: false,
        error: copy.resetExpired,
      };
    }

    const newPasswordHash = await hashPassword(password);

    const updated = await prisma.$transaction(async (tx) => {
      // Marca o token como usado de forma atômica para evitar reuso concorrente
      const claimed = await tx.passwordResetToken.updateMany({
        where: {
          id: existing.id,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (claimed.count === 0) {
        return false;
      }

      await tx.user.update({
        where: { id: existing.userId },
        data: { passwordHash: newPasswordHash },
      });

      // Invalida quaisquer outros tokens abertos e todas as sessões ativas
      await tx.passwordResetToken.updateMany({
        where: {
          userId: existing.userId,
          usedAt: null,
        },
        data: { usedAt: now },
      });

      await tx.session.deleteMany({
        where: { userId: existing.userId },
      });

      return true;
    });

    if (!updated) {
      return {
        ok: false,
        error: copy.resetAlreadyUsed,
      };
    }

    await destroyCurrentSession().catch(() => {});
    revalidatePath("/", "layout");

    return {
      ok: true,
      data: { redirectTo: buildLocalizedPath(locale, "/login?redefinida=1") },
    };
  } catch (err) {
    console.error("Erro ao redefinir senha:", err);
    return {
      ok: false,
      error: copy.resetFailed,
    };
  }
}
