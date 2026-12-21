import crypto from "node:crypto";
import { promisify } from "node:util";
import {
  PASSWORD_MIN_LENGTH,
  validatePasswordStrength,
} from "./password-policy";

export { PASSWORD_MIN_LENGTH, validatePasswordStrength };

const scryptAsync = promisify(crypto.scrypt);
const KEY_LENGTH = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  try {
    const keyBuffer = Buffer.from(keyHex, "hex");
    const derived = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
    if (keyBuffer.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuffer, derived);
  } catch {
    return false;
  }
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeUsername(username: string): string {
  return username.trim().replace(/^@+/, "").toLowerCase();
}

export function validateSignupInput(
  input: {
    name: string;
    username: string;
    email: string;
    password: string;
    confirmPassword?: string;
    acceptTerms?: boolean;
  },
  locale: "pt" | "en" = "pt"
): string | null {
  const name = input.name.trim();
  const username = normalizeUsername(input.username);
  const email = normalizeEmail(input.email);
  const password = input.password;

  if (name.length < 2 || name.length > 80) {
    return locale === "en"
      ? "Enter your name (between 2 and 80 characters)."
      : "Informe seu nome (entre 2 e 80 caracteres).";
  }

  if (!/^[a-z0-9][a-z0-9_.-]{1,22}[a-z0-9]$/.test(username)) {
    return locale === "en"
      ? "Username must be 3 to 24 characters (lowercase letters, numbers, _, . or -)."
      : "Nome de usuário deve ter de 3 a 24 caracteres (apenas letras minúsculas, números, _, . ou -).";
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return locale === "en"
      ? "Enter a valid email address."
      : "Informe um e-mail válido.";
  }

  const passwordError = validatePasswordStrength(password, locale);
  if (passwordError) {
    return passwordError;
  }

  if (
    input.confirmPassword !== undefined &&
    password !== input.confirmPassword
  ) {
    return locale === "en"
      ? "The passwords do not match."
      : "As senhas informadas não conferem.";
  }

  if (input.acceptTerms === false) {
    return locale === "en"
      ? "You must agree to the Terms of Use and Privacy Policy."
      : "Você precisa concordar com os Termos de Uso e a Política de Privacidade.";
  }

  return null;
}

export function sanitizeNextPath(nextPath?: string | null): string {
  if (!nextPath) return "/";
  const trimmed = nextPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/";
  }
  return trimmed;
}
