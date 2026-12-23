"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { toStoredCategory } from "@/lib/categories";
import {
  isProPlan,
  normalizeIngredientType,
  type IngredientType,
} from "@/lib/constants";
import { normalizeGroupName, normalizeIngredientName } from "@/lib/formula";
import { detectRecipeContentLocale } from "@/lib/language-detect";
import { formatShortDate } from "@/lib/locale-format";
import { prisma } from "@/lib/prisma";
import {
  validateBackupJson,
  type ValidatedBackupRecipe,
} from "@/lib/recipe-import/backup-validator";
import { extractRecipeFromJsonLdHtml } from "@/lib/recipe-import/jsonld";
import { parseRecipeText } from "@/lib/recipe-import/parser";
import {
  checkAndRecordUrlFetchRateLimit,
  getUserImportQuota,
} from "@/lib/recipe-import/quota";
import { checkRobotsTxtAllowsUrl } from "@/lib/recipe-import/robots";
import {
  assertSafePublicUrl,
  safeFetchPublicText,
} from "@/lib/recipe-import/url-safety";
import type {
  ImportQuotaStatus,
  ImportSource,
  ParsedImportDraft,
} from "@/lib/recipe-import/types";
import { isAppLocale, type AppLocale } from "@/i18n/routing";

interface ImportActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

function tErr(locale: AppLocale, pt: string, en: string): string {
  return locale === "en" ? en : pt;
}

function sanitizeOptionalUrl(raw?: string | null): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  if (trimmed.length > 2000) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function getImportQuotaAction(): Promise<
  ImportActionResult<ImportQuotaStatus>
> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "Unauthorized" };
  }
  try {
    const quota = await getUserImportQuota(user.id, user.plan);
    return { ok: true, data: quota };
  } catch {
    return { ok: false, error: "Failed to load quota" };
  }
}

export async function parseRecipeTextAction(payload: {
  rawText: string;
  locale: AppLocale;
  intendedSourceUrl?: string | null;
}): Promise<ImportActionResult<ParsedImportDraft>> {
  const user = await getCurrentUser();
  const locale: AppLocale = isAppLocale(payload.locale)
    ? payload.locale
    : user?.locale ?? "pt";

  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para importar receitas.",
        "You must be signed in to import recipes."
      ),
    };
  }

  if (!isProPlan(user.plan)) {
    return {
      ok: false,
      error: tErr(
        locale,
        "A importação de receitas está disponível apenas no plano PRO.",
        "Recipe import is available exclusively on the PRO plan."
      ),
    };
  }

  const rawText = (payload.rawText ?? "").trim();
  if (rawText.length < 5) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Cole o texto completo da receita antes de analisar.",
        "Paste the full recipe text before analyzing."
      ),
    };
  }

  if (rawText.length > 40_000) {
    return {
      ok: false,
      error: tErr(
        locale,
        "O texto colado é grande demais (máximo 40.000 caracteres).",
        "The pasted text is too large (max 40,000 characters)."
      ),
    };
  }

  // Load user's PRO catalog if applicable so inference respects active plan
  const userCatalogMap = new Map<
    string,
    {
      ingredientType?: IngredientType | null;
      hydrationContributionPct?: number | null;
    }
  >();

  if (isProPlan(user.plan)) {
    const catalogRows = await prisma.userIngredientPrice.findMany({
      where: { userId: user.id },
      select: {
        normalizedName: true,
        ingredientType: true,
        hydrationContributionPct: true,
      },
    });
    for (const row of catalogRows) {
      userCatalogMap.set(row.normalizedName, {
        ingredientType: normalizeIngredientType(row.ingredientType),
        hydrationContributionPct: row.hydrationContributionPct ?? null,
      });
    }
  }

  const intendedUrl = sanitizeOptionalUrl(payload.intendedSourceUrl);

  const draft = parseRecipeText(rawText, {
    source: "text",
    sourceUrl: intendedUrl,
    sourceAuthor: null,
    fallbackLocale: locale,
    plan: user.plan,
    userCatalogMap,
  });

  return { ok: true, data: draft };
}

export type UrlFetchErrorCode =
  | "unauthenticated"
  | "invalid_url"
  | "blocked_private_address"
  | "robots_disallowed"
  | "rate_limited"
  | "timeout"
  | "response_too_large"
  | "too_many_redirects"
  | "http_blocked"
  | "no_structured_data"
  | "network_error";

export async function fetchRecipeFromUrlAction(payload: {
  url: string;
  locale: AppLocale;
}): Promise<
  | { ok: true; data: ParsedImportDraft }
  | { ok: false; code: UrlFetchErrorCode; error: string; intendedUrl: string }
> {
  const user = await getCurrentUser();
  const locale: AppLocale = isAppLocale(payload.locale)
    ? payload.locale
    : user?.locale ?? "pt";
  const rawUrl = (payload.url ?? "").trim();

  if (!user) {
    return {
      ok: false,
      code: "unauthenticated",
      intendedUrl: rawUrl,
      error: tErr(
        locale,
        "Você precisa estar autenticado para importar receitas por URL.",
        "You must be signed in to import recipes from a URL."
      ),
    };
  }

  if (!isProPlan(user.plan)) {
    return {
      ok: false,
      code: "unauthenticated",
      intendedUrl: rawUrl,
      error: tErr(
        locale,
        "A importação de receitas por URL está disponível apenas no plano PRO.",
        "URL recipe import is available exclusively on the PRO plan."
      ),
    };
  }

  // Validate URL format & block private/internal addresses BEFORE any outbound fetch
  const safetyCheck = await assertSafePublicUrl(rawUrl);
  if (!safetyCheck.ok) {
    if (safetyCheck.code === "blocked_private_address") {
      return {
        ok: false,
        code: "blocked_private_address",
        intendedUrl: rawUrl,
        error: tErr(
          locale,
          "Por segurança, endereços internos ou privados não podem ser buscados pelo servidor.",
          "For security reasons, internal or private addresses cannot be fetched by the server."
        ),
      };
    }
    return {
      ok: false,
      code: "invalid_url",
      intendedUrl: rawUrl,
      error: tErr(
        locale,
        "Informe uma URL pública válida iniciando com http:// ou https://.",
        "Enter a valid public URL starting with http:// or https://."
      ),
    };
  }

  const cleanUrl = safetyCheck.url.toString();

  // Check per-account hourly rate limit
  const rateCheck = await checkAndRecordUrlFetchRateLimit(user.id);
  if (!rateCheck.allowed) {
    return {
      ok: false,
      code: "rate_limited",
      intendedUrl: cleanUrl,
      error: tErr(
        locale,
        `Você atingiu o limite de ${rateCheck.limit} buscas por URL nesta hora. Aguarde um pouco ou cole o texto da receita.`,
        `You reached the limit of ${rateCheck.limit} URL fetches this hour. Please wait a bit or paste the recipe text instead.`
      ),
    };
  }

  // Respect robots.txt for the target path
  const allowedByRobots = await checkRobotsTxtAllowsUrl(cleanUrl);
  if (!allowedByRobots) {
    return {
      ok: false,
      code: "robots_disallowed",
      intendedUrl: cleanUrl,
      error: tErr(
        locale,
        "Este site restringe acesso automatizado a esta página (robots.txt). Você pode colar o texto da receita manualmente.",
        "This website restricts automated access to this page (robots.txt). You can paste the recipe text manually."
      ),
    };
  }

  const fetched = await safeFetchPublicText(cleanUrl);
  if (!fetched.ok) {
    const map: Record<typeof fetched.code, string> = {
      invalid_url: tErr(
        locale,
        "URL inválida ou não encontrada.",
        "Invalid or unreachable URL."
      ),
      blocked_private_address: tErr(
        locale,
        "Por segurança, bloqueamos um redirecionamento para endereço interno ou privado.",
        "For security reasons, we blocked a redirect to an internal or private address."
      ),
      too_many_redirects: tErr(
        locale,
        "O site fez redirecionamentos demais. Tente abrir a página no navegador e colar o texto.",
        "The site redirected too many times. Open the page in your browser and paste the text instead."
      ),
      timeout: tErr(
        locale,
        "O site demorou demais para responder. Cole o texto da receita para continuar.",
        "The website took too long to respond. Paste the recipe text to continue."
      ),
      response_too_large: tErr(
        locale,
        "A página é muito grande para análise automática. Cole o texto da receita para continuar.",
        "The page is too large for automatic parsing. Paste the recipe text to continue."
      ),
      http_blocked: tErr(
        locale,
        "A página bloqueou o acesso automático ou exige login. Cole o texto da receita para continuar.",
        "The page blocked automated access or requires sign-in. Paste the recipe text to continue."
      ),
      network_error: tErr(
        locale,
        "Não foi possível acessar a página informada. Verifique a URL ou cole o texto da receita.",
        "Could not reach the provided page. Check the URL or paste the recipe text instead."
      ),
    };

    return {
      ok: false,
      code: fetched.code,
      intendedUrl: fetched.finalUrl || cleanUrl,
      error: map[fetched.code],
    };
  }

  // Load user's PRO catalog if applicable so inference respects active plan
  const userCatalogMap = new Map<
    string,
    {
      ingredientType?: IngredientType | null;
      hydrationContributionPct?: number | null;
    }
  >();
  if (isProPlan(user.plan)) {
    const catalogRows = await prisma.userIngredientPrice.findMany({
      where: { userId: user.id },
      select: {
        normalizedName: true,
        ingredientType: true,
        hydrationContributionPct: true,
      },
    });
    for (const row of catalogRows) {
      userCatalogMap.set(row.normalizedName, {
        ingredientType: normalizeIngredientType(row.ingredientType),
        hydrationContributionPct: row.hydrationContributionPct ?? null,
      });
    }
  }

  const draft = extractRecipeFromJsonLdHtml(fetched.body, {
    finalUrl: fetched.finalUrl,
    fallbackLocale: locale,
    plan: user.plan,
    userCatalogMap,
  });

  if (!draft) {
    return {
      ok: false,
      code: "no_structured_data",
      intendedUrl: fetched.finalUrl,
      error: tErr(
        locale,
        "Esta página não possui dados estruturados de receita (schema.org/Recipe). Não fazemos raspagem visual — cole o texto da receita abaixo com a URL já registrada como fonte.",
        "This page has no structured recipe data (schema.org/Recipe). We don't scrape visual HTML — paste the recipe text below with the URL already saved as source."
      ),
    };
  }

  return { ok: true, data: draft };
}

export async function previewBackupImportAction(payload: {
  rawJson: string;
  locale: AppLocale;
}): Promise<
  ImportActionResult<{
    schemaVersion: number;
    isLegacyVersionless: boolean;
    exportedAt: string | null;
    recipes: ValidatedBackupRecipe[];
  }>
> {
  const user = await getCurrentUser();
  const locale: AppLocale = isAppLocale(payload.locale)
    ? payload.locale
    : user?.locale ?? "pt";

  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para importar um backup.",
        "You must be signed in to import a backup."
      ),
    };
  }

  if (!isProPlan(user.plan)) {
    return {
      ok: false,
      error: tErr(
        locale,
        "A importação de backup JSON está disponível apenas no plano PRO.",
        "Backup JSON import is available exclusively on the PRO plan."
      ),
    };
  }

  const existingRows = await prisma.recipe.findMany({
    where: { authorId: user.id },
    select: { title: true },
  });

  const validated = validateBackupJson(payload.rawJson, {
    existingTitles: existingRows.map((r) => r.title),
    fallbackLocale: locale,
  });

  if (!validated.ok) {
    const errorMap: Record<typeof validated.code, string> = {
      empty_file: tErr(
        locale,
        "O arquivo selecionado está vazio.",
        "The selected file is empty."
      ),
      file_too_large: tErr(
        locale,
        "O arquivo JSON excede o tamanho máximo suportado.",
        "The JSON file exceeds the maximum supported size."
      ),
      invalid_json: tErr(
        locale,
        "Arquivo corrompido ou JSON inválido. Nenhuma receita foi importada.",
        "Corrupted file or invalid JSON. No recipes were imported."
      ),
      invalid_root: tErr(
        locale,
        "Formato de backup inválido. Esperava-se um objeto JSON do FornoLab.",
        "Invalid backup format. Expected a FornoLab JSON object."
      ),
      unsupported_version: tErr(
        locale,
        `Versão de formato não suportada (${validated.detail ?? "?"}). Nenhuma receita foi importada.`,
        `Unsupported backup schema version (${validated.detail ?? "?"}). No recipes were imported.`
      ),
      missing_recipes: tErr(
        locale,
        "Este arquivo não contém receitas válidas para importar.",
        "This file does not contain valid recipes to import."
      ),
      invalid_recipe_entry: tErr(
        locale,
        `Uma receita no arquivo está incompleta ou inválida (${validated.detail ?? ""}). Importação recusada sem alterações parciais.`,
        `A recipe in the file is incomplete or invalid (${validated.detail ?? ""}). Import rejected with no partial changes.`
      ),
    };
    return { ok: false, error: errorMap[validated.code] };
  }

  return {
    ok: true,
    data: {
      schemaVersion: validated.schemaVersion,
      isLegacyVersionless: validated.isLegacyVersionless,
      exportedAt: validated.exportedAt,
      recipes: validated.recipes,
    },
  };
}

export async function confirmBackupImportAction(payload: {
  rawJson: string;
  selectedIndices: number[];
  locale: AppLocale;
}): Promise<
  ImportActionResult<{
    createdRecipes: Array<{ id: string; title: string }>;
    quota: ImportQuotaStatus;
  }>
> {
  const user = await getCurrentUser();
  const locale: AppLocale = isAppLocale(payload.locale)
    ? payload.locale
    : user?.locale ?? "pt";

  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para importar receitas do backup.",
        "You must be signed in to import recipes from a backup."
      ),
    };
  }

  if (!isProPlan(user.plan)) {
    return {
      ok: false,
      error: tErr(
        locale,
        "A importação de backup JSON está disponível apenas no plano PRO.",
        "Backup JSON import is available exclusively on the PRO plan."
      ),
    };
  }

  const uniqueIndices = Array.from(
    new Set(
      (payload.selectedIndices ?? []).filter(
        (n) => Number.isInteger(n) && n >= 0
      )
    )
  );

  if (uniqueIndices.length === 0) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Selecione pelo menos uma receita para importar.",
        "Select at least one recipe to import."
      ),
    };
  }

  // Re-validate full file on the server before creating anything (zero trust in client)
  const validated = validateBackupJson(payload.rawJson, {
    fallbackLocale: locale,
  });
  if (!validated.ok) {
    return {
      ok: false,
      error: tErr(
        locale,
        "O arquivo de backup não é válido. Nenhuma receita foi criada.",
        "The backup file is invalid. No recipes were created."
      ),
    };
  }

  const selectedRecipes = uniqueIndices
    .map((idx) => validated.recipes.find((r) => r.index === idx))
    .filter((r): r is ValidatedBackupRecipe => Boolean(r));

  if (selectedRecipes.length === 0) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Nenhuma receita válida foi selecionada.",
        "No valid recipe was selected."
      ),
    };
  }

  const now = new Date();
  const formattedDate = formatShortDate(now, locale);
  const commitMessage = buildImportCommitMessage("backup", locale, formattedDate);

  try {
    const createdRecipes = await prisma.$transaction(async (tx) => {
      const results: Array<{ id: string; title: string }> = [];

      for (const rec of selectedRecipes) {
        const storedCategory = toStoredCategory(rec.category || "breads");
        const created = await tx.recipe.create({
          data: {
            authorId: user.id,
            title: rec.title,
            category: storedCategory,
            contentLocale: rec.contentLocale,
            // Always created as NEW PRIVATE copies — never overwrites existing recipes
            isPublic: false,
            currentVersionNumber: 1,
            importSource: "backup",
            importSourceUrl: null,
            importSourceAuthor: null,
            importedAt: now,
            versions: {
              create: {
                versionNumber: 1,
                title: rec.title,
                category: storedCategory,
                commitMessage,
                instructions: rec.instructions,
                yieldUnits: rec.yieldUnits,
                yieldUnitWeightGrams: rec.yieldUnitWeightGrams,
                yieldPanSize: rec.yieldPanSize,
                percentageBaseMode: rec.percentageBaseMode,
                showHydration: rec.showHydration,
                prefermentGroups: rec.prefermentGroups,
                ingredients: {
                  create: rec.ingredients.map((ing, idx) => ({
                    name: ing.name,
                    weightGrams: ing.weightGrams,
                    groupName: ing.groupName,
                    ingredientType: ing.ingredientType,
                    isBaseFlour: ing.isBaseFlour,
                    isPreferment: ing.isPreferment,
                    prefermentType: ing.prefermentType,
                    prefermentHydrationPct: ing.prefermentHydrationPct,
                    prefermentFlourGrams: ing.prefermentFlourGrams,
                    prefermentWaterGrams: ing.prefermentWaterGrams,
                    hydrationContributionPct: ing.hydrationContributionPct,
                    isSalt: ing.isSalt,
                    sortOrder: idx,
                  })),
                },
              },
            },
          },
          select: { id: true, title: true },
        });

        await tx.recipeImportEvent.create({
          data: {
            userId: user.id,
            recipeId: created.id,
            source: "backup",
          },
        });

        results.push(created);
      }

      return results;
    });

    const quotaAfter = await getUserImportQuota(user.id, user.plan);
    revalidatePath("/", "layout");

    return {
      ok: true,
      data: {
        createdRecipes,
        quota: quotaAfter,
      },
    };
  } catch (err) {
    console.error("Erro ao importar backup JSON:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível importar as receitas do backup.",
        "Could not import recipes from backup."
      ),
    };
  }
}

export interface ConfirmImportedIngredientInput {
  name: string;
  weightGrams: number;
  groupName?: string | null;
  ingredientType?: IngredientType | string | null;
  isBaseFlour: boolean;
  hydrationContributionPct?: number | null;
  isSalt?: boolean | null;
}

export interface ConfirmImportedRecipePayload {
  source: ImportSource;
  sourceUrl?: string | null;
  sourceAuthor?: string | null;
  title: string;
  category: string;
  contentLocale?: AppLocale;
  yieldUnits?: number | null;
  instructions: string;
  ingredients: ConfirmImportedIngredientInput[];
  locale: AppLocale;
}

function buildImportCommitMessage(
  source: ImportSource,
  locale: AppLocale,
  dateStr: string,
  sourceAuthor?: string | null
): string {
  if (locale === "en") {
    if (source === "url") {
      return sourceAuthor
        ? `Imported from URL (${sourceAuthor}) on ${dateStr}`
        : `Imported from URL on ${dateStr}`;
    }
    if (source === "backup") {
      return `Imported from backup JSON on ${dateStr}`;
    }
    return `Imported from pasted text on ${dateStr}`;
  }

  if (source === "url") {
    return sourceAuthor
      ? `Importada de URL (${sourceAuthor}) em ${dateStr}`
      : `Importada de URL em ${dateStr}`;
  }
  if (source === "backup") {
    return `Importada de backup JSON em ${dateStr}`;
  }
  return `Importada de texto colado em ${dateStr}`;
}

export async function confirmImportedRecipeAction(
  payload: ConfirmImportedRecipePayload
): Promise<
  ImportActionResult<{
    recipeId: string;
    quota: ImportQuotaStatus;
  }>
> {
  const user = await getCurrentUser();
  const locale: AppLocale = isAppLocale(payload.locale)
    ? payload.locale
    : user?.locale ?? "pt";

  if (!user) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para salvar a receita importada.",
        "You must be signed in to save the imported recipe."
      ),
    };
  }

  const cleanTitle = (payload.title ?? "").trim();
  if (cleanTitle.length < 2 || cleanTitle.length > 140) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Informe um título entre 2 e 140 caracteres.",
        "Enter a title between 2 and 140 characters."
      ),
    };
  }

  if (!Array.isArray(payload.ingredients) || payload.ingredients.length === 0) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Adicione pelo menos um ingrediente com peso antes de salvar.",
        "Add at least one ingredient with weight before saving."
      ),
    };
  }

  const normalizedIngredients = payload.ingredients.map((ing, index) => {
    const cleanName = (ing.name ?? "").trim();
    const weight = Number(ing.weightGrams);
    const cleanHydration =
      ing.hydrationContributionPct === null ||
      ing.hydrationContributionPct === undefined
        ? null
        : Number.isFinite(Number(ing.hydrationContributionPct)) &&
            Number(ing.hydrationContributionPct) >= 0 &&
            Number(ing.hydrationContributionPct) <= 100
          ? Number(ing.hydrationContributionPct)
          : null;

    return {
      name: cleanName,
      normalizedName: normalizeIngredientName(cleanName),
      weightGrams: Number.isFinite(weight) ? weight : NaN,
      groupName: normalizeGroupName(ing.groupName),
      ingredientType: normalizeIngredientType(ing.ingredientType) ?? "other",
      isBaseFlour: Boolean(ing.isBaseFlour),
      hydrationContributionPct: cleanHydration,
      isSalt: typeof ing.isSalt === "boolean" ? ing.isSalt : null,
      sortOrder: index,
    };
  });

  for (const ing of normalizedIngredients) {
    if (!ing.name) {
      return {
        ok: false,
        error: tErr(
          locale,
          "Todos os ingredientes precisam ter um nome.",
          "Every ingredient must have a name."
        ),
      };
    }
    if (!Number.isFinite(ing.weightGrams) || ing.weightGrams <= 0) {
      return {
        ok: false,
        error: tErr(
          locale,
          `Informe um peso válido (> 0 g) para "${ing.name}".`,
          `Enter a valid weight (> 0 g) for "${ing.name}".`
        ),
      };
    }
  }

  // Enforce PRO-only recipe imports
  if (!isProPlan(user.plan)) {
    return {
      ok: false,
      error: tErr(
        locale,
        "A importação de receitas está disponível apenas no plano PRO. Faça upgrade para importar ou cadastre manualmente.",
        "Recipe import is available exclusively on the PRO plan. Upgrade to import or create recipes manually."
      ),
    };
  }

  const safeSource: ImportSource =
    payload.source === "url" || payload.source === "backup"
      ? payload.source
      : "text";
  const safeSourceUrl = sanitizeOptionalUrl(payload.sourceUrl);
  const safeSourceAuthor =
    (payload.sourceAuthor ?? "").trim().slice(0, 120) || null;
  const cleanCategory = toStoredCategory(payload.category || "breads");
  const cleanInstructions = (payload.instructions ?? "").trim();
  const cleanYieldUnits =
    typeof payload.yieldUnits === "number" &&
    Number.isFinite(payload.yieldUnits) &&
    payload.yieldUnits > 0
      ? Math.round(payload.yieldUnits)
      : null;

  const contentLocale: AppLocale = isAppLocale(payload.contentLocale)
    ? payload.contentLocale
    : detectRecipeContentLocale(
        {
          title: cleanTitle,
          instructions: cleanInstructions,
          ingredientNames: normalizedIngredients.map((i) => i.name),
        },
        locale
      );

  const now = new Date();
  const formattedDate = formatShortDate(now, locale);
  const commitMessage = buildImportCommitMessage(
    safeSource,
    locale,
    formattedDate,
    safeSourceAuthor
  );

  try {
    const createdRecipe = await prisma.$transaction(async (tx) => {
      const recipe = await tx.recipe.create({
        data: {
          authorId: user.id,
          title: cleanTitle,
          category: cleanCategory,
          contentLocale,
          // Always created PRIVATE — publishing is always an explicit user action
          isPublic: false,
          currentVersionNumber: 1,
          importSource: safeSource,
          importSourceUrl: safeSourceUrl,
          importSourceAuthor: safeSourceAuthor,
          importedAt: now,
          versions: {
            create: {
              versionNumber: 1,
              title: cleanTitle,
              category: cleanCategory,
              commitMessage,
              instructions: cleanInstructions,
              yieldUnits: cleanYieldUnits,
              percentageBaseMode: "total_flour",
              ingredients: {
                create: normalizedIngredients.map((ing) => ({
                  name: ing.name,
                  weightGrams: ing.weightGrams,
                  groupName: ing.groupName,
                  ingredientType: ing.ingredientType,
                  isBaseFlour: ing.isBaseFlour,
                  hydrationContributionPct: ing.hydrationContributionPct,
                  isSalt: ing.isSalt,
                  sortOrder: ing.sortOrder,
                })),
              },
            },
          },
        },
        select: { id: true },
      });

      await tx.recipeImportEvent.create({
        data: {
          userId: user.id,
          recipeId: recipe.id,
          source: safeSource,
        },
      });

      return recipe;
    });

    const quotaAfter = await getUserImportQuota(user.id, user.plan);
    revalidatePath("/", "layout");

    return {
      ok: true,
      data: {
        recipeId: createdRecipe.id,
        quota: quotaAfter,
      },
    };
  } catch (err) {
    console.error("Erro ao salvar receita importada:", err);
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível salvar a receita importada.",
        "Could not save the imported recipe."
      ),
    };
  }
}
