"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Package, Sparkles } from "lucide-react";
import type { UserPlan } from "@/lib/constants";
import { updateUserPlanAction } from "@/app/actions";

interface PlanSettingsFormProps {
  initialPlan: UserPlan;
}

export function PlanSettingsForm({ initialPlan }: PlanSettingsFormProps) {
  const router = useRouter();
  const [selected, setSelected] = useState<UserPlan>(initialPlan);
  const [savedPlan, setSavedPlan] = useState<UserPlan>(initialPlan);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSelectPlan = (nextPlan: UserPlan) => {
    if (nextPlan === savedPlan || isPending) return;
    setSelected(nextPlan);
    setFeedback(null);
    setError(null);

    startTransition(async () => {
      const res = await updateUserPlanAction(nextPlan);
      if (!res.ok || !res.data) {
        setError(res.error ?? "Não foi possível alterar o plano.");
        setSelected(savedPlan);
        return;
      }
      setSavedPlan(res.data.plan);
      setSelected(res.data.plan);
      setFeedback(
        res.data.plan === "PRO"
          ? "Plano PRO ativado para testes! O catálogo global de insumos já está liberado."
          : "Plano Gratuito ativado. Você pode atualizar preços diretamente em cada receita."
      );
      router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          disabled={isPending}
          onClick={() => handleSelectPlan("FREE")}
          className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors ${
            selected === "FREE"
              ? "border-zinc-900 bg-stone-50 ring-1 ring-zinc-900/10"
              : "border-stone-200 bg-white hover:border-stone-300"
          }`}
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-sm font-semibold text-zinc-900">
              Gratuito (FREE)
            </span>
            {savedPlan === "FREE" && (
              <span className="rounded-full border border-stone-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-zinc-700">
                Ativo
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
            Cadastre e atualize preços por kg diretamente em cada receita, sem
            precisar criar uma nova versão da fórmula.
          </p>
        </button>

        <button
          type="button"
          disabled={isPending}
          onClick={() => handleSelectPlan("PRO")}
          className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors ${
            selected === "PRO"
              ? "border-amber-500 bg-amber-50/60 ring-1 ring-amber-500/20"
              : "border-stone-200 bg-white hover:border-stone-300"
          }`}
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
              <Sparkles className="h-3.5 w-3.5 text-amber-700" />
              PRO
            </span>
            {savedPlan === "PRO" && (
              <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                Ativo
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
            Catálogo centralizado <strong>Meus Insumos</strong>: altere o preço
            de um ingrediente uma única vez e todas as suas fórmulas sincronizam
            automaticamente (com opção de sobrescrever por receita).
          </p>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-stone-50/70 px-3.5 py-2.5 text-xs text-zinc-600">
        <span>
          Seletor temporário de demonstração para testar os modos{" "}
          <strong>Gratuito</strong> e <strong>PRO</strong> antes da integração
          de pagamentos.
        </span>
        <Link
          href="/insumos"
          className="inline-flex items-center gap-1 font-semibold text-amber-800 hover:underline"
        >
          <Package className="h-3.5 w-3.5" />
          Ir para Meus Insumos
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {feedback && (
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
          <Check className="h-3.5 w-3.5" />
          {feedback}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}
    </div>
  );
}
