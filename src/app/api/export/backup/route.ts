import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  canUseProFeatures,
  normalizeIngredientType,
  normalizePercentageBaseMode,
  normalizePrefermentType,
} from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { normalizePrefermentGroups } from "@/lib/formula";
import {
  sanitizeExportFilename,
  serializeBackupExportJson,
} from "@/lib/export";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!canUseProFeatures(user.plan)) {
    return NextResponse.json(
      { error: "Full account backup requires a FornoLab PRO plan." },
      { status: 403 }
    );
  }

  const format = (
    request.nextUrl.searchParams.get("format") ?? "json"
  )
    .trim()
    .toLowerCase();
  if (format !== "json") {
    return NextResponse.json(
      { error: "Invalid format. Backup export supports 'json'." },
      { status: 400 }
    );
  }

  const [userProfile, recipeRows, catalogRows] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: { bakeryName: true },
    }),
    prisma.recipe.findMany({
      where: { authorId: user.id },
      orderBy: { updatedAt: "desc" },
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
    }),
    prisma.userIngredientPrice.findMany({
      where: { userId: user.id },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        normalizedName: true,
        pricePerKg: true,
        ingredientType: true,
        hydrationContributionPct: true,
        updatedAt: true,
      },
    }),
  ]);

  const json = serializeBackupExportJson({
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      currency: user.currency,
      plan: user.plan,
      locale: user.locale,
      bakeryName: userProfile?.bakeryName ?? null,
    },
    recipes: recipeRows.map((recipe) => ({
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
      versions: recipe.versions.map((v) => ({
        id: v.id,
        versionNumber: v.versionNumber,
        title: v.title,
        category: v.category,
        commitMessage: v.commitMessage,
        instructions: v.instructions,
        yieldUnits: v.yieldUnits ?? null,
        yieldUnitWeightGrams: v.yieldUnitWeightGrams ?? null,
        yieldPanSize: v.yieldPanSize ?? null,
        percentageBaseMode: normalizePercentageBaseMode(v.percentageBaseMode),
        showHydration: v.showHydration ?? null,
        prefermentGroups: normalizePrefermentGroups(v.prefermentGroups),
        createdAt: v.createdAt.toISOString(),
        ingredients: v.ingredients.map((ing) => ({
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
        })),
      })),
      bakeLogs: recipe.bakeLogs.map((log) => ({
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
      })),
    })),
    catalog: catalogRows.map((row) => ({
      id: row.id,
      name: row.name,
      normalizedName: row.normalizedName,
      pricePerKg: row.pricePerKg ?? null,
      ingredientType: row.ingredientType ?? null,
      hydrationContributionPct: row.hydrationContributionPct ?? null,
      updatedAt: row.updatedAt.toISOString(),
    })),
  });

  const dateSlug = new Date().toISOString().slice(0, 10);
  const userSlug = sanitizeExportFilename(user.username, "baker");
  const filename = `fornolab-backup-${userSlug}-${dateSlug}.json`;

  return new NextResponse(json, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
