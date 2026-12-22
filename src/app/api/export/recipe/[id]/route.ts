import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  canUseProFeatures,
  normalizeIngredientType,
  normalizePercentageBaseMode,
  normalizePrefermentType,
} from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import {
  applyCatalogPricesToIngredients,
  buildCatalogPriceMap,
} from "@/lib/ingredient-catalog";
import { normalizePrefermentGroups } from "@/lib/formula";
import {
  sanitizeExportFilename,
  serializeRecipeExportJson,
  serializeRecipeIngredientsCsv,
} from "@/lib/export";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!canUseProFeatures(user.plan)) {
    return NextResponse.json(
      { error: "Exporting formulas requires a FornoLab PRO plan." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const searchParams = request.nextUrl.searchParams;
  const format = (searchParams.get("format") ?? "json").trim().toLowerCase();
  if (format !== "csv" && format !== "json") {
    return NextResponse.json(
      { error: "Invalid format. Use 'csv' or 'json'." },
      { status: 400 }
    );
  }

  const rawScale = searchParams.get("scale");
  const parsedScale = rawScale ? Number(rawScale) : 1;
  const scaleFactor =
    Number.isFinite(parsedScale) && parsedScale > 0 && parsedScale <= 1000
      ? parsedScale
      : 1;

  const rawVersion = searchParams.get("v");
  const requestedVersion =
    rawVersion && /^\d+$/.test(rawVersion) ? Number(rawVersion) : null;

  const rawLocale = searchParams.get("locale")?.trim().toLowerCase();
  const locale: "pt" | "en" =
    rawLocale === "en" || rawLocale === "pt"
      ? rawLocale
      : user.locale === "en"
        ? "en"
        : "pt";

  const recipe = await prisma.recipe.findUnique({
    where: { id },
    include: {
      versions: {
        orderBy: { versionNumber: "desc" },
        include: {
          ingredients: {
            orderBy: { sortOrder: "asc" },
          },
        },
      },
      bakeLogs: {
        orderBy: { bakedAt: "desc" },
        include: {
          author: {
            select: {
              id: true,
              name: true,
              username: true,
            },
          },
          photos: {
            orderBy: { sortOrder: "asc" },
          },
        },
      },
    },
  });

  if (!recipe || recipe.authorId !== user.id) {
    return NextResponse.json({ error: "Recipe not found" }, { status: 404 });
  }

  const targetVersion =
    (requestedVersion !== null
      ? recipe.versions.find((v) => v.versionNumber === requestedVersion)
      : recipe.versions.find(
          (v) => v.versionNumber === recipe.currentVersionNumber
        )) ?? recipe.versions[0];

  if (!targetVersion) {
    return NextResponse.json(
      { error: "Recipe version not found" },
      { status: 404 }
    );
  }

  const catalogRows = await prisma.userIngredientPrice.findMany({
    where: { userId: user.id },
    select: { name: true, normalizedName: true, pricePerKg: true },
  });
  const catalogMap = buildCatalogPriceMap(catalogRows);

  const rawIngredients = targetVersion.ingredients.map((ing) => ({
    id: ing.id,
    name: ing.name,
    weightGrams: ing.weightGrams,
    pricePerKg: ing.pricePerKg ?? null,
    isPriceOverride: ing.isPriceOverride,
    groupName: ing.groupName ?? null,
    ingredientType: normalizeIngredientType(ing.ingredientType),
    isBaseFlour: ing.isBaseFlour,
    isPreferment: ing.isPreferment,
    prefermentType: normalizePrefermentType(ing.prefermentType),
    prefermentHydrationPct: ing.prefermentHydrationPct ?? null,
    prefermentFlourGrams: ing.prefermentFlourGrams ?? null,
    prefermentWaterGrams: ing.prefermentWaterGrams ?? null,
    hydrationContributionPct: ing.hydrationContributionPct ?? null,
    isSalt: ing.isSalt ?? null,
    sortOrder: ing.sortOrder,
  }));

  const resolvedIngredients =
    targetVersion.versionNumber === recipe.currentVersionNumber
      ? applyCatalogPricesToIngredients(rawIngredients, catalogMap, "PRO")
      : rawIngredients;

  const exportableRecipe = {
    id: recipe.id,
    title: recipe.title,
    category: recipe.category,
    contentLocale: recipe.contentLocale,
    isPublic: recipe.isPublic,
    currentVersionNumber: recipe.currentVersionNumber,
    createdAt: recipe.createdAt.toISOString(),
    updatedAt: recipe.updatedAt.toISOString(),
    pricing: {
      packagingCostPerBatch: recipe.packagingCostPerBatch ?? null,
      laborCostPerBatch: recipe.laborCostPerBatch ?? null,
      overheadPct: recipe.overheadPct ?? null,
      targetMarginPct: recipe.targetMarginPct ?? null,
      salePricePerUnit: recipe.salePricePerUnit ?? null,
    },
  };

  const exportableVersion = {
    id: targetVersion.id,
    versionNumber: targetVersion.versionNumber,
    title: targetVersion.title,
    category: targetVersion.category,
    commitMessage: targetVersion.commitMessage,
    instructions: targetVersion.instructions,
    yieldUnits: targetVersion.yieldUnits ?? null,
    yieldUnitWeightGrams: targetVersion.yieldUnitWeightGrams ?? null,
    yieldPanSize: targetVersion.yieldPanSize ?? null,
    percentageBaseMode: normalizePercentageBaseMode(
      targetVersion.percentageBaseMode
    ),
    showHydration: targetVersion.showHydration ?? null,
    prefermentGroups: normalizePrefermentGroups(targetVersion.prefermentGroups),
    createdAt: targetVersion.createdAt.toISOString(),
    ingredients: resolvedIngredients,
  };

  const baseName = `${sanitizeExportFilename(recipe.title, "formula")}-v${targetVersion.versionNumber}`;

  if (format === "csv") {
    const csv = serializeRecipeIngredientsCsv(
      exportableRecipe,
      exportableVersion,
      {
        scaleFactor,
        includeCosts: true,
        currency: user.currency,
        locale,
      }
    );
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${baseName}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const bakeLogs = recipe.bakeLogs.map((log) => ({
    id: log.id,
    authorId: log.authorId ?? null,
    authorName: log.author?.name ?? null,
    authorUsername: log.author?.username ?? null,
    versionId: log.versionId ?? null,
    versionNumber: log.versionNumber,
    outcome: log.outcome,
    ovenTempC: log.ovenTempC ?? null,
    bakeTimeMinutes: log.bakeTimeMinutes ?? null,
    fermentationTime: log.fermentationTime ?? null,
    ambientTempC: log.ambientTempC ?? null,
    doughTempC: log.doughTempC ?? null,
    scaleUsed: log.scaleUsed ?? null,
    photoUrl: log.photoUrl ?? null,
    photos: log.photos.map((p) => ({
      id: p.id,
      url: p.url,
      caption: p.caption ?? null,
      sortOrder: p.sortOrder,
    })),
    notes: log.notes,
    bakedAt: log.bakedAt.toISOString(),
  }));

  const json = serializeRecipeExportJson(exportableRecipe, exportableVersion, {
    scaleFactor,
    includeCosts: true,
    currency: user.currency,
    locale,
    bakeLogs,
  });

  return new NextResponse(json, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${baseName}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
