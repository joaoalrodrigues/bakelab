import { defineRouting } from "next-intl/routing";

export const LOCALES = ["pt", "en"] as const;
export type AppLocale = (typeof LOCALES)[number];

export const DEFAULT_APP_LOCALE: AppLocale = "en";
export const LOCALE_COOKIE_NAME = "NEXT_LOCALE";

export const LOCALE_META: Record<
  AppLocale,
  {
    code: AppLocale;
    htmlLang: string;
    intlLocale: string;
    ogLocale: string;
    label: string;
    shortLabel: string;
  }
> = {
  pt: {
    code: "pt",
    htmlLang: "pt-BR",
    intlLocale: "pt-BR",
    ogLocale: "pt_BR",
    label: "Português (BR)",
    shortLabel: "PT",
  },
  en: {
    code: "en",
    htmlLang: "en",
    intlLocale: "en-US",
    ogLocale: "en_US",
    label: "English",
    shortLabel: "EN",
  },
};

export function isAppLocale(value?: string | null): value is AppLocale {
  return value === "pt" || value === "en";
}

export function normalizeAppLocale(
  value?: string | null,
  fallback: AppLocale = DEFAULT_APP_LOCALE
): AppLocale {
  if (!value) return fallback;
  const clean = value.trim().toLowerCase();
  if (clean === "pt" || clean.startsWith("pt-") || clean.startsWith("pt_")) {
    return "pt";
  }
  if (clean === "en" || clean.startsWith("en-") || clean.startsWith("en_")) {
    return "en";
  }
  return fallback;
}

export function getIntlLocale(locale?: string | null): string {
  const normalized = normalizeAppLocale(locale, "pt");
  return LOCALE_META[normalized].intlLocale;
}

export function detectLocaleFromAcceptLanguage(
  headerValue?: string | null
): AppLocale {
  if (!headerValue) return DEFAULT_APP_LOCALE;

  const candidates = headerValue
    .split(",")
    .map((part) => {
      const [tagRaw, ...params] = part.trim().split(";");
      const tag = tagRaw?.trim().toLowerCase() ?? "";
      let q = 1;
      for (const p of params) {
        const match = /^q\s*=\s*([0-9.]+)$/i.exec(p.trim());
        if (match) {
          const parsed = Number.parseFloat(match[1]);
          if (Number.isFinite(parsed)) q = parsed;
        }
      }
      return { tag, q };
    })
    .filter((entry) => entry.tag.length > 0 && entry.q > 0)
    .sort((a, b) => b.q - a.q);

  for (const candidate of candidates) {
    if (candidate.tag === "pt" || candidate.tag.startsWith("pt-")) {
      return "pt";
    }
    if (candidate.tag === "en" || candidate.tag.startsWith("en-")) {
      return "en";
    }
  }

  return DEFAULT_APP_LOCALE;
}

export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_APP_LOCALE,
  localePrefix: "always",
  localeDetection: true,
  localeCookie: {
    name: LOCALE_COOKIE_NAME,
    maxAge: 60 * 60 * 24 * 365, // 1 year
    sameSite: "lax",
    path: "/",
  },
  pathnames: {
    "/": "/",
    "/explorar": {
      pt: "/explorar",
      en: "/explore",
    },
    "/login": "/login",
    "/cadastro": {
      pt: "/cadastro",
      en: "/signup",
    },
    "/confirmar-cadastro": {
      pt: "/confirmar-cadastro",
      en: "/confirm-signup",
    },
    "/esqueci-senha": {
      pt: "/esqueci-senha",
      en: "/forgot-password",
    },
    "/redefinir-senha": {
      pt: "/redefinir-senha",
      en: "/reset-password",
    },
    "/conta": {
      pt: "/conta",
      en: "/account",
    },
    "/insumos": {
      pt: "/insumos",
      en: "/ingredients",
    },
    "/planejador": {
      pt: "/planejador",
      en: "/planner",
    },
    "/importar": {
      pt: "/importar",
      en: "/import",
    },
    "/planos": {
      pt: "/planos",
      en: "/pricing",
    },
    "/perfil/[username]": {
      pt: "/perfil/[username]",
      en: "/profile/[username]",
    },
    "/recipes/new": {
      pt: "/receitas/nova",
      en: "/recipes/new",
    },
    "/recipes/[id]": {
      pt: "/receitas/[id]",
      en: "/recipes/[id]",
    },
    "/recipes/[id]/edit": {
      pt: "/receitas/[id]/editar",
      en: "/recipes/[id]/edit",
    },
    "/termos": {
      pt: "/termos",
      en: "/terms",
    },
    "/privacidade": {
      pt: "/privacidade",
      en: "/privacy",
    },
    "/sobre": {
      pt: "/sobre",
      en: "/about",
    },
    "/reembolso": {
      pt: "/reembolso",
      en: "/refund",
    },
    "/contato": {
      pt: "/contato",
      en: "/contact",
    },
  },
});

export type AppPathname = keyof typeof routing.pathnames;

/**
 * Builds a localized external URL path (with `/pt` or `/en` prefix and
 * translated slug) from an internal canonical path.
 */
export function buildLocalizedPath(
  locale: AppLocale,
  internalPath: string
): string {
  const [pathnamePart, searchPart] = internalPath.split("?");
  let rawPath = pathnamePart || "/";
  if (rawPath.length > 1 && rawPath.endsWith("/")) {
    rawPath = rawPath.slice(0, -1);
  }
  const qs = searchPart ? `?${searchPart}` : "";

  if (rawPath === "/") {
    return `/${locale}${qs}`;
  }

  const normalized = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;

  // Static routes
  const exactMap: Record<string, string> = {
    "/explorar": locale === "pt" ? "/explorar" : "/explore",
    "/explore": locale === "pt" ? "/explorar" : "/explore",
    "/login": "/login",
    "/cadastro": locale === "pt" ? "/cadastro" : "/signup",
    "/signup": locale === "pt" ? "/cadastro" : "/signup",
    "/confirmar-cadastro":
      locale === "pt" ? "/confirmar-cadastro" : "/confirm-signup",
    "/confirm-signup":
      locale === "pt" ? "/confirmar-cadastro" : "/confirm-signup",
    "/esqueci-senha": locale === "pt" ? "/esqueci-senha" : "/forgot-password",
    "/forgot-password": locale === "pt" ? "/esqueci-senha" : "/forgot-password",
    "/redefinir-senha":
      locale === "pt" ? "/redefinir-senha" : "/reset-password",
    "/reset-password": locale === "pt" ? "/redefinir-senha" : "/reset-password",
    "/conta": locale === "pt" ? "/conta" : "/account",
    "/account": locale === "pt" ? "/conta" : "/account",
    "/insumos": locale === "pt" ? "/insumos" : "/ingredients",
    "/ingredients": locale === "pt" ? "/insumos" : "/ingredients",
    "/planejador": locale === "pt" ? "/planejador" : "/planner",
    "/planner": locale === "pt" ? "/planejador" : "/planner",
    "/importar": locale === "pt" ? "/importar" : "/import",
    "/import": locale === "pt" ? "/importar" : "/import",
    "/planos": locale === "pt" ? "/planos" : "/pricing",
    "/pricing": locale === "pt" ? "/planos" : "/pricing",
    "/recipes/new": locale === "pt" ? "/receitas/nova" : "/recipes/new",
    "/receitas/nova": locale === "pt" ? "/receitas/nova" : "/recipes/new",
    "/termos": locale === "pt" ? "/termos" : "/terms",
    "/terms": locale === "pt" ? "/termos" : "/terms",
    "/privacidade": locale === "pt" ? "/privacidade" : "/privacy",
    "/privacy": locale === "pt" ? "/privacidade" : "/privacy",
    "/sobre": locale === "pt" ? "/sobre" : "/about",
    "/about": locale === "pt" ? "/sobre" : "/about",
    "/reembolso": locale === "pt" ? "/reembolso" : "/refund",
    "/refund": locale === "pt" ? "/reembolso" : "/refund",
    "/contato": locale === "pt" ? "/contato" : "/contact",
    "/contact": locale === "pt" ? "/contato" : "/contact",
  };

  if (exactMap[normalized]) {
    return `/${locale}${exactMap[normalized]}${qs}`;
  }

  // Dynamic routes: /perfil/[username] or /profile/[username]
  const profileMatch = /^\/(?:perfil|profile)\/([^/]+)$/.exec(normalized);
  if (profileMatch) {
    const slug = locale === "pt" ? "perfil" : "profile";
    return `/${locale}/${slug}/${profileMatch[1]}${qs}`;
  }

  // Dynamic routes: /recipes/[id]/edit or /receitas/[id]/editar
  const recipeEditMatch = /^\/(?:recipes|receitas)\/([^/]+)\/(?:edit|editar)$/.exec(
    normalized
  );
  if (recipeEditMatch) {
    const prefix = locale === "pt" ? "receitas" : "recipes";
    const suffix = locale === "pt" ? "editar" : "edit";
    return `/${locale}/${prefix}/${recipeEditMatch[1]}/${suffix}${qs}`;
  }

  // Dynamic routes: /recipes/[id] or /receitas/[id]
  const recipeMatch = /^\/(?:recipes|receitas)\/([^/]+)$/.exec(normalized);
  if (recipeMatch) {
    const prefix = locale === "pt" ? "receitas" : "recipes";
    return `/${locale}/${prefix}/${recipeMatch[1]}${qs}`;
  }

  return `/${locale}${normalized}${qs}`;
}

/**
 * Resolves any localized or legacy external pathname into its canonical internal
 * path (e.g. `/en/explore` -> `/explorar`, `/pt/receitas/abc` -> `/recipes/abc`).
 */
export function resolveInternalPath(externalPath: string): string {
  const [pathnamePart] = externalPath.split("?");
  let raw = pathnamePart || "/";
  if (!raw.startsWith("/")) raw = `/${raw}`;

  // Strip locale prefix if present
  const localePrefixMatch = /^\/(pt|en)(?:\/(.*))?$/.exec(raw);
  if (localePrefixMatch) {
    raw = localePrefixMatch[2] ? `/${localePrefixMatch[2]}` : "/";
  }

  if (raw === "/") return "/";

  const staticToInternal: Record<string, string> = {
    "/explorar": "/explorar",
    "/explore": "/explorar",
    "/login": "/login",
    "/cadastro": "/cadastro",
    "/signup": "/cadastro",
    "/confirmar-cadastro": "/confirmar-cadastro",
    "/confirm-signup": "/confirmar-cadastro",
    "/esqueci-senha": "/esqueci-senha",
    "/forgot-password": "/esqueci-senha",
    "/redefinir-senha": "/redefinir-senha",
    "/reset-password": "/redefinir-senha",
    "/conta": "/conta",
    "/account": "/conta",
    "/insumos": "/insumos",
    "/ingredients": "/insumos",
    "/planejador": "/planejador",
    "/planner": "/planejador",
    "/importar": "/importar",
    "/import": "/importar",
    "/planos": "/planos",
    "/pricing": "/planos",
    "/recipes/new": "/recipes/new",
    "/receitas/nova": "/recipes/new",
    "/termos": "/termos",
    "/terms": "/termos",
    "/privacidade": "/privacidade",
    "/privacy": "/privacidade",
    "/sobre": "/sobre",
    "/about": "/sobre",
    "/reembolso": "/reembolso",
    "/refund": "/reembolso",
    "/contato": "/contato",
    "/contact": "/contato",
  };

  if (staticToInternal[raw]) {
    return staticToInternal[raw];
  }

  const profileMatch = /^\/(?:perfil|profile)\/([^/]+)$/.exec(raw);
  if (profileMatch) return `/perfil/${profileMatch[1]}`;

  const recipeEditMatch = /^\/(?:recipes|receitas)\/([^/]+)\/(?:edit|editar)$/.exec(
    raw
  );
  if (recipeEditMatch) return `/recipes/${recipeEditMatch[1]}/edit`;

  const recipeMatch = /^\/(?:recipes|receitas)\/([^/]+)$/.exec(raw);
  if (recipeMatch) return `/recipes/${recipeMatch[1]}`;

  return raw;
}

/**
 * Generates alternate hreflang URLs for Next.js Metadata API.
 */
export function buildHreflangAlternates(internalPath: string): {
  languages: Record<string, string>;
} {
  return {
    languages: {
      "pt-BR": buildLocalizedPath("pt", internalPath),
      pt: buildLocalizedPath("pt", internalPath),
      en: buildLocalizedPath("en", internalPath),
      "x-default": buildLocalizedPath("en", internalPath),
    },
  };
}
