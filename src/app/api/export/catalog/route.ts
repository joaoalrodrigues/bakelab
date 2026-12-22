import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canUseProFeatures } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import {
  serializeCatalogExportCsv,
  serializeCatalogExportJson,
} from "@/lib/export";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!canUseProFeatures(user.plan)) {
    return NextResponse.json(
      { error: "Exporting the ingredient catalog requires a FornoLab PRO plan." },
      { status: 403 }
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const format = (searchParams.get("format") ?? "csv").trim().toLowerCase();
  if (format !== "csv" && format !== "json") {
    return NextResponse.json(
      { error: "Invalid format. Use 'csv' or 'json'." },
      { status: 400 }
    );
  }

  const rawLocale = searchParams.get("locale")?.trim().toLowerCase();
  const locale: "pt" | "en" =
    rawLocale === "en" || rawLocale === "pt"
      ? rawLocale
      : user.locale === "en"
        ? "en"
        : "pt";

  const rows = await prisma.userIngredientPrice.findMany({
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
  });

  const items = rows.map((row) => ({
    id: row.id,
    name: row.name,
    normalizedName: row.normalizedName,
    pricePerKg: row.pricePerKg ?? null,
    ingredientType: row.ingredientType ?? null,
    hydrationContributionPct: row.hydrationContributionPct ?? null,
    updatedAt: row.updatedAt.toISOString(),
  }));

  const dateSlug = new Date().toISOString().slice(0, 10);
  const baseName = `fornolab-catalog-${dateSlug}`;

  if (format === "csv") {
    const csv = serializeCatalogExportCsv(items, {
      currency: user.currency,
      locale,
    });
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${baseName}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const json = serializeCatalogExportJson(items, {
    currency: user.currency,
    locale,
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
