import nodemailer from "nodemailer";
import { APP_NAME } from "@/lib/constants";
import {
  buildLocalizedPath,
  DEFAULT_APP_LOCALE,
  LOCALE_META,
  normalizeAppLocale,
  type AppLocale,
} from "@/i18n/routing";
import ptMessages from "../../messages/pt.json";
import enMessages from "../../messages/en.json";

const RESEND_API_URL = "https://api.resend.com/emails";

const EMAIL_MESSAGES = {
  pt: ptMessages.emails,
  en: enMessages.emails,
} as const;

export type EmailProvider = "smtp" | "resend";

export interface EmailConfigStatus {
  configured: boolean;
  provider: EmailProvider | null;
  missing: string[];
  appUrl: string | null;
}

function interpolate(
  template: string,
  vars: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`
  );
}

function normalizeAppUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function resolvePublicAppUrl(
  env: Record<string, string | undefined> = process.env
): string | null {
  return (
    normalizeAppUrl(env.APP_URL) ??
    normalizeAppUrl(env.NEXT_PUBLIC_APP_URL) ??
    normalizeAppUrl(env.VERCEL_PROJECT_PRODUCTION_URL) ??
    null
  );
}

function parseSmtpPort(raw?: string): number {
  const parsed = raw ? Number.parseInt(raw.trim(), 10) : NaN;
  if (Number.isFinite(parsed) && parsed > 0 && parsed <= 65535) {
    return parsed;
  }
  return 587;
}

function parseSmtpSecure(raw: string | undefined, port: number): boolean {
  const clean = raw?.trim().toLowerCase();
  if (clean === "true" || clean === "1") return true;
  if (clean === "false" || clean === "0") return false;
  return port === 465;
}

function resolveEmailProvider(
  env: Record<string, string | undefined>
): EmailProvider | null {
  const explicit = env.EMAIL_PROVIDER?.trim().toLowerCase();
  if (explicit === "smtp" || explicit === "nodemailer") return "smtp";
  if (explicit === "resend") return "resend";

  if (env.SMTP_HOST?.trim()) return "smtp";
  if (env.RESEND_API_KEY?.trim()) return "resend";
  return null;
}

export function getEmailConfigStatus(
  env: Record<string, string | undefined> = process.env
): EmailConfigStatus {
  const provider = resolveEmailProvider(env);
  const from = env.EMAIL_FROM?.trim() ?? "";
  const appUrl = resolvePublicAppUrl(env);
  const missing: string[] = [];

  if (!provider) {
    missing.push("SMTP_HOST / RESEND_API_KEY");
  } else if (provider === "smtp") {
    const host = env.SMTP_HOST?.trim() ?? "";
    const user = env.SMTP_USER?.trim() ?? "";
    const pass = env.SMTP_PASS?.trim() ?? "";
    if (!host) missing.push("SMTP_HOST");
    if (user && !pass) missing.push("SMTP_PASS");
    if (!user && pass) missing.push("SMTP_USER");
  } else {
    const apiKey = env.RESEND_API_KEY?.trim() ?? "";
    if (!apiKey) missing.push("RESEND_API_KEY");
  }

  if (!from) missing.push("EMAIL_FROM");
  if (!appUrl) missing.push("APP_URL");

  return {
    configured: provider !== null && missing.length === 0,
    provider,
    missing,
    appUrl,
  };
}

export function isEmailConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return getEmailConfigStatus(env).configured;
}

export function isPasswordResetEmailConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return isEmailConfigured(env);
}

export function buildPasswordResetUrl(
  appUrl: string,
  token: string,
  locale: AppLocale | string = "pt"
): string {
  const origin = normalizeAppUrl(appUrl);
  if (!origin) {
    throw new Error("Invalid APP_URL for password reset link.");
  }
  const safeLocale = normalizeAppLocale(locale, "pt");
  const path = buildLocalizedPath(safeLocale, "/redefinir-senha");
  const url = new URL(path, origin);
  url.searchParams.set("token", token);
  return url.toString();
}

export function buildSignupConfirmationUrl(
  appUrl: string,
  token: string,
  locale: AppLocale | string = "pt"
): string {
  const origin = normalizeAppUrl(appUrl);
  if (!origin) {
    throw new Error("Invalid APP_URL for signup confirmation link.");
  }
  const safeLocale = normalizeAppLocale(locale, "pt");
  const path = buildLocalizedPath(safeLocale, "/confirmar-cadastro");
  const url = new URL(path, origin);
  url.searchParams.set("token", token);
  return url.toString();
}

export function buildBetaInviteUrl(
  appUrl: string,
  options: { locale?: AppLocale | string; inviteCode?: string; nextPath?: string } = {}
): string {
  const origin = normalizeAppUrl(appUrl);
  if (!origin) {
    throw new Error("Invalid APP_URL for beta invite link.");
  }
  const safeLocale = normalizeAppLocale(options.locale, DEFAULT_APP_LOCALE);
  const path = buildLocalizedPath(safeLocale, "/cadastro");
  const url = new URL(path, origin);
  if (options.inviteCode?.trim()) {
    url.searchParams.set("invite", options.inviteCode.trim());
  }
  if (options.nextPath?.trim()) {
    url.searchParams.set("next", options.nextPath.trim());
  }
  return url.toString();
}

export function escapeEmailHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderEmailShell(input: {
  locale: AppLocale;
  heading: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  expiryHtml: string;
  footerHtml: string;
}): string {
  const htmlLang = LOCALE_META[input.locale].htmlLang;
  const safeUrl = escapeEmailHtml(input.ctaUrl);
  return `<!DOCTYPE html>
<html lang="${htmlLang}">
  <body style="margin:0;padding:24px;background-color:#faf9f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e7e3db;border-radius:14px;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 20px;">
          <p style="margin:0 0 12px;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#b45309;">
            ${APP_NAME}
          </p>
          <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#18181b;">
            ${input.heading}
          </h1>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#3f3f46;">
            ${input.bodyHtml}
          </p>
          <p style="margin:0 0 22px;">
            <a href="${safeUrl}" style="display:inline-block;background-color:#18181b;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:8px;">
              ${input.ctaLabel}
            </a>
          </p>
          <p style="margin:0 0 10px;font-size:12px;line-height:1.5;color:#52525b;">
            ${input.expiryHtml}
          </p>
          <p style="margin:0 0 18px;font-size:12px;word-break:break-all;color:#71717a;">
            ${safeUrl}
          </p>
          <hr style="border:none;border-top:1px solid #ece8e0;margin:18px 0;" />
          <p style="margin:0;font-size:12px;line-height:1.5;color:#71717a;">
            ${input.footerHtml}
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

async function sendViaResend(input: {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  locale: AppLocale;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const apiKey = process.env.RESEND_API_KEY!.trim();
  const copy = EMAIL_MESSAGES[input.locale].errors;

  try {
    const response = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: input.from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });

    if (!response.ok) {
      const details = await response.text().catch(() => "");
      console.error(
        `Error sending email via Resend (HTTP ${response.status}):`,
        details
      );
      return {
        ok: false,
        error: copy.sendFailed,
      };
    }

    return { ok: true };
  } catch (err) {
    console.error("Network error sending email via Resend:", err);
    return {
      ok: false,
      error: copy.networkFailed,
    };
  }
}

async function sendViaSmtp(input: {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  locale: AppLocale;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const host = process.env.SMTP_HOST!.trim();
  const port = parseSmtpPort(process.env.SMTP_PORT);
  const secure = parseSmtpSecure(process.env.SMTP_SECURE, port);
  const user = process.env.SMTP_USER?.trim() ?? "";
  const pass = process.env.SMTP_PASS?.trim() ?? "";
  const copy = EMAIL_MESSAGES[input.locale].errors;

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      ...(user && pass ? { auth: { user, pass } } : {}),
    });

    await transporter.sendMail({
      from: input.from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });

    return { ok: true };
  } catch (err) {
    console.error("Error sending email via SMTP (Nodemailer):", err);
    return {
      ok: false,
      error: copy.sendFailed,
    };
  }
}

export async function sendTransactionalEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
  locale?: AppLocale | string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const locale = normalizeAppLocale(input.locale, DEFAULT_APP_LOCALE);
  const status = getEmailConfigStatus();
  if (!status.configured || !status.provider) {
    return {
      ok: false,
      error: EMAIL_MESSAGES[locale].errors.unavailable,
    };
  }

  const from = process.env.EMAIL_FROM!.trim();

  if (status.provider === "smtp") {
    return sendViaSmtp({ ...input, from, locale });
  }

  return sendViaResend({ ...input, from, locale });
}

export async function sendPasswordResetEmail(input: {
  to: string;
  name: string;
  resetUrl: string;
  locale?: AppLocale | string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const locale = normalizeAppLocale(input.locale, "pt");
  const t = EMAIL_MESSAGES[locale].passwordReset;
  const fallbackName = EMAIL_MESSAGES[locale].common.bakerFallback;
  const rawName = input.name.trim() || fallbackName;
  const safeName = escapeEmailHtml(rawName);

  const subject = interpolate(t.subject, { appName: APP_NAME });
  const text = [
    interpolate(t.greeting, { name: rawName }),
    "",
    interpolate(t.bodyText, { appName: APP_NAME }),
    t.instructionsText,
    "",
    input.resetUrl,
    "",
    t.footerText,
  ].join("\n");

  const html = renderEmailShell({
    locale,
    heading: t.heading,
    bodyHtml: interpolate(t.bodyHtml, { name: safeName, appName: APP_NAME }),
    ctaLabel: t.cta,
    ctaUrl: input.resetUrl,
    expiryHtml: t.expiryHtml,
    footerHtml: t.footerHtml,
  });

  return sendTransactionalEmail({
    to: input.to,
    subject,
    html,
    text,
    locale,
  });
}

export async function sendSignupConfirmationEmail(input: {
  to: string;
  name: string;
  username: string;
  confirmUrl: string;
  locale?: AppLocale | string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const locale = normalizeAppLocale(input.locale, "pt");
  const t = EMAIL_MESSAGES[locale].signupConfirmation;
  const fallbackName = EMAIL_MESSAGES[locale].common.bakerFallback;
  const rawName = input.name.trim() || fallbackName;
  const rawUsername = input.username.trim();
  const safeName = escapeEmailHtml(rawName);
  const safeUsername = escapeEmailHtml(rawUsername);

  const subject = interpolate(t.subject, { appName: APP_NAME });
  const text = [
    interpolate(t.greeting, { name: rawName }),
    "",
    interpolate(t.bodyText, { appName: APP_NAME, username: rawUsername }),
    t.instructionsText,
    "",
    input.confirmUrl,
    "",
    interpolate(t.footerText, { appName: APP_NAME }),
  ].join("\n");

  const html = renderEmailShell({
    locale,
    heading: t.heading,
    bodyHtml: interpolate(t.bodyHtml, {
      name: safeName,
      username: safeUsername,
      appName: APP_NAME,
    }),
    ctaLabel: t.cta,
    ctaUrl: input.confirmUrl,
    expiryHtml: t.expiryHtml,
    footerHtml: interpolate(t.footerHtml, { appName: APP_NAME }),
  });

  return sendTransactionalEmail({
    to: input.to,
    subject,
    html,
    text,
    locale,
  });
}

export async function sendBetaInviteEmail(input: {
  to: string;
  inviteeName?: string;
  inviterName?: string;
  inviteUrl: string;
  locale?: AppLocale | string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const locale = normalizeAppLocale(input.locale, DEFAULT_APP_LOCALE);
  const t = EMAIL_MESSAGES[locale].betaInvite;
  const fallbackName = EMAIL_MESSAGES[locale].common.bakerFallback;
  const rawName = input.inviteeName?.trim() || fallbackName;
  const rawInviter = input.inviterName?.trim() || APP_NAME;
  const safeName = escapeEmailHtml(rawName);
  const safeInviter = escapeEmailHtml(rawInviter);

  const subject = interpolate(t.subject, { appName: APP_NAME });
  const text = [
    interpolate(t.greeting, { name: rawName }),
    "",
    interpolate(t.bodyText, { appName: APP_NAME, inviter: rawInviter }),
    t.instructionsText,
    "",
    input.inviteUrl,
    "",
    interpolate(t.footerText, { appName: APP_NAME }),
  ].join("\n");

  const html = renderEmailShell({
    locale,
    heading: interpolate(t.heading, { appName: APP_NAME }),
    bodyHtml: interpolate(t.bodyHtml, {
      name: safeName,
      inviter: safeInviter,
      appName: APP_NAME,
    }),
    ctaLabel: t.cta,
    ctaUrl: input.inviteUrl,
    expiryHtml: t.expiryHtml,
    footerHtml: interpolate(t.footerHtml, { appName: APP_NAME }),
  });

  return sendTransactionalEmail({
    to: input.to,
    subject,
    html,
    text,
    locale,
  });
}
