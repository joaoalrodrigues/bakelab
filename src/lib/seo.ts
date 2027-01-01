import { buildLocalizedPath, LOCALES, type AppLocale } from "@/i18n/routing";

export const DEFAULT_CANONICAL_SITE_URL = "https://www.fornolab.app";

export function getCanonicalSiteUrl(): string {
  const raw =
    process.env.APP_URL?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (raw && /^https?:\/\//i.test(raw)) {
    return raw.replace(/\/+$/, "");
  }
  return DEFAULT_CANONICAL_SITE_URL;
}

/**
 * Only genuinely public static routes — never include auth, account, planner,
 * ingredients, import, or recipe create/edit routes.
 */
export const STATIC_PUBLIC_ROUTES = [
  "/",
  "/explorar",
  "/planos",
  "/sobre",
  "/termos",
  "/privacidade",
  "/reembolso",
  "/contato",
] as const;

/**
 * Disallowed paths for crawlers across both locales without blocking public
 * `/pt` and `/en` discovery pages, recipes, or profiles.
 */
export const PRIVATE_ROBOTS_DISALLOW = [
  "/api/",
  "/pt/conta",
  "/en/account",
  "/pt/insumos",
  "/en/ingredients",
  "/pt/planejador",
  "/en/planner",
  "/pt/importar",
  "/en/import",
  "/pt/receitas/nova",
  "/en/recipes/new",
  "/pt/receitas/*/editar",
  "/en/recipes/*/edit",
  "/pt/login",
  "/en/login",
  "/pt/cadastro",
  "/en/signup",
  "/pt/confirmar-cadastro",
  "/en/confirm-signup",
  "/pt/esqueci-senha",
  "/en/forgot-password",
  "/pt/redefinir-senha",
  "/en/reset-password",
] as const;

export function buildLocalizedAlternates(
  baseUrl: string,
  internalPath: string
): Record<AppLocale, string> {
  return {
    pt: `${baseUrl}${buildLocalizedPath("pt", internalPath)}`,
    en: `${baseUrl}${buildLocalizedPath("en", internalPath)}`,
  };
}

export function isPublicSitemapPath(pathname: string): boolean {
  const clean = pathname.split("?")[0] || "/";
  return !PRIVATE_ROBOTS_DISALLOW.some((pattern) => {
    if (pattern.includes("*")) {
      const regex = new RegExp(
        `^${pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]+")}`
      );
      return regex.test(clean);
    }
    if (pattern.endsWith("/")) {
      return clean.startsWith(pattern);
    }
    return clean === pattern || clean.startsWith(`${pattern}/`);
  });
}

export function getStaticSitemapEntries(baseUrl: string) {
  const entries: Array<{
    url: string;
    changeFrequency: "daily" | "weekly" | "monthly";
    priority: number;
    alternates: { languages: Record<AppLocale, string> };
  }> = [];

  for (const internalPath of STATIC_PUBLIC_ROUTES) {
    const languages = buildLocalizedAlternates(baseUrl, internalPath);
    const priority =
      internalPath === "/"
        ? 1.0
        : internalPath === "/explorar"
          ? 0.9
          : internalPath === "/planos"
            ? 0.7
            : 0.5;
    const changeFrequency =
      internalPath === "/" || internalPath === "/explorar"
        ? "daily"
        : "monthly";

    for (const locale of LOCALES) {
      entries.push({
        url: languages[locale],
        changeFrequency,
        priority,
        alternates: { languages },
      });
    }
  }

  return entries;
}
