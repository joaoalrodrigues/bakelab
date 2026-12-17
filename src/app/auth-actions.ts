"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createUserSession, destroyCurrentSession } from "@/lib/auth";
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
  getEmailConfigStatus,
  sendPasswordResetEmail,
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
}

export interface LoginPayload {
  identifier: string;
  password: string;
  nextPath?: string;
}

// Precomputed dummy scrypt hash to prevent timing user-enumeration
const DUMMY_HASH =
  "0123456789abcdef0123456789abcdef:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

export async function signupAction(
  payload: SignupPayload
): Promise<ActionResult<{ redirectTo: string }>> {
  const validationError = validateSignupInput(payload);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  const cleanName = payload.name.trim();
  const cleanUsername = normalizeUsername(payload.username);
  const cleanEmail = normalizeEmail(payload.email);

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
          error: "Já existe uma conta cadastrada com este e-mail.",
        };
      }
      return {
        ok: false,
        error: "Este nome de usuário já está em uso.",
      };
    }

    const passwordHash = await hashPassword(payload.password);

    const user = await prisma.user.create({
      data: {
        name: cleanName,
        username: cleanUsername,
        email: cleanEmail,
        passwordHash,
      },
      select: { id: true },
    });

    await createUserSession(user.id);
    revalidatePath("/", "layout");

    return {
      ok: true,
      data: { redirectTo: sanitizeNextPath(payload.nextPath) },
    };
  } catch (err) {
    console.error("Erro ao cadastrar usuário:", err);
    return {
      ok: false,
      error:
        "Não foi possível criar sua conta agora. Verifique a conexão com o banco de dados.",
    };
  }
}

export async function loginAction(
  payload: LoginPayload
): Promise<ActionResult<{ redirectTo: string }>> {
  const rawIdentifier = payload.identifier?.trim() ?? "";
  const password = payload.password ?? "";

  if (!rawIdentifier || !password) {
    return {
      ok: false,
      error: "Informe seu e-mail (ou usuário) e senha.",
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
      },
    });

    const isValid = user
      ? await verifyPassword(password, user.passwordHash)
      : await verifyPassword(password, DUMMY_HASH).then(() => false);

    if (!user || !isValid) {
      return {
        ok: false,
        error: "E-mail/usuário ou senha incorretos.",
      };
    }

    await createUserSession(user.id);
    revalidatePath("/", "layout");

    return {
      ok: true,
      data: { redirectTo: sanitizeNextPath(payload.nextPath) },
    };
  } catch (err) {
    console.error("Erro ao autenticar usuário:", err);
    return {
      ok: false,
      error:
        "Não foi possível entrar agora. Verifique a conexão com o banco de dados.",
    };
  }
}

export async function logoutAction(): Promise<void> {
  await destroyCurrentSession();
  revalidatePath("/", "layout");
  redirect("/");
}

const PASSWORD_RESET_TTL_MS = 1000 * 60 * 60; // 1 hora
const PASSWORD_RESET_COOLDOWN_MS = 1000 * 60; // 60 segundos
const NEUTRAL_RESET_MESSAGE =
  "Se existir uma conta cadastrada com este e-mail, enviaremos um link de redefinição válido por 1 hora.";

export interface RequestPasswordResetPayload {
  email: string;
}

export interface ResetPasswordPayload {
  token: string;
  password: string;
  confirmPassword: string;
}

export async function requestPasswordResetAction(
  payload: RequestPasswordResetPayload
): Promise<ActionResult<{ message: string }>> {
  const emailConfig = getEmailConfigStatus();
  if (!emailConfig.configured || !emailConfig.appUrl) {
    return {
      ok: false,
      error:
        "A redefinição de senha por e-mail está temporariamente indisponível no momento.",
    };
  }

  const cleanEmail = normalizeEmail(payload.email ?? "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      ok: false,
      error: "Informe um endereço de e-mail válido.",
    };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
      select: { id: true, name: true, email: true },
    });

    // Não revelar se o e-mail existe ou não na base
    if (!user) {
      return {
        ok: true,
        data: { message: NEUTRAL_RESET_MESSAGE },
      };
    }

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
        data: { message: NEUTRAL_RESET_MESSAGE },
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

    const resetUrl = buildPasswordResetUrl(emailConfig.appUrl, rawToken);
    const sendResult = await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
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
      data: { message: NEUTRAL_RESET_MESSAGE },
    };
  } catch (err) {
    console.error("Erro ao solicitar redefinição de senha:", err);
    return {
      ok: false,
      error:
        "Não foi possível processar a solicitação agora. Tente novamente em instantes.",
    };
  }
}

export async function resetPasswordAction(
  payload: ResetPasswordPayload
): Promise<ActionResult<{ redirectTo: string }>> {
  const rawToken = payload.token?.trim() ?? "";
  const password = payload.password ?? "";
  const confirmPassword = payload.confirmPassword ?? "";

  if (!rawToken) {
    return {
      ok: false,
      error: "Link de redefinição inválido. Solicite um novo link.",
    };
  }

  const passwordError = validatePasswordStrength(password);
  if (passwordError) {
    return { ok: false, error: passwordError };
  }

  if (password !== confirmPassword) {
    return {
      ok: false,
      error: "As senhas informadas não conferem.",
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
        error:
          "Este link de redefinição é inválido ou expirou. Solicite um novo link.",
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
        error:
          "Este link de redefinição já foi utilizado ou expirou. Solicite um novo link.",
      };
    }

    await destroyCurrentSession().catch(() => {});
    revalidatePath("/", "layout");

    return {
      ok: true,
      data: { redirectTo: "/login?redefinida=1" },
    };
  } catch (err) {
    console.error("Erro ao redefinir senha:", err);
    return {
      ok: false,
      error:
        "Não foi possível redefinir sua senha agora. Tente novamente em instantes.",
    };
  }
}
