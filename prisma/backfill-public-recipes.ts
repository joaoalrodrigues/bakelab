/**
 * Backfill pontual: mantém como públicas (`isPublic = true`) as receitas que
 * já existiam no banco antes da introdução do campo `Recipe.isPublic`
 * (cujo padrão para novas receitas é `false` / Privada).
 *
 * Execute UMA ÚNICA VEZ logo após `npx prisma db push`:
 *   npx tsx prisma/backfill-public-recipes.ts
 */
import dotenv from "dotenv";
import { expand } from "dotenv-expand";
import { PrismaClient } from "@prisma/client";

expand(dotenv.config());

const prisma = new PrismaClient();

async function main() {
  const result = await prisma.recipe.updateMany({
    where: { isPublic: false },
    data: { isPublic: true },
  });

  console.log(
    `Backfill concluído: ${result.count} receita(s) existente(s) marcada(s) como pública(s).`
  );
}

main()
  .catch((err) => {
    console.error("Erro ao executar backfill de visibilidade:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
