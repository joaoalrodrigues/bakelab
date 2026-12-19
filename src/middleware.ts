import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import {
  buildLocalizedPath,
  detectLocaleFromAcceptLanguage,
  isAppLocale,
  LOCALE_COOKIE_NAME,
  routing,
  type AppLocale,
} from "./i18n/routing";

const handleI18nRouting = createMiddleware(routing);

function resolvePreferredLocale(request: NextRequest): AppLocale {
  const cookieLocale = request.cookies.get(LOCALE_COOKIE_NAME)?.value;
  if (isAppLocale(cookieLocale)) {
    return cookieLocale;
  }
  return detectLocaleFromAcceptLanguage(
    request.headers.get("accept-language")
  );
}

/**
 * Checks if a path is an unprefixed legacy URL or a prefixed URL using the
 * other locale's translated slug (e.g., `/recipes/123`, `/explorar`,
 * `/en/explorar`, `/pt/recipes/123`).
 */
export default function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Skip internal Next.js routes, APIs, and static assets
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/_vercel") ||
    /\.[^/]+$/.test(pathname)
  ) {
    return NextResponse.next();
  }

  const localePrefixMatch = /^\/(pt|en)(?:\/(.*))?$/.exec(pathname);

  if (localePrefixMatch) {
    const locale = localePrefixMatch[1] as AppLocale;
    const rest = localePrefixMatch[2] ? `/${localePrefixMatch[2]}` : "/";
    const canonicalForLocale = buildLocalizedPath(locale, rest);
    const currentFull = pathname;

    // Redirect cross-locale slug mismatch (e.g. /en/explorar -> /en/explore, /pt/recipes/abc -> /pt/receitas/abc)
    if (canonicalForLocale !== currentFull) {
      const targetUrl = new URL(`${canonicalForLocale}${search}`, request.url);
      return NextResponse.redirect(targetUrl, 307);
    }

    return handleI18nRouting(request);
  }

  // Unprefixed path (root `/` or legacy shared link like `/explorar`, `/recipes/<id>`)
  const preferredLocale = resolvePreferredLocale(request);
  const localizedPath = buildLocalizedPath(preferredLocale, pathname);
  const targetUrl = new URL(`${localizedPath}${search}`, request.url);

  const response = NextResponse.redirect(targetUrl, 307);
  // Preserve/don't overwrite cookie if already set; only leave browser detection dynamic on first visit
  return response;
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
