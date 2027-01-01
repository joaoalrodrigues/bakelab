import assert from "node:assert/strict";
import {
  DEFAULT_CANONICAL_SITE_URL,
  getCanonicalSiteUrl,
  getStaticSitemapEntries,
  isPublicSitemapPath,
  PRIVATE_ROBOTS_DISALLOW,
} from "../seo";

function run() {
  // 1. Canonical site URL normalization
  const prevAppUrl = process.env.APP_URL;
  const prevPublicUrl = process.env.NEXT_PUBLIC_APP_URL;
  try {
    delete process.env.APP_URL;
    delete process.env.NEXT_PUBLIC_APP_URL;
    assert.equal(getCanonicalSiteUrl(), DEFAULT_CANONICAL_SITE_URL);

    process.env.APP_URL = "https://www.fornolab.app/";
    assert.equal(getCanonicalSiteUrl(), "https://www.fornolab.app");
  } finally {
    if (prevAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = prevAppUrl;
    if (prevPublicUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = prevPublicUrl;
  }

  // 2. Public pages in both PT and EN are allowed by robots disallow rules
  for (const pubPath of [
    "/pt",
    "/en",
    "/pt/explorar",
    "/en/explore",
    "/pt/planos",
    "/en/pricing",
    "/pt/receitas/abc123",
    "/en/recipes/abc123",
    "/pt/perfil/padeiro",
    "/en/profile/padeiro",
  ]) {
    assert.equal(
      isPublicSitemapPath(pubPath),
      true,
      `Expected public path to stay allowed: ${pubPath}`
    );
  }

  // 3. Private and auth routes are disallowed in both PT and EN
  for (const privPath of [
    "/api/export/backup",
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
    "/pt/receitas/abc123/editar",
    "/en/recipes/abc123/edit",
    "/pt/login",
    "/en/login",
    "/pt/cadastro",
    "/en/signup",
  ]) {
    assert.equal(
      isPublicSitemapPath(privPath),
      false,
      `Expected private path to be disallowed: ${privPath}`
    );
  }

  // 4. Static sitemap entries only expose public URLs on canonical domain
  const entries = getStaticSitemapEntries("https://www.fornolab.app");
  assert.ok(entries.length >= 16);
  for (const entry of entries) {
    assert.ok(entry.url.startsWith("https://www.fornolab.app/"));
    const pathname = new URL(entry.url).pathname;
    assert.equal(
      isPublicSitemapPath(pathname),
      true,
      `Sitemap leaked disallowed route: ${pathname}`
    );
    assert.ok(entry.alternates.languages.pt.startsWith("https://www.fornolab.app/pt"));
    assert.ok(entry.alternates.languages.en.startsWith("https://www.fornolab.app/en"));
  }

  assert.ok(PRIVATE_ROBOTS_DISALLOW.includes("/api/"));
  console.log("seo.test.ts: ALL PASSED");
}

run();
