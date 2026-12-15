"use client";

import Link from "next/link";
import { GitCommitHorizontal, Globe, Lock, Save } from "lucide-react";

interface PublishFooterProps {
  mode: "create" | "edit";
  recipeId?: string;
  forkSourceId?: string;
  nextVersionNumber: number;
  isPublic: boolean;
  onChangePublic: (nextPublic: boolean) => void;
  commitMessage: string;
  onChangeCommitMessage: (value: string) => void;
  confirmMakePublic: boolean;
  needsPublishConfirmation: boolean;
  onKeepPrivate: () => void;
  onConfirmPublicSubmit: () => void;
  error: string | null;
  isPending: boolean;
}

export function PublishFooter({
  mode,
  recipeId,
  forkSourceId,
  nextVersionNumber,
  isPublic,
  onChangePublic,
  commitMessage,
  onChangeCommitMessage,
  confirmMakePublic,
  needsPublishConfirmation,
  onKeepPrivate,
  onConfirmPublicSubmit,
  error,
  isPending,
}: PublishFooterProps) {
  const cancelHref =
    mode === "edit" && recipeId
      ? `/recipes/${recipeId}`
      : forkSourceId
        ? `/recipes/${forkSourceId}`
        : "/";

  return (
    <section className="space-y-4 rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <GitCommitHorizontal className="h-4 w-4 text-amber-700" />
        <h2 className="text-sm font-semibold text-zinc-900">
          Revisão &amp; Visibilidade
        </h2>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Commit Message */}
        <div className="lg:col-span-7">
          <label
            htmlFor="commit-message"
            className="block text-xs font-semibold text-zinc-700"
          >
            Nota da Revisão (O que mudou nesta receita?) *
          </label>
          <input
            id="commit-message"
            type="text"
            required
            value={commitMessage}
            onChange={(e) => onChangeCommitMessage(e.target.value)}
            placeholder={
              mode === "create"
                ? "Ex: Fórmula base inicial"
                : "Ex: Aumentei a água para 78% e reduzi o fermento em 20%"
            }
            className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-2 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none sm:text-sm"
          />
        </div>

        {/* Compact Segmented Visibility Selector */}
        <div className="lg:col-span-5">
          <span className="block text-xs font-semibold text-zinc-700">
            Visibilidade
          </span>
          <div className="mt-1.5 grid grid-cols-2 rounded-lg border border-stone-200 bg-stone-50 p-1">
            <button
              type="button"
              onClick={() => onChangePublic(false)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                !isPublic
                  ? "bg-zinc-900 text-white shadow-sm"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Privada</span>
            </button>
            <button
              type="button"
              onClick={() => onChangePublic(true)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                isPublic
                  ? "bg-emerald-700 text-white shadow-sm"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Pública</span>
            </button>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
            {isPublic
              ? "Visível em Explorar, buscas e no seu perfil público."
              : "Visível apenas para você no seu caderno pessoal."}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      {confirmMakePublic && needsPublishConfirmation && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-4 text-sm text-amber-950">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Globe className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-semibold">
                  Confirmar publicação pública desta fórmula?
                </p>
                <p className="mt-0.5 text-xs text-amber-900/90">
                  Ao salvar como <strong>Pública</strong>, esta receita ficará
                  visível para qualquer pessoa em Explorar, buscas, página
                  inicial e no seu perfil público.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={onKeepPrivate}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-50"
              >
                Manter privada
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={onConfirmPublicSubmit}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
              >
                <Globe className="h-3.5 w-3.5" />
                {isPending ? "Publicando..." : "Confirmar e tornar pública"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-stone-100 pt-4">
        <Link
          href={cancelHref}
          className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50"
        >
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {isPending
            ? "Salvando revisão..."
            : mode === "create"
              ? forkSourceId
                ? "Salvar Fork no Meu Caderno (v1)"
                : "Criar Fórmula (v1)"
              : `Salvar Nova Versão (v${nextVersionNumber})`}
        </button>
      </div>
    </section>
  );
}
