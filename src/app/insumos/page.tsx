import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Database, Lock, Package, Sparkles } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { isDemoPlanSwitcherEnabled } from "@/lib/constants";
import { getUserIngredientCatalog } from "@/lib/catalog-data";
import { IngredientCatalogManager } from "@/components/IngredientCatalogManager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Meus Insumos · FornoLab",
  description:
    "Gerencie o catálogo global de preços por kg dos seus ingredientes no FornoLab.",
};

export default async function IngredientsCatalogPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/insumos");
  }

  if (user.plan !== "PRO") {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar para Minhas Receitas
          </Link>
          <div className="mt-3 flex items-center gap-2">
            <Package className="h-5 w-5 text-amber-700" />
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              Meus Insumos
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
              <Sparkles className="h-3 w-3" />
              PRO
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-6 text-sm text-amber-950 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-300 bg-white text-amber-800">
              <Lock className="h-4 w-4" />
            </div>
            <div className="space-y-2">
              <h2 className="text-base font-semibold text-zinc-900">
                Catálogo Global de Preços disponível no Plano PRO
              </h2>
              <p className="text-xs leading-relaxed text-zinc-700 sm:text-sm">
                No plano <strong>Gratuito</strong>, você pode cadastrar e
                atualizar o preço por kg diretamente em cada receita (sem criar
                novas versões). No plano <strong>PRO</strong>, você mantém uma
                lista central de insumos e todas as suas receitas atualizam
                automaticamente quando o preço do fornecedor muda.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {isDemoPlanSwitcherEnabled() && (
                  <Link
                    href="/conta"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-zinc-800 sm:text-sm"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                    Ativar modo PRO em Conta (teste)
                  </Link>
                )}
                <Link
                  href="/"
                  className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-stone-50 sm:text-sm"
                >
                  Voltar para receitas
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const { status, items } = await getUserIngredientCatalog(user.id);

  if (!status.ready) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-6 text-sm text-amber-950">
        <div className="flex items-start gap-3">
          <Database className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">Banco de dados não conectado</p>
            <p className="mt-1">{status.message}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar para Minhas Receitas
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              Meus Insumos
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
              <Sparkles className="h-3 w-3" />
              PRO
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-600">
            Preços por kg sincronizados automaticamente em todas as suas
            fórmulas (a menos que você sobrescreva manualmente em uma receita).
          </p>
        </div>

        <Link
          href="/conta"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 shadow-sm hover:bg-stone-50"
        >
          Moeda: <strong className="font-mono">{user.currency}</strong>
        </Link>
      </div>

      <IngredientCatalogManager
        initialItems={items}
        currency={user.currency}
      />
    </div>
  );
}
