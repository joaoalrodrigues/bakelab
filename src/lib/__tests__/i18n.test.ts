import assert from "node:assert/strict";
import {
  buildHreflangAlternates,
  buildLocalizedPath,
  detectLocaleFromAcceptLanguage,
  resolveInternalPath,
} from "../../i18n/routing";
import {
  expandCategoryFilterValues,
  findMatchingCategoryValues,
  normalizeCategoryKey,
} from "../categories";
import { detectRecipeContentLocale } from "../language-detect";
import {
  expandIngredientSearchTerms,
  getIngredientSearchSpec,
  matchesIngredientSearchSpec,
  matchesIngredientSearchTerms,
} from "../ingredient-defaults";
import {
  formatEditableNumber,
  formatLocalizedCurrency,
  formatLocalizedTempC,
  parseLocaleNumber,
} from "../locale-format";
import { formatCurrency, formatGrams, formatPct, formatYieldUnits } from "../formula";
import { formatPlanPrice } from "../pricing-plans";
import {
  buildBetaInviteUrl,
  buildPasswordResetUrl,
  buildSignupConfirmationUrl,
} from "../email";

function run() {
  // 1. Accept-Language detection
  assert.equal(detectLocaleFromAcceptLanguage("pt-BR,pt;q=0.9,en;q=0.8"), "pt");
  assert.equal(detectLocaleFromAcceptLanguage("pt-PT"), "pt");
  assert.equal(detectLocaleFromAcceptLanguage("en-US,en;q=0.9"), "en");
  assert.equal(detectLocaleFromAcceptLanguage("sv-SE,sv;q=0.9"), "en");
  assert.equal(detectLocaleFromAcceptLanguage("fr-FR;q=0.9,pt-BR;q=0.8"), "pt");
  assert.equal(detectLocaleFromAcceptLanguage("de-DE,de;q=0.9"), "en");
  assert.equal(detectLocaleFromAcceptLanguage(null), "en");

  // 2. Translated slug routing
  assert.equal(buildLocalizedPath("pt", "/"), "/pt");
  assert.equal(buildLocalizedPath("en", "/"), "/en");
  assert.equal(buildLocalizedPath("pt", "/explorar?q=levain"), "/pt/explorar?q=levain");
  assert.equal(buildLocalizedPath("en", "/explorar?q=levain"), "/en/explore?q=levain");
  assert.equal(buildLocalizedPath("pt", "/recipes/abc123?v=2"), "/pt/receitas/abc123?v=2");
  assert.equal(buildLocalizedPath("en", "/recipes/abc123?v=2"), "/en/recipes/abc123?v=2");
  assert.equal(buildLocalizedPath("pt", "/recipes/abc123/edit"), "/pt/receitas/abc123/editar");
  assert.equal(buildLocalizedPath("en", "/recipes/abc123/edit"), "/en/recipes/abc123/edit");
  assert.equal(buildLocalizedPath("pt", "/recipes/new"), "/pt/receitas/nova");
  assert.equal(buildLocalizedPath("en", "/recipes/new"), "/en/recipes/new");
  assert.equal(buildLocalizedPath("pt", "/perfil/clara"), "/pt/perfil/clara");
  assert.equal(buildLocalizedPath("en", "/perfil/clara"), "/en/profile/clara");
  assert.equal(buildLocalizedPath("en", "/conta"), "/en/account");
  assert.equal(buildLocalizedPath("pt", "/insumos"), "/pt/insumos");
  assert.equal(buildLocalizedPath("en", "/insumos"), "/en/ingredients");
  assert.equal(buildLocalizedPath("pt", "/planejador"), "/pt/planejador");
  assert.equal(buildLocalizedPath("en", "/planejador"), "/en/planner");
  assert.equal(buildLocalizedPath("pt", "/planner"), "/pt/planejador");
  assert.equal(buildLocalizedPath("pt", "/importar"), "/pt/importar");
  assert.equal(buildLocalizedPath("en", "/importar"), "/en/import");
  assert.equal(buildLocalizedPath("pt", "/import"), "/pt/importar");
  assert.equal(buildLocalizedPath("en", "/cadastro"), "/en/signup");
  assert.equal(buildLocalizedPath("en", "/confirmar-cadastro?token=xyz"), "/en/confirm-signup?token=xyz");
  assert.equal(buildLocalizedPath("en", "/esqueci-senha"), "/en/forgot-password");
  assert.equal(buildLocalizedPath("en", "/redefinir-senha?token=xyz"), "/en/reset-password?token=xyz");
  assert.equal(buildLocalizedPath("en", "/termos"), "/en/terms");
  assert.equal(buildLocalizedPath("en", "/privacidade"), "/en/privacy");
  // Trailing slash stripped
  assert.equal(buildLocalizedPath("pt", "/explorar/"), "/pt/explorar");

  assert.equal(resolveInternalPath("/en/explore"), "/explorar");
  assert.equal(resolveInternalPath("/pt/receitas/abc123"), "/recipes/abc123");
  assert.equal(resolveInternalPath("/pt/receitas/abc123/editar"), "/recipes/abc123/edit");
  assert.equal(resolveInternalPath("/en/profile/clara"), "/perfil/clara");
  assert.equal(resolveInternalPath("/en/recipes/new"), "/recipes/new");
  assert.equal(resolveInternalPath("/en/planner"), "/planejador");
  assert.equal(resolveInternalPath("/pt/planejador"), "/planejador");
  assert.equal(resolveInternalPath("/en/import"), "/importar");
  assert.equal(resolveInternalPath("/pt/importar"), "/importar");

  const hreflang = buildHreflangAlternates("/explorar");
  assert.equal(hreflang.languages["pt-BR"], "/pt/explorar");
  assert.equal(hreflang.languages.en, "/en/explore");

  // 3. Category keys
  assert.equal(normalizeCategoryKey("Fermentação Natural"), "sourdough");
  assert.equal(normalizeCategoryKey("Sourdough"), "sourdough");
  assert.equal(normalizeCategoryKey("Pães"), "breads");
  assert.equal(normalizeCategoryKey("Breads"), "breads");
  assert.equal(normalizeCategoryKey("Bolos & Tortas"), "cakes_tarts");
  assert.ok(expandCategoryFilterValues("sourdough").includes("Fermentação Natural"));
  assert.ok(findMatchingCategoryValues("sourdough").includes("sourdough"));
  assert.ok(findMatchingCategoryValues("fermentacao").includes("sourdough"));

  // 4. Content language detection
  assert.equal(
    detectRecipeContentLocale({
      title: "Pão Campagne Rústico (Levain)",
      instructions: "Misture as farinhas com a água morna e deixe descansar.",
      ingredientNames: ["Farinha de Trigo", "Água Filtrada", "Sal Marinho"],
    }),
    "pt"
  );
  assert.equal(
    detectRecipeContentLocale({
      title: "Country Sourdough Boule",
      instructions: "Mix the bread flour and water, autolyse for 45 minutes, fold and bake.",
      ingredientNames: ["Bread flour", "Water", "Salt", "Levain"],
    }),
    "en"
  );

  // 5. Cross-language ingredient search
  const butterTerms = expandIngredientSearchTerms("butter");
  assert.ok(matchesIngredientSearchTerms("Manteiga Extra Sem Sal", butterTerms));
  const manteigaTerms = expandIngredientSearchTerms("manteiga");
  assert.ok(matchesIngredientSearchTerms("Unsalted Butter", manteigaTerms));
  const flourTerms = expandIngredientSearchTerms("wheat flour");
  assert.ok(matchesIngredientSearchTerms("Farinha de Trigo T65", flourTerms));
  const yeastTerms = expandIngredientSearchTerms("instant dry yeast");
  assert.ok(matchesIngredientSearchTerms("Fermento Biológico Seco", yeastTerms));

  // 5b. P1.6: Symmetrical milk/leite search with explicit compound rules
  const leiteSpec = getIngredientSearchSpec("leite");
  const milkSpec = getIngredientSearchSpec("milk");
  assert.deepEqual([...leiteSpec.terms].sort(), [...milkSpec.terms].sort());
  assert.deepEqual(
    [...leiteSpec.excludeTerms].sort(),
    [...milkSpec.excludeTerms].sort()
  );

  for (const spec of [leiteSpec, milkSpec]) {
    assert.ok(matchesIngredientSearchSpec("Leite integral", spec));
    assert.ok(matchesIngredientSearchSpec("Whole milk", spec));
    assert.ok(matchesIngredientSearchSpec("Pão de leite", spec));
    assert.ok(matchesIngredientSearchSpec("Milk bread", spec));

    // Excluded compounds must NOT match plain leite/milk
    assert.equal(matchesIngredientSearchSpec("Leite condensado", spec), false);
    assert.equal(matchesIngredientSearchSpec("Condensed milk", spec), false);
    assert.equal(matchesIngredientSearchSpec("Leitelho", spec), false);
    assert.equal(matchesIngredientSearchSpec("Buttermilk", spec), false);
    assert.equal(matchesIngredientSearchSpec("Leite vegetal", spec), false);
    assert.equal(matchesIngredientSearchSpec("Plant milk", spec), false);
    assert.equal(matchesIngredientSearchSpec("Leite de aveia", spec), false);
    assert.equal(matchesIngredientSearchSpec("Oat milk", spec), false);
    assert.equal(matchesIngredientSearchSpec("Leite de amêndoas", spec), false);
    assert.equal(matchesIngredientSearchSpec("Almond milk", spec), false);
    assert.equal(matchesIngredientSearchSpec("Leite de coco", spec), false);
    assert.equal(matchesIngredientSearchSpec("Coconut milk", spec), false);
    assert.equal(matchesIngredientSearchSpec("Creme de leite", spec), false);
    assert.equal(matchesIngredientSearchSpec("Chocolate ao leite", spec), false);
  }

  // Compound queries match their own bilingual equivalents symmetrically
  const condensedPt = getIngredientSearchSpec("leite condensado");
  const condensedEn = getIngredientSearchSpec("condensed milk");
  assert.ok(matchesIngredientSearchSpec("Condensed milk", condensedPt));
  assert.ok(matchesIngredientSearchSpec("Leite condensado", condensedEn));
  assert.equal(matchesIngredientSearchSpec("Leite integral", condensedPt), false);

  const buttermilkPt = getIngredientSearchSpec("leitelho");
  const buttermilkEn = getIngredientSearchSpec("buttermilk");
  assert.ok(matchesIngredientSearchSpec("Buttermilk", buttermilkPt));
  assert.ok(matchesIngredientSearchSpec("Leitelho", buttermilkEn));
  assert.ok(matchesIngredientSearchSpec("Soro de leite", buttermilkEn));
  assert.equal(matchesIngredientSearchSpec("Leite integral", buttermilkEn), false);

  const plantPt = getIngredientSearchSpec("leite vegetal");
  const plantEn = getIngredientSearchSpec("plant milk");
  assert.ok(matchesIngredientSearchSpec("Oat milk", plantPt));
  assert.ok(matchesIngredientSearchSpec("Leite de amêndoas", plantEn));
  assert.ok(matchesIngredientSearchSpec("Soy milk", plantPt));
  assert.equal(matchesIngredientSearchSpec("Whole milk", plantPt), false);

  const coconutPt = getIngredientSearchSpec("leite de coco");
  assert.ok(matchesIngredientSearchSpec("Coconut milk", coconutPt));
  assert.equal(matchesIngredientSearchSpec("Leite integral", coconutPt), false);

  // Recipe containing both plain milk and cream still matches per ingredient
  const briocheIngredients = ["Leite integral", "Creme de leite"];
  assert.ok(
    briocheIngredients.some((name) => matchesIngredientSearchSpec(name, leiteSpec))
  );
  assert.ok(
    briocheIngredients.some((name) => matchesIngredientSearchSpec(name, milkSpec))
  );

  // 6. Locale-aware number parsing & formatting
  assert.equal(parseLocaleNumber("68,5", "pt"), 68.5);
  assert.equal(parseLocaleNumber("1.250,5", "pt"), 1250.5);
  assert.equal(parseLocaleNumber("1.250", "pt"), 1250);
  assert.equal(parseLocaleNumber("68.5", "en"), 68.5);
  assert.equal(parseLocaleNumber("1,250.5", "en"), 1250.5);
  assert.equal(parseLocaleNumber("1,250", "en"), 1250);
  assert.equal(parseLocaleNumber("", "pt"), null);

  assert.equal(formatEditableNumber(68.5, "pt"), "68,5");
  assert.equal(formatEditableNumber(68.5, "en"), "68.5");

  assert.equal(formatPct(68, "pt-BR"), "68,0%");
  assert.equal(formatPct(68, "en-US"), "68.0%");
  assert.equal(formatGrams(1250, { preferKg: false, locale: "pt-BR" }), "1.250 g");
  assert.equal(formatGrams(1250, { preferKg: false, locale: "en-US" }), "1,250 g");
  assert.equal(formatLocalizedTempC(24.5, "pt"), "24,5°C");
  assert.equal(formatLocalizedTempC(24.5, "en"), "24.5°C");
  assert.equal(formatYieldUnits(1, "pt-BR"), "1 unidade");
  assert.equal(formatYieldUnits(2, "pt-BR"), "2 unidades");
  assert.equal(formatYieldUnits(1, "en-US"), "1 unit");
  assert.equal(formatYieldUnits(2, "en-US"), "2 units");

  // 7. P2.13: Centralized currency formatting (SEK, BRL, EUR, USD in pt & en)
  // No glued "SEK42.50", no NBSP/wide monospace gaps ("R$  0,00"), prices unchanged
  const zeroBrlPt = formatLocalizedCurrency(0, "BRL", "pt");
  assert.equal(zeroBrlPt.includes("\u00A0"), false);
  assert.equal(zeroBrlPt.includes("\u202F"), false);
  assert.ok(zeroBrlPt.includes("0,00"));
  assert.equal(zeroBrlPt, formatCurrency(0, "BRL", "pt-BR"));

  for (const currency of ["SEK", "BRL", "EUR", "USD"] as const) {
    for (const loc of ["pt", "en"] as const) {
      const sample = formatLocalizedCurrency(42.5, currency, loc);
      assert.equal(sample.includes("\u00A0"), false, `${currency}/${loc} had NBSP`);
      assert.equal(sample.includes("\u202F"), false, `${currency}/${loc} had NNBSP`);
      assert.equal(
        /^SEK\d/.test(sample),
        false,
        `${currency}/${loc} glued prefix without space: ${sample}`
      );
      assert.equal(
        sample,
        formatCurrency(42.5, currency, loc === "pt" ? "pt-BR" : "en-US")
      );
    }
  }
  assert.equal(formatLocalizedCurrency(42.5, "SEK", "en"), "SEK 42.50");
  assert.equal(formatLocalizedCurrency(42.5, "SEK", "pt"), "SEK 42,50");
  assert.equal(formatLocalizedCurrency(42.5, "USD", "en"), "$42.50");
  assert.equal(formatLocalizedCurrency(16.6, "SEK", "pt"), "SEK 16,60");
  assert.equal(formatLocalizedCurrency(1.5, "SEK", "pt"), "SEK 1,50");

  // Plan pricing preserves exact amounts and integer/decimal rounding
  const brlPlan = formatPlanPrice(29, "BRL");
  assert.equal(brlPlan.includes("\u00A0"), false);
  assert.equal(brlPlan, "R$ 29");
  const eurPlan = formatPlanPrice(5.9, "EUR");
  assert.equal(eurPlan.includes("\u00A0"), false);
  assert.equal(eurPlan, "€5.90");

  // Currency formatting respects route locale without converting value
  const ptBrl = formatLocalizedCurrency(42.5, "BRL", "pt");
  const enBrl = formatLocalizedCurrency(42.5, "BRL", "en");
  assert.ok(ptBrl.includes("42,50"));
  assert.ok(enBrl.includes("42.50"));

  // 7. Localized email URLs
  assert.equal(
    buildPasswordResetUrl("https://fornolab.app", "tok123", "en"),
    "https://fornolab.app/en/reset-password?token=tok123"
  );
  assert.equal(
    buildPasswordResetUrl("https://fornolab.app", "tok123", "pt"),
    "https://fornolab.app/pt/redefinir-senha?token=tok123"
  );
  assert.equal(
    buildSignupConfirmationUrl("https://fornolab.app", "tok456", "en"),
    "https://fornolab.app/en/confirm-signup?token=tok456"
  );
  assert.equal(
    buildBetaInviteUrl("https://fornolab.app", { locale: "en", inviteCode: "BETA1" }),
    "https://fornolab.app/en/signup?invite=BETA1"
  );
  assert.equal(
    buildBetaInviteUrl("https://fornolab.app", { locale: "pt", inviteCode: "BETA1" }),
    "https://fornolab.app/pt/cadastro?invite=BETA1"
  );

  console.log("i18n.test.ts: ALL PASSED");
}

run();
