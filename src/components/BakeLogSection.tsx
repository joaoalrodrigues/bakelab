"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Flame, GitCommitHorizontal, Send, Trash2, User } from "lucide-react";
import type { AuthUser } from "@/lib/auth";
import { addBakeLogAction, deleteBakeLogAction } from "@/app/actions";
import { BAKE_OUTCOMES } from "@/lib/constants";

interface BakeLogEntry {
  id: string;
  authorId: string | null;
  authorName: string | null;
  authorUsername: string | null;
  versionId: string | null;
  versionNumber: number;
  outcome: string;
  notes: string;
  bakedAt: string;
}

interface VersionOption {
  id: string;
  versionNumber: number;
  commitMessage: string;
}

interface BakeLogSectionProps {
  recipeId: string;
  currentVersionNumber: number;
  currentUser: AuthUser | null;
  isRecipeOwner: boolean;
  versions: VersionOption[];
  logs: BakeLogEntry[];
}

const OUTCOME_STYLE: Record<string, { label: string; badge: string }> = {
  excelente: {
    label: "Excelente",
    badge: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  sucesso: {
    label: "Bom resultado",
    badge: "border-sky-200 bg-sky-50 text-sky-800",
  },
  ajuste: {
    label: "Precisa ajuste",
    badge: "border-amber-200 bg-amber-50 text-amber-800",
  },
  falha: {
    label: "Não deu certo",
    badge: "border-rose-200 bg-rose-50 text-rose-800",
  },
};

function formatDateTimePt(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function BakeLogSection({
  recipeId,
  currentVersionNumber,
  currentUser,
  isRecipeOwner,
  versions,
  logs,
}: BakeLogSectionProps) {
  const [notes, setNotes] = useState("");
  const [outcome, setOutcome] = useState<string>("sucesso");
  const [selectedVersionNumber, setSelectedVersionNumber] = useState<number>(
    currentVersionNumber
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const matchedVersion = versions.find(
      (v) => v.versionNumber === selectedVersionNumber
    );

    startTransition(async () => {
      const res = await addBakeLogAction(recipeId, {
        versionId: matchedVersion?.id ?? null,
        versionNumber: selectedVersionNumber,
        outcome,
        notes,
      });

      if (!res.ok) {
        setError(res.error ?? "Erro ao registrar fornada.");
        return;
      }

      setNotes("");
    });
  };

  const handleDelete = (logId: string) => {
    startTransition(async () => {
      await deleteBakeLogAction(recipeId, logId);
    });
  };

  return (
    <section className="rounded-xl border border-stone-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-amber-700" />
          <h2 className="text-base font-semibold text-zinc-900">
            Diário de Fornada
          </h2>
          <span className="rounded-full bg-stone-200/80 px-2 py-0.5 font-mono text-xs font-medium text-zinc-700">
            {logs.length}
          </span>
        </div>
        <p className="text-xs text-zinc-500">
          Notas rápidas sobre forno, miolo, fermentação e resultados reais
        </p>
      </div>

      <div className="p-5">
        {/* New Bake Log Form (authenticated users only) */}
        {currentUser ? (
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-stone-200 bg-stone-50/60 p-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-zinc-600">
                  Versão assada:
                </span>
                <select
                  value={selectedVersionNumber}
                  onChange={(e) => setSelectedVersionNumber(Number(e.target.value))}
                  className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-zinc-800 focus:border-amber-600 focus:outline-none"
                >
                  {versions.map((v) => (
                    <option key={v.id} value={v.versionNumber}>
                      v{v.versionNumber}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {BAKE_OUTCOMES.map((item) => {
                  const active = outcome === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setOutcome(item.value)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-100"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-3">
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex: Temperatura ambiente 27°C, reduzi a fermentação em massa em 30 min. Pestana abriu bem e miolo ficou leve..."
                className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
              />
            </div>

            {error && (
              <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-zinc-500">
                Publicando como{" "}
                <Link
                  href={`/perfil/${encodeURIComponent(currentUser.username)}`}
                  className="font-mono font-semibold text-zinc-700 transition-colors hover:text-amber-800 hover:underline"
                >
                  @{currentUser.username}
                </Link>
              </span>
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {isPending ? "Salvando..." : "Registrar Fornada"}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/70 p-4 sm:flex-row sm:items-center">
            <p className="text-sm text-zinc-600">
              Entre ou crie uma conta gratuita para registrar suas anotações de
              fornada nesta receita.
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                href={`/login?next=${encodeURIComponent(`/recipes/${recipeId}`)}`}
                className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100"
              >
                Entrar
              </Link>
              <Link
                href={`/cadastro?next=${encodeURIComponent(`/recipes/${recipeId}`)}`}
                className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
              >
                Criar conta
              </Link>
            </div>
          </div>
        )}

        {/* Entries Timeline */}
        <div className="mt-5 space-y-3">
          {logs.length === 0 ? (
            <p className="py-4 text-center text-sm text-zinc-500">
              Nenhuma fornada registrada ainda. Adicione sua primeira observação acima!
            </p>
          ) : (
            logs.map((log) => {
              const style = OUTCOME_STYLE[log.outcome] ?? OUTCOME_STYLE.sucesso;
              const isOwnLog = Boolean(
                currentUser && log.authorId && log.authorId === currentUser.id
              );
              const canDelete = Boolean(
                currentUser &&
                  (log.authorId === currentUser.id || isRecipeOwner)
              );

              return (
                <div
                  key={log.id}
                  className={`group rounded-lg border p-4 transition-colors ${
                    isOwnLog
                      ? "border-amber-300 bg-amber-50/45 ring-1 ring-amber-200/60 hover:border-amber-400"
                      : "border-stone-200 bg-white hover:border-stone-300"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {isOwnLog && (
                        <span className="rounded-md border border-amber-300 bg-amber-100/80 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                          Sua fornada
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 font-mono text-xs font-semibold text-zinc-800">
                        <GitCommitHorizontal className="h-3.5 w-3.5 text-amber-700" />
                        v{log.versionNumber}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${style.badge}`}
                      >
                        {style.label}
                      </span>
                      {log.authorUsername && (
                        <Link
                          href={`/perfil/${encodeURIComponent(log.authorUsername)}`}
                          className="inline-flex items-center gap-1 font-mono text-xs text-zinc-600 transition-colors hover:text-amber-800 hover:underline"
                        >
                          <User className="h-3 w-3 text-zinc-400" />@
                          {log.authorUsername}
                        </Link>
                      )}
                      <span className="text-xs text-zinc-400">
                        {formatDateTimePt(log.bakedAt)}
                      </span>
                    </div>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(log.id)}
                        disabled={isPending}
                        title="Remover anotação"
                        className="rounded p-1 text-zinc-400 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-600 focus:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-700">
                    {log.notes}
                  </p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
