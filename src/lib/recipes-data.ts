import { prisma } from "@/lib/prisma";
import { computeFormulaSummary, type FormulaIngredientInput } from "@/lib/formula";

export interface DashboardRecipeItem {
  id: string;
  authorId: string | null;
  authorName: string | null;
  authorUsername: string | null;
  title: string;
  category: string;
  currentVersionNumber: number;
  updatedAt: string;
  latestCommitMessage: string | null;
  totalWeightGrams: number;
  baseFlourGrams: number;
  ingredientCount: number;
  versionsCount: number;
  bakeLogsCount: number;
  lastOutcome: string | null;
}

export interface RecipeDetailData {
  id: string;
  authorId: string | null;
  authorName: string | null;
  authorUsername: string | null;
  title: string;
  category: string;
  currentVersionNumber: number;
  createdAt: string;
  updatedAt: string;
  versions: Array<{
    id: string;
    versionNumber: number;
    title: string;
    category: string;
    commitMessage: string;
    instructions: string;
    createdAt: string;
    ingredients: Array<FormulaIngredientInput & { id: string }>;
  }>;
  bakeLogs: Array<{
    id: string;
    authorId: string | null;
    authorName: string | null;
    authorUsername: string | null;
    versionId: string | null;
    versionNumber: number;
    outcome: string;
    notes: string;
    bakedAt: string;
  }>;
}

export type DatabaseStatus =
  | { ready: true }
  | { ready: false; reason: "connection" | "schema"; message: string };

function classifyPrismaError(err: unknown): DatabaseStatus {
  const message = err instanceof Error ? err.message : String(err);
  if (
    message.includes("P2021") ||
    message.includes("does not exist") ||
    message.includes("relation")
  ) {
    return {
      ready: false,
      reason: "schema",
      message:
        "As tabelas ainda não foram criadas no PostgreSQL. Execute `npx prisma db push` para sincronizar o schema.",
    };
  }
  return {
    ready: false,
    reason: "connection",
    message:
      "Banco PostgreSQL não conectado. Configure `DATABASE_URL` no arquivo `.env` e execute `npx prisma db push`.",
  };
}

export interface GetRecipesOptions {
  authorId?: string;
  query?: string;
  category?: string;
  limit?: number;
}

export async function getDashboardRecipes(
  options: GetRecipesOptions = {}
): Promise<{
  status: DatabaseStatus;
  recipes: DashboardRecipeItem[];
}> {
  try {
    const cleanQuery = options.query?.trim();
    const cleanCategory =
      options.category && options.category !== "Todas"
        ? options.category.trim()
        : undefined;

    const rows = await prisma.recipe.findMany({
      where: {
        ...(options.authorId ? { authorId: options.authorId } : {}),
        ...(cleanCategory ? { category: cleanCategory } : {}),
        ...(cleanQuery
          ? {
              OR: [
                { title: { contains: cleanQuery, mode: "insensitive" } },
                { category: { contains: cleanQuery, mode: "insensitive" } },
                {
                  author: {
                    is: {
                      OR: [
                        { name: { contains: cleanQuery, mode: "insensitive" } },
                        {
                          username: {
                            contains: cleanQuery.replace(/^@/, ""),
                            mode: "insensitive",
                          },
                        },
                      ],
                    },
                  },
                },
                {
                  versions: {
                    some: {
                      commitMessage: {
                        contains: cleanQuery,
                        mode: "insensitive",
                      },
                    },
                  },
                },
              ],
            }
          : {}),
      },
      orderBy: { updatedAt: "desc" },
      ...(options.limit ? { take: options.limit } : {}),
      include: {
        author: {
          select: {
            id: true,
            name: true,
            username: true,
          },
        },
        versions: {
          orderBy: { versionNumber: "desc" },
          take: 1,
          include: {
            ingredients: {
              orderBy: { sortOrder: "asc" },
            },
          },
        },
        bakeLogs: {
          orderBy: { bakedAt: "desc" },
          take: 1,
          select: { outcome: true },
        },
        _count: {
          select: {
            versions: true,
            bakeLogs: true,
          },
        },
      },
    });

    const recipes: DashboardRecipeItem[] = rows.map((recipe) => {
      const latestVersion = recipe.versions[0];
      const summary = computeFormulaSummary(latestVersion?.ingredients ?? []);

      return {
        id: recipe.id,
        authorId: recipe.authorId ?? null,
        authorName: recipe.author?.name ?? null,
        authorUsername: recipe.author?.username ?? null,
        title: recipe.title,
        category: recipe.category,
        currentVersionNumber: recipe.currentVersionNumber,
        updatedAt: recipe.updatedAt.toISOString(),
        latestCommitMessage: latestVersion?.commitMessage ?? null,
        totalWeightGrams: summary.totalWeightGrams,
        baseFlourGrams: summary.totalBaseFlourGrams,
        ingredientCount: latestVersion?.ingredients.length ?? 0,
        versionsCount: recipe._count.versions,
        bakeLogsCount: recipe._count.bakeLogs,
        lastOutcome: recipe.bakeLogs[0]?.outcome ?? null,
      };
    });

    return { status: { ready: true }, recipes };
  } catch (err) {
    return { status: classifyPrismaError(err), recipes: [] };
  }
}

export async function getRecipeById(id: string): Promise<{
  status: DatabaseStatus;
  recipe: RecipeDetailData | null;
}> {
  try {
    const row = await prisma.recipe.findUnique({
      where: { id },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            username: true,
          },
        },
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
          },
        },
      },
    });

    if (!row) {
      return { status: { ready: true }, recipe: null };
    }

    const recipe: RecipeDetailData = {
      id: row.id,
      authorId: row.authorId ?? null,
      authorName: row.author?.name ?? null,
      authorUsername: row.author?.username ?? null,
      title: row.title,
      category: row.category,
      currentVersionNumber: row.currentVersionNumber,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      versions: row.versions.map((v) => ({
        id: v.id,
        versionNumber: v.versionNumber,
        title: v.title,
        category: v.category,
        commitMessage: v.commitMessage,
        instructions: v.instructions,
        createdAt: v.createdAt.toISOString(),
        ingredients: v.ingredients.map((ing) => ({
          id: ing.id,
          name: ing.name,
          weightGrams: ing.weightGrams,
          isBaseFlour: ing.isBaseFlour,
          sortOrder: ing.sortOrder,
        })),
      })),
      bakeLogs: row.bakeLogs.map((log) => ({
        id: log.id,
        authorId: log.authorId ?? null,
        authorName: log.author?.name ?? null,
        authorUsername: log.author?.username ?? null,
        versionId: log.versionId,
        versionNumber: log.versionNumber,
        outcome: log.outcome,
        notes: log.notes,
        bakedAt: log.bakedAt.toISOString(),
      })),
    };

    return { status: { ready: true }, recipe };
  } catch (err) {
    return { status: classifyPrismaError(err), recipe: null };
  }
}
