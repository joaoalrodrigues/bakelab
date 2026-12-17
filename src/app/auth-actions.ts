"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createUserSession, destroyCurrentSession } from "@/lib/auth";
import {
  hashPassword,
  normalizeEmail,
  normalizeUsername,
  sanitizeNextPath,
  validateSignupInput,
  verifyPassword,
} from "@/lib/password";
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
