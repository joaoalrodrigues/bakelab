import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { LOCALES } from "@/i18n/routing";
import {
  buildLocalizedAlternates,
  getCanonicalSiteUrl,
  getStaticSitemapEntries,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getCanonicalSiteUrl();
  const staticEntries = getStaticSitemapEntries(baseUrl);

  let recipeEntries: MetadataRoute.Sitemap = [];
  try {
    const publicRecipes = await prisma.recipe.findMany({
      where: { isPublic: true },
      select: { id: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 5000,
    });

    recipeEntries = publicRecipes.flatMap((recipe) => {
      const internalPath = `/recipes/${encodeURIComponent(recipe.id)}`;
      const languages = buildLocalizedAlternates(baseUrl, internalPath);
      return LOCALES.map((locale) => ({
        url: languages[locale],
        lastModified: recipe.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.8,
        alternates: { languages },
      }));
    });
  } catch {
    // Gracefully return static public entries if DB is temporarily unreachable
    recipeEntries = [];
  }

  return [...staticEntries, ...recipeEntries];
}
