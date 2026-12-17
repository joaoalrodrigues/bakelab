import { APP_NAME } from "@/lib/constants";

const RESEND_API_URL = "https://api.resend.com/emails";

export interface EmailConfigStatus {
  configured: boolean;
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

export function getEmailConfigStatus(
  env: Record<string, string | undefined> = process.env
): EmailConfigStatus {
  const apiKey = env.RESEND_API_KEY?.trim() ?? "";
  const from = env.EMAIL_FROM?.trim() ?? "";
  const appUrl = resolvePublicAppUrl(env);

  const missing: string[] = [];
  if (!apiKey) missing.push("RESEND_API_KEY");
  if (!from) missing.push("EMAIL_FROM");
  if (!appUrl) missing.push("APP_URL");

  return {
    configured: missing.length === 0,
    missing,
    appUrl,
  };
}

export function isPasswordResetEmailConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return getEmailConfigStatus(env).configured;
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendPasswordResetEmail(input: {
  to: string;
  name: string;
  resetUrl: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const status = getEmailConfigStatus();
  if (!status.configured) {
    return {
      ok: false,
      error:
        "A redefinição de senha por e-mail está temporariamente indisponível neste ambiente.",
    };
  }

  const apiKey = process.env.RESEND_API_KEY!.trim();
  const from = process.env.EMAIL_FROM!.trim();
  const safeName = escapeHtml(input.name.trim() || "padeiro(a)");
  const safeUrl = escapeHtml(input.resetUrl);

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

  try {
    const response = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject,
        html,
        text,
      }),
    });

    if (!response.ok) {
      const details = await response.text().catch(() => "");
      console.error(
        `Erro ao enviar e-mail de redefinição via Resend (HTTP ${response.status}):`,
        details
      );
      return {
        ok: false,
        error:
          "Não foi possível enviar o e-mail de redefinição agora. Tente novamente em instantes.",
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
