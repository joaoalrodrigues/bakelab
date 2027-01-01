"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { buildLocalizedPath, LOCALE_META, type AppLocale } from "@/i18n/routing";
import { formatDateTime, parseLocaleNumber } from "@/lib/locale-format";
import { formatMultiplier } from "@/lib/formula";
import {
  ArrowDownUp,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  GitCommitHorizontal,
  GitFork,
  Hourglass,
  Lock,
  Plus,
  Scale,
  Send,
  Sparkles,
  Thermometer,
  Trash2,
  User,
  X,
} from "lucide-react";
import type { AuthUser } from "@/lib/auth";
import { addBakeLogAction, deleteBakeLogAction } from "@/app/actions";
import {
  BAKE_PHOTO_CAPTION_MAX_LENGTH,
  formatBakeMinutes,
  formatTempC,
  getBakeLogPhotoPermissions,
  getEffectiveBakeLogPhotos,
  type BakeLogEntry,
  type BakeLogPhotoEntry,
} from "@/lib/bake-log";
import {
  getBakePhotoResizePreset,
  resizeImageFileToDataUrl,
} from "@/lib/client-image";
import { BAKE_OUTCOMES, isProPlan } from "@/lib/constants";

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

const OUTCOME_BADGE: Record<string, string> = {
  excelente: "border-emerald-200 bg-emerald-50 text-emerald-800",
  sucesso: "border-sky-200 bg-sky-50 text-sky-800",
  ajuste: "border-amber-200 bg-amber-50 text-amber-800",
  falha: "border-rose-200 bg-rose-50 text-rose-800",
};

const SCALE_PRESET_VALUES = [0.5, 1, 1.5, 2, 3];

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
  const locale = useLocale() as AppLocale;
  const intlLocale = LOCALE_META[locale].intlLocale;
  const t = useTranslations("bakeLog");
  const tOutcomes = useTranslations("outcomes");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);

  const isPro = isProPlan(currentUser?.plan);
  const maxPhotos = getBakeLogPhotoPermissions(currentUser?.plan, 0).maxPhotos;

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
  const [draftPhotos, setDraftPhotos] = useState<
    Array<{ url: string; caption: string }>
  >([]);
  const [photoUrlInput, setPhotoUrlInput] = useState("");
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
  const [lightbox, setLightbox] = useState<{
    photos: BakeLogPhotoEntry[];
    index: number;
    header: string;
  } | null>(null);

  useEffect(() => {
    setSelectedVersionNumber(activeVersionNumber);
    setVersionFilter(String(activeVersionNumber));
  }, [activeVersionNumber]);

  useEffect(() => {
    if (!lightbox) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLightbox(null);
      } else if (event.key === "ArrowLeft" && lightbox.photos.length > 1) {
        setLightbox((prev) =>
          prev
            ? {
                ...prev,
                index:
                  (prev.index - 1 + prev.photos.length) % prev.photos.length,
              }
            : null
        );
      } else if (event.key === "ArrowRight" && lightbox.photos.length > 1) {
        setLightbox((prev) =>
          prev
            ? {
                ...prev,
                index: (prev.index + 1) % prev.photos.length,
              }
            : null
        );
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightbox]);

  const resetForm = () => {
    setOutcome("");
    setOvenTempC("");
    setBakeTimeMinutes("");
    setFermentationTime("");
    setAmbientTempC("");
    setDoughTempC("");
    setScaleUsed("");
    setDraftPhotos([]);
    setPhotoUrlInput("");
    setNotes("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const photoPermissions = getBakeLogPhotoPermissions(
    currentUser?.plan,
    draftPhotos.length
  );

  const handlePhotoFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const remainingSlots = photoPermissions.remainingSlots;
    if (remainingSlots <= 0) {
      setError(t("photoLimitReached", { max: photoPermissions.maxPhotos }));
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setError(null);
    setSuccessMessage(null);
    setIsProcessingPhoto(true);
    try {
      const preset = getBakePhotoResizePreset(isPro);
      const selectedFiles = files.slice(0, remainingSlots);
      const processed: Array<{ url: string; caption: string }> = [];

      for (const file of selectedFiles) {
        const resizedDataUrl = await resizeImageFileToDataUrl(file, {
          ...preset,
          locale,
        });
        processed.push({ url: resizedDataUrl, caption: "" });
      }

      setDraftPhotos((prev) => [...prev, ...processed].slice(0, maxPhotos));
      if (files.length > remainingSlots) {
        setError(t("photoLimitReached", { max: maxPhotos }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("photoLoadError"));
    } finally {
      setIsProcessingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleAddPhotoUrl = () => {
    const trimmed = photoUrlInput.trim();
    if (!trimmed) return;
    if (draftPhotos.length >= maxPhotos) {
      setError(t("photoLimitReached", { max: maxPhotos }));
      return;
    }
    setError(null);
    setSuccessMessage(null);
    setDraftPhotos((prev) => [...prev, { url: trimmed, caption: "" }]);
    setPhotoUrlInput("");
  };

  const handleRemoveDraftPhoto = (index: number) => {
    setDraftPhotos((prev) => prev.filter((_, idx) => idx !== index));
    setError(null);
  };

  const handleUpdateDraftCaption = (index: number, caption: string) => {
    setDraftPhotos((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, caption } : item))
    );
  };

  const normalizeOptionalTemp = (raw: string): number | string | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed = parseLocaleNumber(trimmed, intlLocale);
    return parsed !== null ? parsed : trimmed;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || isPending || isProcessingPhoto) {
      return;
    }

    setError(null);
    setSuccessMessage(null);

    if (!outcome.trim()) {
      setError(t("outcomeRequiredError"));
      return;
    }

    const matchedVersion = versions.find(
      (v) => v.versionNumber === selectedVersionNumber
    );

    const pendingPhotos = [...draftPhotos];
    const extraUrl = photoUrlInput.trim();
    if (extraUrl && pendingPhotos.length < maxPhotos) {
      pendingPhotos.push({ url: extraUrl, caption: "" });
    }

    submittingRef.current = true;
    startTransition(async () => {
      try {
        const res = await addBakeLogAction(recipeId, {
          versionId: matchedVersion?.id ?? null,
          versionNumber: selectedVersionNumber,
          outcome,
          ovenTempC: normalizeOptionalTemp(ovenTempC),
          bakeTimeMinutes: normalizeOptionalTemp(bakeTimeMinutes),
          fermentationTime,
          ambientTempC: normalizeOptionalTemp(ambientTempC),
          doughTempC: normalizeOptionalTemp(doughTempC),
          scaleUsed,
          photoUrl: pendingPhotos[0]?.url ?? "",
          photos: pendingPhotos.map((p) => ({
            url: p.url,
            caption: p.caption.trim() || null,
          })),
          notes,
        });

        if (!res.ok) {
          setError(res.error ?? t("saveError"));
          return;
        }

        resetForm();
        setSuccessMessage(t("saveSuccess"));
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
        setError(res.error ?? t("deleteError"));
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

  const returnPath = buildLocalizedPath(
    locale,
    activeVersionNumber !== currentVersionNumber
      ? `/recipes/${recipeId}?v=${activeVersionNumber}`
      : `/recipes/${recipeId}`
  );
  const forkHref = currentUser
    ? {
        pathname: "/recipes/new" as const,
        query:
          activeVersionNumber !== currentVersionNumber
            ? { forkFrom: recipeId, version: String(activeVersionNumber) }
            : { forkFrom: recipeId },
      }
    : {
        pathname: "/login" as const,
        query: { next: returnPath },
      };

  return (
    <section
      id="diario-fornada"
      className="rounded-xl border border-stone-200 bg-white shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <Flame className="h-4 w-4 text-amber-700" />
          <h2 className="text-base font-semibold text-zinc-900">
            {t("title")}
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
              ? t("ownerBadge")
              : t("authorBadge", {
                  author: recipeAuthorUsername
                    ? `@${recipeAuthorUsername}`
                    : t("authorFallback"),
                })}
          </span>
        </div>
        <p className="text-xs text-zinc-500">
          {isRecipeOwner ? t("subtitleOwner") : t("subtitleVisitor")}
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
                  {t("testedVersion")}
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
                <span className="block text-xs font-medium text-zinc-700">
                  {t("outcomeLabel")}{" "}
                  <span className="text-rose-600" aria-hidden="true">*</span>
                  <span className="ml-1 font-normal text-zinc-500">
                    ({t("outcomeRequiredHint")})
                  </span>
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
                        {tOutcomes(item.value)}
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
                  {t("ovenTempLabel")}
                </label>
                <div className="flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                  <input
                    id="bake-oven-temp"
                    type="text"
                    inputMode="decimal"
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
                  {t("bakeTimeLabel")}
                </label>
                <div className="flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                  <input
                    id="bake-time-minutes"
                    type="text"
                    inputMode="numeric"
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
                  {t("fermentationLabel")}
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
                  placeholder={t("fermentationPlaceholder")}
                  className="min-h-[44px] w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none sm:min-h-0 sm:text-sm"
                />
              </div>

              {/* Temperatura ambiente */}
              <div>
                <label
                  htmlFor="bake-ambient-temp"
                  className="mb-1 block text-xs font-medium text-zinc-600"
                >
                  {t("ambientTempLabel")}
                </label>
                <div className="flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                  <input
                    id="bake-ambient-temp"
                    type="text"
                    inputMode="decimal"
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
                  {t("doughTempLabel")}
                </label>
                <div className="flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                  <input
                    id="bake-dough-temp"
                    type="text"
                    inputMode="decimal"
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
                  {t("scaleUsedLabel")}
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
                  placeholder={t("scaleUsedPlaceholder")}
                  className="min-h-[44px] w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none sm:min-h-0 sm:text-sm"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {SCALE_PRESET_VALUES.map((val) => {
                    const preset = formatMultiplier(val, intlLocale);
                    return (
                      <button
                        key={val}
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
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Foto(s) do resultado + Observações */}
            <div className="space-y-3">
              <div>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-xs font-medium text-zinc-600">
                    {isPro ? t("photosLabelPro") : t("photoLabel")}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-500">
                    {t("photoCounter", {
                      count: draftPhotos.length,
                      max: maxPhotos,
                    })}
                  </span>
                </div>

                {photoPermissions.canAddPhoto && (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      multiple={photoPermissions.allowMultiple}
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
                      {isProcessingPhoto
                        ? t("processingPhoto")
                        : isPro && draftPhotos.length > 0
                          ? t("addMorePhotos")
                          : t("uploadPhoto")}
                    </button>

                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <input
                        type="url"
                        value={photoUrlInput}
                        onChange={(e) => {
                          setPhotoUrlInput(e.target.value);
                          setSuccessMessage(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && photoUrlInput.trim()) {
                            e.preventDefault();
                            handleAddPhotoUrl();
                          }
                        }}
                        placeholder={t("photoUrlPlaceholder")}
                        className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none sm:min-h-0 sm:text-sm"
                      />
                      {photoUrlInput.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={handleAddPhotoUrl}
                          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100 sm:min-h-0 sm:min-w-0"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{t("addPhotoUrlButton")}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {!isPro && (
                  <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                    <Sparkles className="h-3 w-3 shrink-0 text-amber-600" />
                    <span>{t("proMultiPhotoHint")}</span>
                    <Link
                      href="/planos"
                      className="font-semibold text-amber-800 underline hover:text-amber-900"
                    >
                      FornoLab PRO
                    </Link>
                  </p>
                )}

                {draftPhotos.length > 0 && (
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {draftPhotos.map((photo, idx) => (
                      <div
                        key={`${idx}-${photo.url.slice(0, 32)}`}
                        className="flex items-start gap-2.5 rounded-lg border border-stone-200 bg-white p-2"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo.url}
                          alt={t("photoPreviewAlt")}
                          className="h-16 w-16 shrink-0 rounded-md object-cover"
                        />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <span className="block truncate text-[11px] text-zinc-500">
                            {photo.url.startsWith("data:image/")
                              ? t("photoAttached")
                              : t("photoUrlReady")}
                          </span>
                          <input
                            type="text"
                            maxLength={BAKE_PHOTO_CAPTION_MAX_LENGTH}
                            value={photo.caption}
                            onChange={(e) =>
                              handleUpdateDraftCaption(idx, e.target.value)
                            }
                            placeholder={t("photoCaptionPlaceholder")}
                            className="min-h-[44px] w-full rounded-md border border-stone-200 bg-stone-50/60 px-2.5 py-1 text-base text-zinc-800 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none sm:min-h-0 sm:text-xs"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveDraftPhoto(idx)}
                          aria-label={t("removePhoto")}
                          title={t("removePhoto")}
                          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-rose-600 hover:bg-rose-50 sm:min-h-0 sm:min-w-0 sm:p-1.5"
                        >
                          <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="bake-notes"
                  className="mb-1 block text-xs font-medium text-zinc-600"
                >
                  {t("notesLabel")}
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
                  placeholder={t("notesPlaceholder")}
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
                  aria-label={t("closeNotice")}
                  className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-xs text-zinc-500">
                {t("postingAs")}{" "}
                <Link
                  href={{
                    pathname: "/perfil/[username]",
                    params: { username: currentUser?.username ?? "" },
                  }}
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
                {isPending ? t("saving") : t("submit")}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/70 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5 text-sm text-zinc-600">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-medium text-zinc-800">
                  {t("ownerOnlyTitle")}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {t("ownerOnlyDescPrefix")}{" "}
                  <a
                    href="#comentarios-formula"
                    className="font-medium text-amber-800 underline hover:text-amber-900"
                  >
                    {t("commentsLink")}
                  </a>{" "}
                  {t("ownerOnlyDescSuffix")}
                </p>
              </div>
            </div>
            <Link
              href={forkHref}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 sm:min-h-0 sm:py-1.5"
            >
              <GitFork className="h-3.5 w-3.5 text-amber-300" />
              {currentUser ? t("forkAndDiary") : t("loginToFork")}
            </Link>
          </div>
        )}

        {/* Filter & Chronological Order Controls */}
        {logs.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-zinc-500">
                {t("compareLabel")}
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
                {t("allVersions", { count: logs.length })}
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
              {sortOrder === "desc" ? t("sortNewest") : t("sortOldest")}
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
                    ? t("emptyOwner")
                    : t("emptyVisitor")
                  : t("emptyVersion", { version: versionFilter })}
              </p>
              {logs.length > 0 && versionFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => setVersionFilter("all")}
                  className="mt-2 text-xs font-semibold text-amber-800 underline hover:text-amber-900"
                >
                  {t("viewOtherVersions", { count: logs.length })}
                </button>
              )}
            </div>
          ) : (
            displayedLogs.map((log) => {
              const badgeClass =
                OUTCOME_BADGE[log.outcome] ?? OUTCOME_BADGE.sucesso;
              const outcomeText =
                log.outcome in OUTCOME_BADGE
                  ? tOutcomes(log.outcome as keyof typeof OUTCOME_BADGE)
                  : tOutcomes("sucesso");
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
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}
                      >
                        {outcomeText}
                      </span>
                      {isLegacyCommunityLog && (
                        <span className="rounded-md border border-stone-200 bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600">
                          {t("legacyCommunityBadge")}
                        </span>
                      )}
                      {log.authorUsername && (
                        <Link
                          href={{
                            pathname: "/perfil/[username]",
                            params: { username: log.authorUsername },
                          }}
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
                        {formatDateTime(log.bakedAt, intlLocale)}
                      </time>
                    </div>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(log.id)}
                        disabled={isPending}
                        title={t("removeTitle")}
                        aria-label={t("removeAria")}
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
                          <span className="text-zinc-500">{t("metricOven")}</span>
                          <strong className="font-mono font-semibold text-zinc-900">
                            {formatTempC(log.ovenTempC, intlLocale)}
                          </strong>
                        </span>
                      )}
                      {log.bakeTimeMinutes !== null && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-xs text-zinc-700">
                          <Clock className="h-3.5 w-3.5 text-amber-700" />
                          <span className="text-zinc-500">{t("metricTime")}</span>
                          <strong className="font-mono font-semibold text-zinc-900">
                            {formatBakeMinutes(log.bakeTimeMinutes)}
                          </strong>
                        </span>
                      )}
                      {log.fermentationTime && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-xs text-zinc-700">
                          <Hourglass className="h-3.5 w-3.5 text-amber-700" />
                          <span className="text-zinc-500">
                            {t("metricFermentation")}
                          </span>
                          <strong className="font-medium text-zinc-900">
                            {log.fermentationTime}
                          </strong>
                        </span>
                      )}
                      {log.ambientTempC !== null && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-xs text-zinc-700">
                          <Thermometer className="h-3.5 w-3.5 text-sky-700" />
                          <span className="text-zinc-500">
                            {t("metricAmbient")}
                          </span>
                          <strong className="font-mono font-semibold text-zinc-900">
                            {formatTempC(log.ambientTempC, intlLocale)}
                          </strong>
                        </span>
                      )}
                      {log.doughTempC !== null && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-xs text-zinc-700">
                          <Thermometer className="h-3.5 w-3.5 text-emerald-700" />
                          <span className="text-zinc-500">{t("metricDough")}</span>
                          <strong className="font-mono font-semibold text-zinc-900">
                            {formatTempC(log.doughTempC, intlLocale)}
                          </strong>
                        </span>
                      )}
                      {log.scaleUsed && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-xs text-zinc-700">
                          <Scale className="h-3.5 w-3.5 text-zinc-600" />
                          <span className="text-zinc-500">{t("metricScale")}</span>
                          <strong className="font-mono font-semibold text-zinc-900">
                            {log.scaleUsed}
                          </strong>
                        </span>
                      )}
                    </div>
                  )}

                  {/* Photos + Notes */}
                  {(() => {
                    const effectivePhotos = getEffectiveBakeLogPhotos(log);
                    if (
                      effectivePhotos.length === 0 &&
                      log.notes.trim().length === 0
                    ) {
                      return null;
                    }
                    const lightboxHeader = `v${log.versionNumber} · ${outcomeText} · ${formatDateTime(log.bakedAt, intlLocale)}`;
                    const isSinglePhoto = effectivePhotos.length === 1;

                    return (
                      <div
                        className={`mt-3 flex flex-col gap-3 ${
                          isSinglePhoto ? "sm:flex-row sm:items-start" : ""
                        }`}
                      >
                        {effectivePhotos.length > 0 && (
                          <div
                            className={
                              isSinglePhoto
                                ? "w-fit shrink-0"
                                : "grid grid-cols-2 gap-2 sm:grid-cols-3"
                            }
                          >
                            {effectivePhotos.map((photo, photoIdx) => (
                              <button
                                key={photo.id || photoIdx}
                                type="button"
                                onClick={() =>
                                  setLightbox({
                                    photos: effectivePhotos,
                                    index: photoIdx,
                                    header: lightboxHeader,
                                  })
                                }
                                className={`group/img relative overflow-hidden rounded-lg border border-stone-200 bg-stone-100 text-left focus:outline-none focus:ring-2 focus:ring-amber-600 ${
                                  isSinglePhoto ? "block w-fit" : "block w-full"
                                }`}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={photo.url}
                                  alt={
                                    photo.caption ||
                                    t("photoAlt", {
                                      version: log.versionNumber,
                                    })
                                  }
                                  className={
                                    isSinglePhoto
                                      ? "h-28 w-36 object-cover transition-transform group-hover/img:scale-105"
                                      : "aspect-[4/3] w-full object-cover transition-transform group-hover/img:scale-105"
                                  }
                                />
                                {photo.caption && (
                                  <span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-2 py-0.5 text-[11px] text-white">
                                    {photo.caption}
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                        {log.notes.trim().length > 0 && (
                          <p className="min-w-0 flex-1 whitespace-pre-wrap text-sm leading-relaxed text-zinc-700">
                            {log.notes}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </article>
              );
            })
          )}
        </div>
      </div>

      {/* Photo Lightbox Modal with Gallery Navigation */}
      {lightbox && lightbox.photos[lightbox.index] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("lightboxAria")}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-stone-200 px-4 py-2.5">
              <div className="min-w-0">
                <span className="block truncate text-xs font-medium text-zinc-700">
                  {lightbox.header}
                </span>
                {lightbox.photos.length > 1 && (
                  <span className="font-mono text-[11px] text-zinc-500">
                    {lightbox.index + 1} / {lightbox.photos.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label={t("closePhotoAria")}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-stone-100 hover:text-zinc-900 sm:min-h-0 sm:min-w-0 sm:p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative flex flex-1 items-center justify-center bg-stone-950 p-2">
              {lightbox.photos.length > 1 && (
                <button
                  type="button"
                  aria-label={t("prevPhotoAria")}
                  onClick={() =>
                    setLightbox((prev) =>
                      prev
                        ? {
                            ...prev,
                            index:
                              (prev.index - 1 + prev.photos.length) %
                              prev.photos.length,
                          }
                        : null
                    )
                  }
                  className="absolute left-2 z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/85"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightbox.photos[lightbox.index].url}
                alt={
                  lightbox.photos[lightbox.index].caption || lightbox.header
                }
                className="max-h-[72vh] w-auto max-w-full rounded object-contain"
              />

              {lightbox.photos.length > 1 && (
                <button
                  type="button"
                  aria-label={t("nextPhotoAria")}
                  onClick={() =>
                    setLightbox((prev) =>
                      prev
                        ? {
                            ...prev,
                            index: (prev.index + 1) % prev.photos.length,
                          }
                        : null
                    )
                  }
                  className="absolute right-2 z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/85"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}
            </div>

            {lightbox.photos[lightbox.index].caption && (
              <div className="border-t border-stone-200 bg-stone-50 px-4 py-2.5 text-center text-xs text-zinc-700">
                {lightbox.photos[lightbox.index].caption}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
