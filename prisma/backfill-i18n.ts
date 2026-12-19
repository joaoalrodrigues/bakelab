import dotenv from "dotenv";
import { expand } from "dotenv-expand";
import { PrismaClient } from "@prisma/client";
import { toStoredCategory } from "../src/lib/categories";
import { detectRecipeContentLocale } from "../src/lib/language-detect";

expand(dotenv.config());

const prisma = new PrismaClient();

async function main() {
  console.log("Iniciando backfill de i18n (categorias e idioma das receitas)...");

  const recipes = await prisma.recipe.findMany({
    include: {
      versions: {
        orderBy: { versionNumber: "desc" },
        take: 1,
        include: {
          ingredients: {
            select: { name: true },
          },
        },
      },
    },
  });

  let updatedRecipes = 0;
  for (const recipe of recipes) {
    const nextCategory = toStoredCategory(recipe.category);
    const latestVersion = recipe.versions[0];
    const detectedLocale = detectRecipeContentLocale(
      {
        title: recipe.title,
        commitMessage: latestVersion?.commitMessage,
        instructions: latestVersion?.instructions,
        ingredientNames: latestVersion?.ingredients.map((i) => i.name) ?? [],
      },
      "pt"
    );

    if (
      nextCategory !== recipe.category ||
      detectedLocale !== recipe.contentLocale
    ) {
      await prisma.recipe.update({
        where: { id: recipe.id },
        data: {
          category: nextCategory,
          contentLocale: detectedLocale,
        },
      });
      updatedRecipes += 1;
    }
  }

  const versions = await prisma.recipeVersion.findMany({
    select: { id: true, category: true },
  });

  let updatedVersions = 0;
  for (const version of versions) {
    const nextCategory = toStoredCategory(version.category);
    if (nextCategory !== version.category) {
      await prisma.recipeVersion.update({
        where: { id: version.id },
        data: { category: nextCategory },
      });
      updatedVersions += 1;
    }
  }

  console.log(
    `Backfill concluído: ${updatedRecipes}/${recipes.length} receitas e ${updatedVersions}/${versions.length} versões atualizadas.`
  );
}

main()
  .catch((err) => {
    console.error("Erro no backfill de i18n:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
