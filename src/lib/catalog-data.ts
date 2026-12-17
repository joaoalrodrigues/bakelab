import { prisma } from "@/lib/prisma";
import type { CatalogIngredientItem } from "@/lib/ingredient-catalog";
import type { DatabaseStatus } from "@/lib/recipes-data";

export async function getUserIngredientCatalog(userId: string): Promise<{
  status: DatabaseStatus;
  items: CatalogIngredientItem[];
}> {
  try {
    const rows = await prisma.userIngredientPrice.findMany({
      where: { userId },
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

    return {
      status: { ready: true },
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        normalizedName: row.normalizedName,
        pricePerKg: row.pricePerKg ?? null,
        ingredientType: row.ingredientType ?? null,
        hydrationContributionPct: row.hydrationContributionPct ?? null,
        updatedAt: row.updatedAt.toISOString(),
      })),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (
      message.includes("P2021") ||
      message.includes("does not exist") ||
      message.includes("relation")
    ) {
      return {
        status: {
          ready: false,
          reason: "schema",
          message:
            "As tabelas ainda não foram criadas no PostgreSQL. Execute `npx prisma db push` para sincronizar o schema.",
        },
        items: [],
      };
    }
    return {
      status: {
        ready: false,
        reason: "connection",
        message:
          "Banco PostgreSQL não conectado. Configure `DATABASE_URL` no arquivo `.env` e execute `npx prisma db push`.",
      },
      items: [],
    };
  }
}
