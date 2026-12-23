import assert from "node:assert/strict";
import { computeFormulaSummary, formatGrams, formatPct } from "../formula";
import {
  extractRecipeFromJsonLdHtml,
  formatIsoDuration,
} from "../recipe-import/jsonld";
import { isPathAllowedByRobotsTxt } from "../recipe-import/robots";
import {
  isBlockedHostname,
  isBlockedIpAddress,
  validateHttpUrl,
} from "../recipe-import/url-safety";

function runBaselineHydrationCheck() {
  const summary = computeFormulaSummary([
    {
      name: "Farinha de trigo",
      weightGrams: 500,
      isBaseFlour: true,
      ingredientType: "flour",
      hydrationContributionPct: 0,
    },
    {
      name: "Água",
      weightGrams: 150,
      isBaseFlour: false,
      ingredientType: "liquid",
      hydrationContributionPct: 100,
    },
    {
      name: "Leite",
      weightGrams: 200,
      isBaseFlour: false,
      ingredientType: "dairy",
      hydrationContributionPct: 87,
    },
    {
      name: "Sal",
      weightGrams: 10,
      isBaseFlour: false,
      ingredientType: "salt",
      hydrationContributionPct: 0,
    },
    {
      name: "Levain",
      weightGrams: 100,
      isBaseFlour: false,
      ingredientType: "preferment",
      isPreferment: true,
      prefermentHydrationPct: 100,
    },
  ]);

  assert.equal(formatPct(summary.totalHydrationPct, "pt-BR"), "68,0%");
  assert.equal(formatGrams(summary.totalFlourGrams, { locale: "pt-BR" }), "550 g");
  assert.equal(formatPct(summary.saltTotalFlourPct, "pt-BR"), "1,8%");
  assert.equal(formatGrams(summary.totalWeightGrams, { locale: "pt-BR" }), "960 g");
}

function runSsrfSafetyTests() {
  // Blocked schemes
  assert.equal(validateHttpUrl("file:///etc/passwd"), null);
  assert.equal(validateHttpUrl("ftp://example.com/recipe"), null);
  assert.equal(validateHttpUrl("javascript:alert(1)"), null);
  assert.ok(validateHttpUrl("https://example.com/receita"));

  // Blocked hostnames
  assert.equal(isBlockedHostname("localhost"), true);
  assert.equal(isBlockedHostname("sub.localhost"), true);
  assert.equal(isBlockedHostname("printer.local"), true);
  assert.equal(isBlockedHostname("metadata.google.internal"), true);
  assert.equal(isBlockedHostname("example.com"), false);

  // Blocked IPv4 & IPv6 private/internal/metadata addresses
  assert.equal(isBlockedIpAddress("127.0.0.1"), true);
  assert.equal(isBlockedIpAddress("10.0.0.5"), true);
  assert.equal(isBlockedIpAddress("172.16.0.1"), true);
  assert.equal(isBlockedIpAddress("192.168.1.10"), true);
  assert.equal(isBlockedIpAddress("169.254.169.254"), true);
  assert.equal(isBlockedIpAddress("0.0.0.0"), true);
  assert.equal(isBlockedIpAddress("::1"), true);
  assert.equal(isBlockedIpAddress("fe80::1"), true);
  assert.equal(isBlockedIpAddress("fc00::1"), true);
  assert.equal(isBlockedIpAddress("::ffff:127.0.0.1"), true);
  assert.equal(isBlockedIpAddress("::ffff:7f00:1"), true);

  // Public IPv4 allowed
  assert.equal(isBlockedIpAddress("93.184.216.34"), false);
}

function runRobotsTxtTests() {
  const robots = `
User-agent: *
Disallow: /private/
Allow: /private/public-recipe
Disallow: /admin

User-agent: FornoLabImporter
Disallow: /no-bots/
`;

  // Specific group overrides wildcard group
  assert.equal(isPathAllowedByRobotsTxt(robots, "/no-bots/bread"), false);
  assert.equal(isPathAllowedByRobotsTxt(robots, "/private/secret"), true);

  // Wildcard rules when no specific group matches
  assert.equal(isPathAllowedByRobotsTxt(robots, "/private/secret", "OtherBot"), false);
  assert.equal(
    isPathAllowedByRobotsTxt(robots, "/private/public-recipe", "OtherBot"),
    true
  );
  assert.equal(isPathAllowedByRobotsTxt(robots, "/recipes/sourdough", "OtherBot"), true);
}

function runJsonLdExtractionTests() {
  assert.equal(formatIsoDuration("PT40M"), "40 min");
  assert.equal(formatIsoDuration("PT1H30M"), "1 h 30 min");
  assert.equal(formatIsoDuration("P1DT2H"), "1 d 2 h");
  assert.equal(formatIsoDuration("invalid"), null);

  const htmlWithGraph = `<!doctype html>
<html>
  <head>
    <link rel="canonical" href="https://padaria.example/pao-campagne" />
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "WebPage", "name": "Ignored" },
          {
            "@type": ["Recipe", "NewsArticle"],
            "name": "Pão Campagne",
            "author": { "@type": "Person", "name": "Maria Padeira" },
            "recipeYield": "2 pães",
            "prepTime": "PT25M",
            "cookTime": "PT40M",
            "image": "https://padaria.example/foto-terceiro.jpg",
            "recipeIngredient": [
              "500 g de farinha de trigo",
              "350 g de água",
              "10 g de sal",
              "um punhado de carinho"
            ],
            "recipeInstructions": [
              {
                "@type": "HowToSection",
                "name": "Preparo",
                "itemListElement": [
                  { "@type": "HowToStep", "text": "Misture os ingredientes." },
                  { "@type": "HowToStep", "text": "Asse a 240 °C por 40 minutos." }
                ]
              }
            ]
          }
        ]
      }
    </script>
  </head>
  <body><h1>Não raspar HTML visual</h1></body>
</html>`;

  const draft = extractRecipeFromJsonLdHtml(htmlWithGraph, {
    finalUrl: "https://padaria.example/pao-campagne?ref=share",
    plan: "PRO",
    fallbackLocale: "pt",
  });

  assert.ok(draft !== null);
  assert.equal(draft.source, "url");
  assert.equal(draft.title, "Pão Campagne");
  assert.equal(draft.sourceAuthor, "Maria Padeira");
  assert.equal(draft.sourceUrl, "https://padaria.example/pao-campagne?ref=share");
  assert.equal(draft.yieldUnits, 2);
  assert.equal(draft.times.prep, "25 min");
  assert.equal(draft.times.cook, "40 min");
  assert.equal(draft.ingredients.length, 3);
  assert.equal(draft.ingredients[0].weightGrams, 500);
  assert.equal(draft.ingredients[0].isBaseFlour, true);
  assert.equal(draft.unparsedLines.length, 1);
  assert.equal(draft.unparsedLines[0].originalLine, "um punhado de carinho");
  assert.ok(draft.instructions.includes("Preparo:"));
  assert.ok(draft.instructions.includes("Asse a 240 °C por 40 minutos."));

  // Ensure image URL was NEVER copied anywhere into the draft
  assert.equal(JSON.stringify(draft).includes("foto-terceiro.jpg"), false);

  // Unquoted HTML5 minified type attribute + nested HowToDirection (e.g. Panelinha)
  const unquotedHtml = `<!doctype html>
<html>
  <head>
    <script id=js_recipe_schema type=application/ld+json>{"@context":"https://schema.org/","@type":"Recipe","name":"Salpicão de frango","author":{"@type":"Organization","name":"Panelinha"},"image":[{"@type":"ImageObject","url":"https://i.panelinha.com.br/photo.webp"}],"recipeIngredient":["2 xícaras de farinha de trigo"],"recipeInstructions":[{"@type":"HowToSection","name":"para o frango","itemListElement":[{"@type":"HowToStep","itemListElement":{"@type":"HowToDirection","text":"Preaqueça o forno a 200 ºC."}}]}]}</script>
  </head>
</html>`;
  const unquotedDraft = extractRecipeFromJsonLdHtml(unquotedHtml, {
    finalUrl: "https://panelinha.com.br/receita/salpicao",
    plan: "PRO",
    fallbackLocale: "pt",
  });
  assert.ok(unquotedDraft !== null);
  assert.equal(unquotedDraft.title, "Salpicão de frango");
  assert.equal(unquotedDraft.sourceAuthor, "Panelinha");
  assert.equal(unquotedDraft.ingredients.length, 1);
  assert.equal(unquotedDraft.ingredients[0].weightGrams, 240);
  assert.ok(unquotedDraft.instructions.includes("para o frango:"));
  assert.ok(unquotedDraft.instructions.includes("Preaqueça o forno a 200 ºC."));
  assert.equal(JSON.stringify(unquotedDraft).includes("photo.webp"), false);

  // Whitespace around '=' and charset parameter in quoted type attribute
  const spacedCharsetHtml = `<html><head><script type = 'application/ld+json; charset=utf-8'>{"@type":"Recipe","name":"Brioche","recipeIngredient":["500 g de farinha de trigo"],"recipeInstructions":"Sove bem."}</script></head></html>`;
  const spacedDraft = extractRecipeFromJsonLdHtml(spacedCharsetHtml, {
    finalUrl: "https://example.com/brioche",
    plan: "PRO",
    fallbackLocale: "pt",
  });
  assert.ok(spacedDraft !== null);
  assert.equal(spacedDraft.title, "Brioche");

  // Page without JSON-LD MUST return null (never scrapes visual HTML)
  const htmlWithoutJsonLd = `<html><body><h1>Bolo</h1><ul><li>2 ovos</li></ul></body></html>`;
  assert.equal(
    extractRecipeFromJsonLdHtml(htmlWithoutJsonLd, {
      finalUrl: "https://example.com/bolo",
    }),
    null
  );
}

runBaselineHydrationCheck();
runSsrfSafetyTests();
runRobotsTxtTests();
runJsonLdExtractionTests();

console.log("All URL import, SSRF, robots.txt and JSON-LD tests passed!");
