import nodemailer from "nodemailer";
import { APP_NAME } from "@/lib/constants";

const RESEND_API_URL = "https://api.resend.com/emails";

export type EmailProvider = "smtp" | "resend";

export interface EmailConfigStatus {
  configured: boolean;
  provider: EmailProvider | null;
  missing: string[];
  appUrl: string | null;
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
    missing.push("SMTP_HOST ou RESEND_API_KEY");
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

export function buildPasswordResetUrl(appUrl: string, token: string): string {
  const origin = normalizeAppUrl(appUrl);
  if (!origin) {
    throw new Error("APP_URL inválido para gerar link de redefinição.");
  }
  const url = new URL("/redefinir-senha", origin);
  url.searchParams.set("token", token);
  return url.toString();
}

export function buildSignupConfirmationUrl(
  appUrl: string,
  token: string
): string {
  const origin = normalizeAppUrl(appUrl);
  if (!origin) {
    throw new Error("APP_URL inválido para gerar link de confirmação.");
  }
  const url = new URL("/confirmar-cadastro", origin);
  url.searchParams.set("token", token);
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

async function sendViaResend(input: {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const apiKey = process.env.RESEND_API_KEY!.trim();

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
        `Erro ao enviar e-mail via Resend (HTTP ${response.status}):`,
        details
      );
      return {
        ok: false,
        error:
          "Não foi possível enviar o e-mail agora. Tente novamente em instantes.",
      };
    }

    return { ok: true };
  } catch (err) {
    console.error("Falha de rede ao enviar e-mail via Resend:", err);
    return {
      ok: false,
      error:
        "Não foi possível conectar ao serviço de e-mail agora. Tente novamente em instantes.",
    };
  }
}

async function sendViaSmtp(input: {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const host = process.env.SMTP_HOST!.trim();
  const port = parseSmtpPort(process.env.SMTP_PORT);
  const secure = parseSmtpSecure(process.env.SMTP_SECURE, port);
  const user = process.env.SMTP_USER?.trim() ?? "";
  const pass = process.env.SMTP_PASS?.trim() ?? "";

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
    console.error("Erro ao enviar e-mail via SMTP (Nodemailer):", err);
    return {
      ok: false,
      error:
        "Não foi possível enviar o e-mail agora. Tente novamente em instantes.",
    };
  }
}

export async function sendTransactionalEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const status = getEmailConfigStatus();
  if (!status.configured || !status.provider) {
    return {
      ok: false,
      error:
        "O serviço de envio de e-mails está temporariamente indisponível neste ambiente.",
    };
  }

  const from = process.env.EMAIL_FROM!.trim();

  if (status.provider === "smtp") {
    return sendViaSmtp({ ...input, from });
  }

  return sendViaResend({ ...input, from });
}

export async function sendPasswordResetEmail(input: {
  to: string;
  name: string;
  resetUrl: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const safeName = escapeEmailHtml(input.name.trim() || "padeiro(a)");
  const safeUrl = escapeEmailHtml(input.resetUrl);

  const subject = `Redefinição de senha · ${APP_NAME}`;
  const text = [
    `Olá, ${input.name.trim() || "padeiro(a)"}!`,
    "",
    `Recebemos uma solicitação para redefinir a senha da sua conta no ${APP_NAME}.`,
    "Use o link abaixo para criar uma nova senha (válido por 1 hora e de uso único):",
    "",
    input.resetUrl,
    "",
    "Se você não fez esta solicitação, pode ignorar este e-mail com segurança — sua senha atual continuará funcionando.",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
  <body style="margin:0;padding:24px;background-color:#faf9f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e7e3db;border-radius:14px;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 20px;">
          <p style="margin:0 0 12px;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#b45309;">
            ${APP_NAME}
          </p>
          <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#18181b;">
            Redefinir sua senha
          </h1>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#3f3f46;">
            Olá, <strong>${safeName}</strong>. Recebemos uma solicitação para redefinir a senha da sua conta no ${APP_NAME}.
          </p>
          <p style="margin:0 0 22px;">
            <a href="${safeUrl}" style="display:inline-block;background-color:#18181b;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:8px;">
              Criar nova senha
            </a>
          </p>
          <p style="margin:0 0 10px;font-size:12px;line-height:1.5;color:#52525b;">
            Este link é de uso único e expira em <strong>1 hora</strong>. Se o botão não funcionar, copie e cole este endereço no navegador:
          </p>
          <p style="margin:0 0 18px;font-size:12px;word-break:break-all;color:#71717a;">
            ${safeUrl}
          </p>
          <hr style="border:none;border-top:1px solid #ece8e0;margin:18px 0;" />
          <p style="margin:0;font-size:12px;line-height:1.5;color:#71717a;">
            Se você não solicitou a redefinição de senha, ignore este e-mail. Sua conta continua segura.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return sendTransactionalEmail({
    to: input.to,
    subject,
    html,
    text,
  });
}

export async function sendSignupConfirmationEmail(input: {
  to: string;
  name: string;
  username: string;
  confirmUrl: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const safeName = escapeEmailHtml(input.name.trim() || "padeiro(a)");
  const safeUsername = escapeEmailHtml(input.username.trim());
  const safeUrl = escapeEmailHtml(input.confirmUrl);

  const subject = `Confirme seu cadastro · ${APP_NAME}`;
  const text = [
    `Olá, ${input.name.trim() || "padeiro(a)"}!`,
    "",
    `Recebemos um pedido de criação de conta no ${APP_NAME} com o usuário @${input.username.trim()}.`,
    "Para concluir e ativar sua conta, acesse o link abaixo (válido por 24 horas):",
    "",
    input.confirmUrl,
    "",
    `Se você não solicitou este cadastro, pode ignorar este e-mail com segurança — nenhuma conta será criada no ${APP_NAME} sem a sua confirmação.`,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
  <body style="margin:0;padding:24px;background-color:#faf9f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e7e3db;border-radius:14px;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 20px;">
          <p style="margin:0 0 12px;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#b45309;">
            ${APP_NAME}
          </p>
          <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#18181b;">
            Confirme seu cadastro
          </h1>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#3f3f46;">
            Olá, <strong>${safeName}</strong>. Falta apenas confirmar este e-mail para ativar sua conta <strong>@${safeUsername}</strong> no ${APP_NAME}.
          </p>
          <p style="margin:0 0 22px;">
            <a href="${safeUrl}" style="display:inline-block;background-color:#18181b;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:8px;">
              Confirmar meu cadastro
            </a>
          </p>
          <p style="margin:0 0 10px;font-size:12px;line-height:1.5;color:#52525b;">
            Este link é de uso único e expira em <strong>24 horas</strong>. Se o botão não funcionar, copie e cole este endereço no navegador:
          </p>
          <p style="margin:0 0 18px;font-size:12px;word-break:break-all;color:#71717a;">
            ${safeUrl}
          </p>
          <hr style="border:none;border-top:1px solid #ece8e0;margin:18px 0;" />
          <p style="margin:0;font-size:12px;line-height:1.5;color:#71717a;">
            Se você não criou uma conta no ${APP_NAME}, ignore este e-mail. Nenhuma conta é criada sem a sua confirmação.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return sendTransactionalEmail({
    to: input.to,
    subject,
    html,
    text,
  });
}
