import Link from "next/link";
import { BookOpen, Compass, Database, Plus } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDashboardRecipes } from "@/lib/recipes-data";
import { RecipeDashboard } from "@/components/RecipeDashboard";
import { LandingPage } from "@/components/LandingPage";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();

  const { status, recipes } = user
    ? await getDashboardRecipes({
        authorId: user.id,
        currentUserId: user.id,
        includePrivate: true,
      })
    : await getDashboardRecipes({ limit: 6 });

  const dbBanner = !status.ready ? (
    <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-5 text-amber-950">
      <div className="flex items-start gap-3">
        <Database className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div className="space-y-2 text-sm">
          <h2 className="font-semibold">
            Conecte seu banco PostgreSQL para salvar contas e receitas
          </h2>
          <p className="text-amber-900/90">{status.message}</p>
          <div className="rounded-lg border border-amber-200 bg-white/80 p-3 font-mono text-xs text-zinc-800">
            <div>1. Edite o arquivo .env com sua URL do PostgreSQL</div>
            <div>2. npx prisma db push</div>
            <div>3. npm run db:seed (opcional: popula contas e fórmulas de exemplo)</div>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  if (!user) {
    return (
      <div className="space-y-6">
        {dbBanner}
        <LandingPage featuredRecipes={recipes} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Authenticated Dashboard Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
            <BookOpen className="h-3.5 w-3.5" />
            <span>
              caderno de{" "}
              <Link
                href={`/perfil/${encodeURIComponent(user.username)}`}
                className="font-mono hover:underline"
              >
                @{user.username}
              </Link>
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            Minhas Receitas &amp; Fórmulas
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Controle de revisões de panificação e confeitaria com Porcentagem do
            Padeiro e Diário de Fornada.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/explorar"
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 shadow-sm transition-colors hover:bg-stone-50"
          >
            <Compass className="h-4 w-4 text-amber-700" />
            Explorar comunidade
          </Link>
          <Link
            href="/recipes/new"
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-zinc-800"
          >
            <Plus className="h-4 w-4" />
            Nova Fórmula
          </Link>
        </div>
      </div>

      {dbBanner}

      <RecipeDashboard recipes={recipes} currentUserId={user.id} />
    </div>
  );
}
