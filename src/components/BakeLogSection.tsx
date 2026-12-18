"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownUp,
  Camera,
  CheckCircle2,
  Clock,
  Flame,
  GitCommitHorizontal,
  GitFork,
  Hourglass,
  Lock,
  Scale,
  Send,
  Thermometer,
  Trash2,
  User,
  X,
} from "lucide-react";
import type { AuthUser } from "@/lib/auth";
import { addBakeLogAction, deleteBakeLogAction } from "@/app/actions";
import {
  SCALE_PRESETS,
  formatBakeMinutes,
  formatTempC,
  type BakeLogEntry,
} from "@/lib/bake-log";
import { resizeImageFileToDataUrl } from "@/lib/client-image";
import { BAKE_OUTCOMES } from "@/lib/constants";

interface VersionOption {
  id: string;
  versionNumber: number;
  commitMessage: string;
}

interface BakeLogSectionProps {
  recipeId: string;
  recipeAuthorId: string | null;
  recipeAuthorUsername: string | null;
  activeVersionNumber: number;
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
  recipeAuthorId,
  recipeAuthorUsername,
  activeVersionNumber,
  currentVersionNumber,
  currentUser,
  isRecipeOwner,
  versions,
  logs,
}: BakeLogSectionProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);

  // Form state (only used when isRecipeOwner is true)
  const [selectedVersionNumber, setSelectedVersionNumber] = useState<number>(
    activeVersionNumber
  );
  const [outcome, setOutcome] = useState<string>("");
  const [ovenTempC, setOvenTempC] = useState("");
  const [bakeTimeMinutes, setBakeTimeMinutes] = useState("");
  const [fermentationTime, setFermentationTime] = useState("");
  const [ambientTempC, setAmbientTempC] = useState("");
  const [doughTempC, setDoughTempC] = useState("");
  const [scaleUsed, setScaleUsed] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Timeline filters & sorting (default to opened version)
  const [versionFilter, setVersionFilter] = useState<string>(
    String(activeVersionNumber)
  );
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    src: string;
    caption: string;
  } | null>(null);

  useEffect(() => {
    setSelectedVersionNumber(activeVersionNumber);
    setVersionFilter(String(activeVersionNumber));
  }, [activeVersionNumber]);

  const resetForm = () => {
    setOutcome("");
    setOvenTempC("");
    setBakeTimeMinutes("");
    setFermentationTime("");
    setAmbientTempC("");
    setDoughTempC("");
    setScaleUsed("");
    setPhotoUrl("");
    setNotes("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handlePhotoFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setSuccessMessage(null);
    setIsProcessingPhoto(true);
    try {
      const resizedDataUrl = await resizeImageFileToDataUrl(file, {
        maxDimension: 1200,
        quality: 0.82,
        maxDataUrlLength: 680_000,
      });
      setPhotoUrl(resizedDataUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar a foto selecionada."
      );
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || isPending || isProcessingPhoto) {
      return;
    }

    setError(null);
    setSuccessMessage(null);

    const matchedVersion = versions.find(
      (v) => v.versionNumber === selectedVersionNumber
    );

    submittingRef.current = true;
    startTransition(async () => {
      try {
        const res = await addBakeLogAction(recipeId, {
          versionId: matchedVersion?.id ?? null,
          versionNumber: selectedVersionNumber,
          outcome,
          ovenTempC,
          bakeTimeMinutes,
          fermentationTime,
          ambientTempC,
          doughTempC,
          scaleUsed,
          photoUrl,
          notes,
        });

        if (!res.ok) {
          setError(res.error ?? "Erro ao registrar fornada.");
          return;
        }

        resetForm();
        setSuccessMessage(
          "Fornada registrada no diário! Formulário limpo para um novo registro."
        );
        router.refresh();
      } finally {
        submittingRef.current = false;
      }
    });
  };

  const handleDelete = (logId: string) => {
    setError(null);
    startTransition(async () => {
      const res = await deleteBakeLogAction(recipeId, logId);
      if (!res.ok) {
        setError(res.error ?? "Não foi possível remover o registro.");
        return;
      }
      router.refresh();
    });
  };

  const availableLoggedVersions = useMemo(() => {
    const nums = new Set<number>(logs.map((l) => l.versionNumber));
    return Array.from(nums).sort((a, b) => b - a);
  }, [logs]);

  const displayedLogs = useMemo(() => {
    const filtered =
      versionFilter === "all"
        ? logs
        : logs.filter((l) => String(l.versionNumber) === versionFilter);

    return [...filtered].sort((a, b) => {
      const diff =
        new Date(a.bakedAt).getTime() - new Date(b.bakedAt).getTime();
      return sortOrder === "asc" ? diff : -diff;
    });
  }, [logs, sortOrder, versionFilter]);

  const returnPath =
    activeVersionNumber !== currentVersionNumber
      ? `/recipes/${recipeId}?v=${activeVersionNumber}`
      : `/recipes/${recipeId}`;
  const forkHref = currentUser
    ? `/recipes/new?forkFrom=${recipeId}${
        activeVersionNumber !== currentVersionNumber
          ? `&version=${activeVersionNumber}`
          : ""
      }`
    : `/login?next=${encodeURIComponent(returnPath)}`;

  return (
    <section
      id="diario-fornada"
      className="rounded-xl border border-stone-200 bg-white shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <Flame className="h-4 w-4 text-amber-700" />
          <h2 className="text-base font-semibold text-zinc-900">
            Diário de Fornada
          </h2>
          {versionFilter !== "all" && (
            <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-xs font-semibold text-amber-900">
              v{versionFilter}
            </span>
          )}
          <span className="rounded-full bg-stone-200/80 px-2 py-0.5 font-mono text-xs font-medium text-zinc-700 tabular-nums">
            {displayedLogs.length}
          </span>
          <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900">
            {isRecipeOwner
              ? "Seu diário"
              : `Diário de ${recipeAuthorUsername ? `@${recipeAuthorUsername}` : "autor"}`}
          </span>
        </div>
        <p className="text-xs text-zinc-500">
          {isRecipeOwner
            ? "Registre parâmetros de forno, fermentação, foto e compare versões"
            : "Histórico técnico de fornadas do dono desta fórmula"}
        </p>
      </div>

      <div className="p-4 sm:p-5">
        {isRecipeOwner ? (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-xl border border-stone-200 bg-stone-50/60 p-4"
          >
            {/* Versão + Avaliação */}
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="bake-version-select"
                  className="text-xs font-medium text-zinc-700"
                >
                  Versão testada:
                </label>
                <select
                  id="bake-version-select"
                  value={selectedVersionNumber}
                  onChange={(e) => {
                    setSelectedVersionNumber(Number(e.target.value));
                    setSuccessMessage(null);
                  }}
                  className="min-h-[44px] rounded-lg border border-stone-200 bg-white px-3 py-1.5 font-mono text-base font-semibold text-zinc-800 focus:border-amber-600 focus:outline-none sm:min-h-0 sm:py-1 sm:text-xs"
                >
                  {versions.map((v) => (
                    <option key={v.id} value={v.versionNumber}>
                      v{v.versionNumber}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-600 lg:sr-only">
                  Resultado da fornada:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {BAKE_OUTCOMES.map((item) => {
                    const active = outcome === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setOutcome(active ? "" : item.value);
                          setError(null);
                          setSuccessMessage(null);
                        }}
                        className={`min-h-[44px] rounded-full border px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-0 sm:px-2.5 sm:py-1 ${
                          active
                            ? "border-zinc-900 bg-zinc-900 text-white"
                            : "border-stone-200 bg-white text-zinc-700 hover:bg-stone-100"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Campos estruturados opcionais */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {/* Temperatura do forno */}
              <div>
                <label
                  htmlFor="bake-oven-temp"
                  className="mb-1 block text-xs font-medium text-zinc-600"
                >
                  Temperatura do forno
                </label>
                <div className="flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                  <input
                    id="bake-oven-temp"
                    type="number"
                    inputMode="decimal"
                    step="1"
                    min="40"
                    max="550"
                    value={ovenTempC}
                    onChange={(e) => {
                      setOvenTempC(e.target.value);
                      setSuccessMessage(null);
                    }}
                    placeholder="245"
                    className="min-h-[44px] min-w-0 flex-1 bg-transparent px-3 py-1.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:min-h-0 sm:text-sm"
                  />
                  <span className="shrink-0 border-l border-stone-100 px-2.5 text-xs font-medium text-zinc-500">
                    °C
                  </span>
                </div>
              </div>

              {/* Tempo de forno */}
              <div>
                <label
                  htmlFor="bake-time-minutes"
                  className="mb-1 block text-xs font-medium text-zinc-600"
                >
                  Tempo de forno
                </label>
                <div className="flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                  <input
                    id="bake-time-minutes"
                    type="number"
                    inputMode="numeric"
                    step="1"
                    min="1"
                    max="1440"
                    value={bakeTimeMinutes}
                    onChange={(e) => {
                      setBakeTimeMinutes(e.target.value);
                      setSuccessMessage(null);
                    }}
                    placeholder="45"
                    className="min-h-[44px] min-w-0 flex-1 bg-transparent px-3 py-1.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:min-h-0 sm:text-sm"
                  />
                  <span className="shrink-0 border-l border-stone-100 px-2.5 text-xs font-medium text-zinc-500">
                    min
                  </span>
                </div>
              </div>

              {/* Tempo de fermentação */}
              <div>
                <label
                  htmlFor="bake-fermentation"
                  className="mb-1 block text-xs font-medium text-zinc-600"
                >
                  Tempo de fermentação
                </label>
                <input
                  id="bake-fermentation"
                  type="text"
                  maxLength={80}
                  value={fermentationTime}
                  onChange={(e) => {
                    setFermentationTime(e.target.value);
                    setSuccessMessage(null);
                  }}
                  placeholder="Ex: 4h bulk + 14h geladeira"
                  className="min-h-[44px] w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none sm:min-h-0 sm:text-sm"
                />
              </div>

              {/* Temperatura ambiente */}
              <div>
                <label
                  htmlFor="bake-ambient-temp"
                  className="mb-1 block text-xs font-medium text-zinc-600"
                >
                  Temperatura ambiente
                </label>
                <div className="flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                  <input
                    id="bake-ambient-temp"
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    min="-10"
                    max="55"
                    value={ambientTempC}
                    onChange={(e) => {
                      setAmbientTempC(e.target.value);
                      setSuccessMessage(null);
                    }}
                    placeholder="26"
                    className="min-h-[44px] min-w-0 flex-1 bg-transparent px-3 py-1.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:min-h-0 sm:text-sm"
                  />
                  <span className="shrink-0 border-l border-stone-100 px-2.5 text-xs font-medium text-zinc-500">
                    °C
                  </span>
                </div>
              </div>

              {/* Temperatura da massa */}
              <div>
                <label
                  htmlFor="bake-dough-temp"
                  className="mb-1 block text-xs font-medium text-zinc-600"
                >
                  Temperatura da massa
                </label>
                <div className="flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                  <input
                    id="bake-dough-temp"
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    min="-5"
                    max="60"
                    value={doughTempC}
                    onChange={(e) => {
                      setDoughTempC(e.target.value);
                      setSuccessMessage(null);
                    }}
                    placeholder="24"
                    className="min-h-[44px] min-w-0 flex-1 bg-transparent px-3 py-1.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:min-h-0 sm:text-sm"
                  />
                  <span className="shrink-0 border-l border-stone-100 px-2.5 text-xs font-medium text-zinc-500">
                    °C
                  </span>
                </div>
              </div>

              {/* Escala usada */}
              <div>
                <label
                  htmlFor="bake-scale-used"
                  className="mb-1 block text-xs font-medium text-zinc-600"
                >
                  Escala usada
                </label>
                <input
                  id="bake-scale-used"
                  type="text"
                  maxLength={40}
                  value={scaleUsed}
                  onChange={(e) => {
                    setScaleUsed(e.target.value);
                    setSuccessMessage(null);
                  }}
                  placeholder="Ex: 1x, 1.5x, 2 formas"
                  className="min-h-[44px] w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none sm:min-h-0 sm:text-sm"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {SCALE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setScaleUsed(preset);
                        setSuccessMessage(null);
                      }}
                      className={`min-h-[44px] rounded border px-2.5 py-1 font-mono text-xs font-medium transition-colors sm:min-h-0 sm:px-2 sm:py-0.5 sm:text-[11px] ${
                        scaleUsed.trim() === preset
                          ? "border-amber-600 bg-amber-50 text-amber-900"
                          : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-100"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Foto do resultado + Observações */}
            <div className="space-y-3">
              <div>
                <span className="mb-1 block text-xs font-medium text-zinc-600">
                  Foto do resultado (opcional)
                </span>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handlePhotoFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isProcessingPhoto || isPending}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100 disabled:opacity-50 sm:min-h-0"
                  >
                    <Camera className="h-3.5 w-3.5 text-amber-700" />
                    {isProcessingPhoto ? "Processando foto..." : "Enviar foto"}
                  </button>

                  <input
                    type="url"
                    value={photoUrl.startsWith("data:image/") ? "" : photoUrl}
                    onChange={(e) => {
                      setPhotoUrl(e.target.value);
                      setSuccessMessage(null);
                    }}
                    placeholder="Ou cole a URL da foto (https://...)"
                    className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none sm:min-h-0 sm:text-sm"
                  />

                  {photoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoUrl("");
                        if (fileInputRef.current) {
                          fileInputRef.current.value = "";
                        }
                      }}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 sm:min-h-0"
                    >
                      <X className="h-3.5 w-3.5" />
                      Remover foto
                    </button>
                  )}
                </div>

                {photoUrl && (
                  <div className="mt-2 flex items-center gap-3 rounded-lg border border-stone-200 bg-white p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoUrl}
                      alt="Pré-visualização da foto da fornada"
                      className="h-16 w-16 rounded-md object-cover"
                    />
                    <span className="text-xs text-zinc-600">
                      {photoUrl.startsWith("data:image/")
                        ? "Foto anexada e otimizada para o registro."
                        : "URL da foto pronta para salvar."}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="bake-notes"
                  className="mb-1 block text-xs font-medium text-zinc-600"
                >
                  Observações em texto livre (opcional)
                </label>
                <textarea
                  id="bake-notes"
                  rows={2}
                  maxLength={2000}
                  value={notes}
                  onChange={(e) => {
                    setNotes(e.target.value);
                    setSuccessMessage(null);
                  }}
                  placeholder="Ex: Pestana abriu bem nos 18 min iniciais com vapor. Na próxima fornada testar 10 min a menos destampado..."
                  className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none sm:text-sm"
                />
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {error}
              </p>
            )}

            {successMessage && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
              >
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  {successMessage}
                </span>
                <button
                  type="button"
                  onClick={() => setSuccessMessage(null)}
                  aria-label="Fechar aviso"
                  className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-xs text-zinc-500">
                Registrando no seu diário como{" "}
                <Link
                  href={`/perfil/${encodeURIComponent(currentUser?.username ?? "")}`}
                  className="font-mono font-semibold text-zinc-700 transition-colors hover:text-amber-800 hover:underline"
                >
                  @{currentUser?.username}
                </Link>
              </span>
              <button
                type="submit"
                disabled={isPending || isProcessingPhoto}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 sm:min-h-0 sm:px-3.5 sm:py-1.5"
              >
                <Send className="h-3.5 w-3.5" />
                {isPending ? "Salvando..." : "Registrar Fornada"}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/70 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5 text-sm text-zinc-600">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-medium text-zinc-800">
                  Diário exclusivo do dono da fórmula
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Apenas o autor registra fornadas aqui. Faça um fork para
                  manter seu próprio diário ou use os{" "}
                  <a
                    href="#comentarios-formula"
                    className="font-medium text-amber-800 underline hover:text-amber-900"
                  >
                    Comentários
                  </a>{" "}
                  abaixo para dúvidas e impressões.
                </p>
              </div>
            </div>
            <Link
              href={forkHref}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 sm:min-h-0 sm:py-1.5"
            >
              <GitFork className="h-3.5 w-3.5 text-amber-300" />
              {currentUser ? "Fazer Fork e criar meu diário" : "Entrar para fazer Fork"}
            </Link>
          </div>
        )}

        {/* Filter & Chronological Order Controls */}
        {logs.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-zinc-500">
                Comparar:
              </span>
              <button
                type="button"
                onClick={() => setVersionFilter("all")}
                className={`min-h-[44px] rounded-full border px-3 py-1 text-xs font-medium transition-colors sm:min-h-0 sm:px-2.5 sm:py-0.5 ${
                  versionFilter === "all"
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-100"
                }`}
              >
                Todas ({logs.length})
              </button>
              {availableLoggedVersions.map((verNum) => {
                const active = versionFilter === String(verNum);
                return (
                  <button
                    key={verNum}
                    type="button"
                    onClick={() => setVersionFilter(String(verNum))}
                    className={`min-h-[44px] rounded-full border px-3 py-1 font-mono text-xs font-medium transition-colors sm:min-h-0 sm:px-2.5 sm:py-0.5 ${
                      active
                        ? "border-amber-700 bg-amber-50 text-amber-900"
                        : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-100"
                    }`}
                  >
                    v{verNum}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() =>
                setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))
              }
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-stone-100 sm:min-h-0 sm:px-2.5"
            >
              <ArrowDownUp className="h-3.5 w-3.5 text-zinc-500" />
              {sortOrder === "desc" ? "Mais recentes" : "Mais antigas"}
            </button>
          </div>
        )}

        {/* Entries Timeline */}
        <div className="mt-4 space-y-3">
          {displayedLogs.length === 0 ? (
            <div className="py-4 text-center text-sm text-zinc-500">
              <p>
                {logs.length === 0
                  ? isRecipeOwner
                    ? "Nenhuma fornada registrada ainda. Adicione seu primeiro registro acima!"
                    : "O autor ainda não registrou fornadas neste diário."
                  : `Nenhuma fornada registrada para a versão v${versionFilter} ainda.`}
              </p>
              {logs.length > 0 && versionFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => setVersionFilter("all")}
                  className="mt-2 text-xs font-semibold text-amber-800 underline hover:text-amber-900"
                >
                  Ver {logs.length}{" "}
                  {logs.length === 1 ? "fornada" : "fornadas"} de outras versões
                </button>
              )}
            </div>
          ) : (
            displayedLogs.map((log) => {
              const style = OUTCOME_STYLE[log.outcome] ?? OUTCOME_STYLE.sucesso;
              const isOwnLog = Boolean(
                currentUser && log.authorId && log.authorId === currentUser.id
              );
              const isLegacyCommunityLog = Boolean(
                log.authorId &&
                  recipeAuthorId &&
                  log.authorId !== recipeAuthorId
              );
              const canDelete = Boolean(
                currentUser &&
                  (isRecipeOwner ||
                    (log.authorId && log.authorId === currentUser.id))
              );

              const hasMetrics =
                log.ovenTempC !== null ||
                log.bakeTimeMinutes !== null ||
                Boolean(log.fermentationTime) ||
                log.ambientTempC !== null ||
                log.doughTempC !== null ||
                Boolean(log.scaleUsed);

              return (
                <article
                  key={log.id}
                  className={`group rounded-lg border p-4 transition-colors ${
                    isOwnLog
                      ? "border-amber-300 bg-amber-50/40 ring-1 ring-amber-200/60 hover:border-amber-400"
                      : "border-stone-200 bg-white hover:border-stone-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 font-mono text-xs font-semibold text-zinc-800">
                        <GitCommitHorizontal className="h-3.5 w-3.5 text-amber-700" />
                        v{log.versionNumber}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${style.badge}`}
                      >
                        {style.label}
                      </span>
                      {isLegacyCommunityLog && (
                        <span className="rounded-md border border-stone-200 bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600">
                          Registro anterior da comunidade
                        </span>
                      )}
                      {log.authorUsername && (
                        <Link
                          href={`/perfil/${encodeURIComponent(log.authorUsername)}`}
                          className="inline-flex items-center gap-1 font-mono text-xs text-zinc-600 transition-colors hover:text-amber-800 hover:underline"
                        >
                          <User className="h-3 w-3 text-zinc-400" />@
                          {log.authorUsername}
                        </Link>
                      )}
                      <time
                        dateTime={log.bakedAt}
                        className="text-xs text-zinc-500"
                      >
                        {formatDateTimePt(log.bakedAt)}
                      </time>
                    </div>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(log.id)}
                        disabled={isPending}
                        title="Remover registro"
                        aria-label="Remover registro do diário"
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-opacity hover:bg-rose-50 hover:text-rose-600 sm:min-h-0 sm:min-w-0 sm:p-1.5 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                      >
                        <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Structured Parameters at a glance */}
                  {hasMetrics && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {log.ovenTempC !== null && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-xs text-zinc-700">
                          <Flame className="h-3.5 w-3.5 text-amber-700" />
                          <span className="text-zinc-500">Forno:</span>
                          <strong className="font-mono font-semibold text-zinc-900">
                            {formatTempC(log.ovenTempC)}
                          </strong>
                        </span>
                      )}
                      {log.bakeTimeMinutes !== null && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-xs text-zinc-700">
                          <Clock className="h-3.5 w-3.5 text-amber-700" />
                          <span className="text-zinc-500">Tempo:</span>
                          <strong className="font-mono font-semibold text-zinc-900">
                            {formatBakeMinutes(log.bakeTimeMinutes)}
                          </strong>
                        </span>
                      )}
                      {log.fermentationTime && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-xs text-zinc-700">
                          <Hourglass className="h-3.5 w-3.5 text-amber-700" />
                          <span className="text-zinc-500">Fermentação:</span>
                          <strong className="font-medium text-zinc-900">
                            {log.fermentationTime}
                          </strong>
                        </span>
                      )}
                      {log.ambientTempC !== null && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-xs text-zinc-700">
                          <Thermometer className="h-3.5 w-3.5 text-sky-700" />
                          <span className="text-zinc-500">Ambiente:</span>
                          <strong className="font-mono font-semibold text-zinc-900">
                            {formatTempC(log.ambientTempC)}
                          </strong>
                        </span>
                      )}
                      {log.doughTempC !== null && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-xs text-zinc-700">
                          <Thermometer className="h-3.5 w-3.5 text-emerald-700" />
                          <span className="text-zinc-500">Massa:</span>
                          <strong className="font-mono font-semibold text-zinc-900">
                            {formatTempC(log.doughTempC)}
                          </strong>
                        </span>
                      )}
                      {log.scaleUsed && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-xs text-zinc-700">
                          <Scale className="h-3.5 w-3.5 text-zinc-600" />
                          <span className="text-zinc-500">Escala:</span>
                          <strong className="font-mono font-semibold text-zinc-900">
                            {log.scaleUsed}
                          </strong>
                        </span>
                      )}
                    </div>
                  )}

                  {/* Photo + Notes */}
                  {(log.photoUrl || log.notes.trim().length > 0) && (
                    <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start">
                      {log.photoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxPhoto({
                              src: log.photoUrl!,
                              caption: `v${log.versionNumber} · ${style.label} · ${formatDateTimePt(log.bakedAt)}`,
                            })
                          }
                          className="group/img relative w-fit shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-600"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={log.photoUrl}
                            alt={`Resultado da fornada v${log.versionNumber}`}
                            className="h-28 w-36 object-cover transition-transform group-hover/img:scale-105"
                          />
                        </button>
                      )}
                      {log.notes.trim().length > 0 && (
                        <p className="min-w-0 flex-1 whitespace-pre-wrap text-sm leading-relaxed text-zinc-700">
                          {log.notes}
                        </p>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>

      {/* Photo Lightbox Modal */}
      {lightboxPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Foto da fornada ampliada"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-stone-200 px-4 py-2.5">
              <span className="text-xs font-medium text-zinc-700">
                {lightboxPhoto.caption}
              </span>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Fechar foto"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-zinc-500 hover:bg-stone-100 hover:text-zinc-900 sm:min-h-0 sm:min-w-0 sm:p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-stone-950 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxPhoto.src}
                alt={lightboxPhoto.caption}
                className="max-h-[78vh] w-auto max-w-full rounded object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
