"use client";

import { useRef, useState, useTransition } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Eye,
  FileJson,
  Globe,
  Link2,
  Lock,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import type { UserPlan } from "@/lib/constants";
import { formatGrams, formatPct } from "@/lib/formula";
import {
  backupRecipeToImportDraft,
  type ValidatedBackupRecipe,
} from "@/lib/recipe-import/backup-validator";
import type {
  ImportQuotaStatus,
  ParsedImportDraft,
} from "@/lib/recipe-import/types";
import {
  confirmBackupImportAction,
  fetchRecipeFromUrlAction,
  parseRecipeTextAction,
  previewBackupImportAction,
} from "@/app/recipe-import-actions";
import { RecipeImportReview } from "./RecipeImportReview";

interface ImportWorkspaceProps {
  initialQuota: ImportQuotaStatus;
  userPlan: UserPlan;
}

type ImportTab = "text" | "url" | "backup";

interface BackupPreviewState {
  fileName: string;
  rawJson: string;
  schemaVersion: number;
  isLegacyVersionless: boolean;
  exportedAt: string | null;
  recipes: ValidatedBackupRecipe[];
}

const MAX_UPLOAD_BYTES = 1.8 * 1024 * 1024; // Safe under Next.js 2MB server action limit

export function ImportWorkspace({
  initialQuota,
  userPlan,
}: ImportWorkspaceProps) {
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("import");
  const tCommon = useTranslations("common");
  const tCat = useTranslations("categories");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupSavingRef = useRef(false);

  const [quota, setQuota] = useState<ImportQuotaStatus>(initialQuota);
  const [activeTab, setActiveTab] = useState<ImportTab>("text");
  const [rawText, setRawText] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [intendedSourceUrl, setIntendedSourceUrl] = useState<string>("");
  const [urlFallbackOffer, setUrlFallbackOffer] = useState<string | null>(null);
  const [backupPreview, setBackupPreview] = useState<BackupPreviewState | null>(
    null
  );
  const [selectedBackupIndices, setSelectedBackupIndices] = useState<number[]>(
    []
  );
  const [backupSuccess, setBackupSuccess] = useState<
    Array<{ id: string; title: string }>
  >([]);
  const [reviewDraft, setReviewDraft] = useState<ParsedImportDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const switchTab = (next: ImportTab) => {
    setActiveTab(next);
    setError(null);
    setBackupSuccess([]);
    if (next !== "url") {
      setUrlFallbackOffer(null);
    }
  };

  const handleAnalyzeText = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!quota.canImport) {
      setError(t("quotaExceededError", { limit: quota.monthlyLimit ?? 0 }));
      return;
    }

    startTransition(async () => {
      const res = await parseRecipeTextAction({
        rawText,
        locale,
        intendedSourceUrl: intendedSourceUrl.trim() || null,
      });

      if (!res.ok || !res.data) {
        setError(res.error ?? t("analyzeError"));
        return;
      }

      setReviewDraft(res.data);
    });
  };

  const handleFetchUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setUrlFallbackOffer(null);

    if (!quota.canImport) {
      setError(t("quotaExceededError", { limit: quota.monthlyLimit ?? 0 }));
      return;
    }

    startTransition(async () => {
      const res = await fetchRecipeFromUrlAction({
        url: urlInput,
        locale,
      });

      if (!res.ok) {
        setError(res.error);
        setUrlFallbackOffer(res.intendedUrl || urlInput.trim());
        return;
      }

      setReviewDraft(res.data);
    });
  };

  const handleFallbackToPaste = () => {
    if (urlFallbackOffer) {
      setIntendedSourceUrl(urlFallbackOffer);
    }
    setUrlFallbackOffer(null);
    setError(null);
    setActiveTab("text");
  };

  const handleBackupFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError(null);
    setBackupSuccess([]);
    setBackupPreview(null);
    setSelectedBackupIndices([]);

    if (file.size > MAX_UPLOAD_BYTES) {
      setError(t("backupFileTooLarge"));
      return;
    }

    let rawJson = "";
    try {
      rawJson = await file.text();
    } catch {
      setError(t("backupReadError"));
      return;
    }

    startTransition(async () => {
      const res = await previewBackupImportAction({ rawJson, locale });
      if (!res.ok || !res.data) {
        setError(res.error ?? t("backupInvalidError"));
        return;
      }

      setBackupPreview({
        fileName: file.name,
        rawJson,
        schemaVersion: res.data.schemaVersion,
        isLegacyVersionless: res.data.isLegacyVersionless,
        exportedAt: res.data.exportedAt,
        recipes: res.data.recipes,
      });

      // Pre-select non-duplicate recipes by default; duplicates require explicit user opt-in
      const defaultSelected = res.data.recipes
        .filter((r) => !r.isDuplicate)
        .map((r) => r.index);
      setSelectedBackupIndices(defaultSelected);
    });
  };

  const toggleBackupSelection = (index: number) => {
    setSelectedBackupIndices((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  };

  const handleConfirmBackupImport = () => {
    if (
      !backupPreview ||
      selectedBackupIndices.length === 0 ||
      backupSavingRef.current ||
      isPending
    ) {
      return;
    }
    setError(null);

    backupSavingRef.current = true;
    startTransition(async () => {
      try {
        const res = await confirmBackupImportAction({
          rawJson: backupPreview.rawJson,
          selectedIndices: selectedBackupIndices,
          locale,
        });

        if (!res.ok || !res.data) {
          setError(res.error ?? t("saveError"));
          return;
        }

        setQuota(res.data.quota);
        setBackupSuccess(res.data.createdRecipes);
        setBackupPreview(null);
        setSelectedBackupIndices([]);
      } finally {
        backupSavingRef.current = false;
      }
    });
  };

  if (reviewDraft) {
    return (
      <RecipeImportReview
        draft={reviewDraft}
        userPlan={userPlan}
        quota={quota}
        onCancel={() => {
          // Cancelling never creates a recipe and never consumes FREE quota
          setReviewDraft(null);
          setError(null);
        }}
        onSaved={(_recipeId, nextQuota) => {
          setQuota(nextQuota);
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Quota Status Banner */}
      {quota.plan === "PRO" ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-950">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Sparkles className="h-3.5 w-3.5 text-amber-700" />
            {t("quotaProUnlimited")}
          </span>
          <span className="inline-flex items-center gap-1 text-amber-900/90">
            <Lock className="h-3 w-3" />
            {t("importedBornPrivateShort")}
          </span>
        </div>
      ) : (
        <div
          className={`flex flex-col gap-2.5 rounded-xl border px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between ${
            quota.canImport
              ? "border-stone-200 bg-stone-50 text-zinc-700"
              : "border-amber-300 bg-amber-50 text-amber-950"
          }`}
        >
          <div className="space-y-0.5">
            <p className="font-semibold">
              {quota.canImport
                ? t("quotaFreeRemaining", {
                    used: quota.usedThisMonth,
                    limit: quota.monthlyLimit ?? 0,
                  })
                : t("quotaFreeExhaustedTitle", {
                    limit: quota.monthlyLimit ?? 0,
                  })}
            </p>
            <p className="text-zinc-600">
              {quota.canImport
                ? t("quotaCancelFreeHint")
                : t("quotaFreeExhaustedDesc")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <Link
              href="/recipes/new"
              className="inline-flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-medium text-zinc-800 hover:bg-stone-50 sm:min-h-[32px]"
            >
              {t("manualCreateLink")}
            </Link>
            <Link
              href="/planos"
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 font-semibold text-white hover:bg-zinc-800 sm:min-h-[32px]"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              {tCommon("pro")}
            </Link>
          </div>
        </div>
      )}

      {/* Source Tabs */}
      <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
        <div
          role="tablist"
          aria-label={t("sourceTabsAria")}
          className="mb-5 flex flex-wrap gap-2 border-b border-stone-100 pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "text"}
            onClick={() => switchTab("text")}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:min-h-[36px] sm:text-sm ${
              activeTab === "text"
                ? "bg-zinc-900 text-white shadow-sm"
                : "border border-stone-200 bg-white text-zinc-700 hover:bg-stone-50"
            }`}
          >
            <ClipboardPaste
              className={`h-4 w-4 ${activeTab === "text" ? "text-amber-300" : "text-amber-700"}`}
            />
            <span>{t("tabText")}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "url"}
            onClick={() => switchTab("url")}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:min-h-[36px] sm:text-sm ${
              activeTab === "url"
                ? "bg-zinc-900 text-white shadow-sm"
                : "border border-stone-200 bg-white text-zinc-700 hover:bg-stone-50"
            }`}
          >
            <Link2
              className={`h-4 w-4 ${activeTab === "url" ? "text-amber-300" : "text-amber-700"}`}
            />
            <span>{t("tabUrl")}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "backup"}
            onClick={() => switchTab("backup")}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:min-h-[36px] sm:text-sm ${
              activeTab === "backup"
                ? "bg-zinc-900 text-white shadow-sm"
                : "border border-stone-200 bg-white text-zinc-700 hover:bg-stone-50"
            }`}
          >
            <FileJson
              className={`h-4 w-4 ${activeTab === "backup" ? "text-amber-300" : "text-amber-700"}`}
            />
            <span>{t("tabBackup")}</span>
          </button>
        </div>

        {/* Phase 1: Paste Text Form */}
        {activeTab === "text" && (
          <form onSubmit={handleAnalyzeText} className="space-y-4">
            <div>
              <label
                htmlFor="import-paste-textarea"
                className="block text-sm font-semibold text-zinc-900"
              >
                {t("pasteLabel")}
              </label>
              <p className="mt-0.5 text-xs text-zinc-500">{t("pasteHint")}</p>
              <textarea
                id="import-paste-textarea"
                rows={12}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={t("pastePlaceholder")}
                className="mt-2 w-full rounded-xl border border-stone-300 bg-stone-50/40 px-3.5 py-3 text-base leading-relaxed text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:ring-1 focus:ring-amber-600 sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="import-intended-url"
                className="block text-xs font-medium text-zinc-600"
              >
                {t("optionalSourceUrlLabel")}
              </label>
              <input
                id="import-intended-url"
                type="url"
                value={intendedSourceUrl}
                onChange={(e) => setIntendedSourceUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 sm:min-h-[38px] sm:text-sm"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
              >
                {error}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] text-zinc-500">
                {t("noAiDeterministicNote")}
              </p>
              <button
                type="submit"
                disabled={isPending || rawText.trim().length < 5 || !quota.canImport}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-zinc-800 disabled:opacity-50 sm:min-h-[38px]"
              >
                <Wand2 className="h-4 w-4 text-amber-300" />
                <span>{isPending ? t("analyzing") : t("analyzeButton")}</span>
              </button>
            </div>
          </form>
        )}

        {/* Phase 2: URL (schema.org/Recipe JSON-LD) Form */}
        {activeTab === "url" && (
          <form onSubmit={handleFetchUrl} className="space-y-4">
            <div>
              <label
                htmlFor="import-url-input"
                className="block text-sm font-semibold text-zinc-900"
              >
                {t("urlLabel")}
              </label>
              <p className="mt-0.5 text-xs text-zinc-500">{t("urlHint")}</p>
              <div className="mt-2 flex min-h-[44px] items-center rounded-xl border border-stone-300 bg-white px-3 focus-within:border-amber-600 focus-within:ring-1 focus-within:ring-amber-600 sm:min-h-[42px]">
                <Globe className="mr-2 h-4 w-4 shrink-0 text-zinc-400" />
                <input
                  id="import-url-input"
                  type="url"
                  required
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://..."
                  className="min-w-0 flex-1 bg-transparent text-base text-zinc-900 outline-none placeholder:text-zinc-400 sm:text-sm"
                />
              </div>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-600">
              {t("urlSecurityNotice")}
            </div>

            {error && (
              <div
                role="alert"
                className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <p>{error}</p>
                </div>
                {urlFallbackOffer && (
                  <button
                    type="button"
                    onClick={handleFallbackToPaste}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 sm:min-h-[34px]"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5 text-amber-300" />
                    {t("urlFallbackPasteButton")}
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] text-zinc-500">
                {t("urlNoPhotoNotice")}
              </p>
              <button
                type="submit"
                disabled={isPending || urlInput.trim().length < 8 || !quota.canImport}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-zinc-800 disabled:opacity-50 sm:min-h-[38px]"
              >
                <Link2 className="h-4 w-4 text-amber-300" />
                <span>{isPending ? t("urlFetching") : t("urlFetchButton")}</span>
              </button>
            </div>
          </form>
        )}

        {/* Phase 3: Backup JSON Import */}
        {activeTab === "backup" && (
          <div className="space-y-4">
            <div>
              <p className="text-sm font-semibold text-zinc-900">
                {t("backupTitle")}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">
                {t("backupSubtitle")}
              </p>
            </div>

            <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50/70 p-6 text-center">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleBackupFileSelected}
                className="hidden"
              />
              <FileJson className="mx-auto h-7 w-7 text-amber-700" />
              <p className="mt-2 text-xs text-zinc-600">{t("backupDropHint")}</p>
              <button
                type="button"
                disabled={isPending}
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 shadow-sm hover:bg-stone-50 disabled:opacity-50 sm:min-h-[36px] sm:text-sm"
              >
                <Upload className="h-4 w-4 text-amber-700" />
                {isPending ? t("analyzing") : t("backupSelectFile")}
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <p>{error}</p>
              </div>
            )}

            {backupSuccess.length > 0 && (
              <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  <span>
                    {t("backupImportSuccess", { count: backupSuccess.length })}
                  </span>
                </div>
                <ul className="space-y-1 text-xs">
                  {backupSuccess.map((rec) => (
                    <li key={rec.id}>
                      <Link
                        href={{ pathname: "/recipes/[id]", params: { id: rec.id } }}
                        className="font-semibold text-emerald-900 underline hover:text-emerald-700"
                      >
                        {rec.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {backupPreview && (
              <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-zinc-900">
                        {backupPreview.fileName}
                      </p>
                      <span className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-600">
                        v{backupPreview.schemaVersion}
                        {backupPreview.isLegacyVersionless
                          ? ` (${t("backupLegacyTag")})`
                          : ""}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500">
                      {t("backupPreviewCount", {
                        count: backupPreview.recipes.length,
                      })}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedBackupIndices(
                          backupPreview.recipes.map((r) => r.index)
                        )
                      }
                      className="min-h-[44px] rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-stone-100 sm:min-h-[30px]"
                    >
                      {t("backupSelectAll")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedBackupIndices([])}
                      className="min-h-[44px] rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-stone-100 sm:min-h-[30px]"
                    >
                      {t("backupClearSelection")}
                    </button>
                  </div>
                </div>

                {/* Mobile Cards (< md) */}
                <div className="space-y-2.5 md:hidden">
                  {backupPreview.recipes.map((rec) => {
                    const checked = selectedBackupIndices.includes(rec.index);
                    return (
                      <div
                        key={rec.index}
                        className={`rounded-xl border p-3 transition-colors ${
                          checked
                            ? "border-amber-300 bg-amber-50/40"
                            : "border-stone-200 bg-stone-50/40"
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => toggleBackupSelection(rec.index)}
                            aria-pressed={checked}
                            className={`flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border transition-colors ${
                              checked
                                ? "border-zinc-900 bg-zinc-900 text-amber-300"
                                : "border-stone-300 bg-white text-transparent"
                            }`}
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="break-words text-sm font-semibold text-zinc-900">
                              {rec.title}
                            </p>
                            <div className="flex flex-wrap gap-1.5 text-[11px]">
                              <span className="rounded bg-white px-1.5 py-0.5 text-zinc-600 ring-1 ring-stone-200">
                                {t("backupIngredientsCount", {
                                  count: rec.ingredientCount,
                                })}
                              </span>
                              <span className="rounded bg-white px-1.5 py-0.5 text-zinc-600 ring-1 ring-stone-200">
                                {rec.originalIsPublic
                                  ? tCommon("public")
                                  : tCommon("private")}
                              </span>
                              {rec.isDuplicate && (
                                <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-950">
                                  <AlertTriangle className="h-3 w-3" />
                                  {t("backupDuplicateBadge")}
                                </span>
                              )}
                            </div>
                            <p className="font-mono text-[11px] text-zinc-500">
                              {formatGrams(rec.computedTotalWeightGrams, {
                                locale: intlLocale,
                              })}
                              {rec.computedTotalHydrationPct !== null
                                ? ` · ${formatPct(rec.computedTotalHydrationPct, intlLocale)}`
                                : ""}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                setReviewDraft(backupRecipeToImportDraft(rec))
                              }
                              className="mt-1 inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-50"
                            >
                              <Eye className="h-3.5 w-3.5 text-amber-700" />
                              {t("backupReviewOne")}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                        <th className="w-10 py-2 pr-2" />
                        <th className="py-2 pr-3">{t("fieldTitle")}</th>
                        <th className="py-2 pr-3">{t("fieldCategory")}</th>
                        <th className="py-2 pr-3 text-right">
                          {t("backupColItems")}
                        </th>
                        <th className="py-2 pr-3">
                          {t("backupColOriginalVis")}
                        </th>
                        <th className="py-2 text-right">{t("backupColAction")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {backupPreview.recipes.map((rec) => {
                        const checked = selectedBackupIndices.includes(
                          rec.index
                        );
                        return (
                          <tr
                            key={rec.index}
                            className={checked ? "bg-amber-50/40" : ""}
                          >
                            <td className="py-2.5 pr-2">
                              <button
                                type="button"
                                onClick={() => toggleBackupSelection(rec.index)}
                                aria-pressed={checked}
                                className={`flex h-6 w-6 items-center justify-center rounded border transition-colors ${
                                  checked
                                    ? "border-zinc-900 bg-zinc-900 text-amber-300"
                                    : "border-stone-300 bg-white text-transparent"
                                }`}
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-zinc-900">
                                  {rec.title}
                                </span>
                                {rec.isDuplicate && (
                                  <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-950">
                                    <AlertTriangle className="h-3 w-3" />
                                    {t("backupDuplicateBadge")}
                                  </span>
                                )}
                              </div>
                              <p className="font-mono text-[11px] text-zinc-500">
                                {formatGrams(rec.computedTotalWeightGrams, {
                                  locale: intlLocale,
                                })}
                                {rec.computedTotalHydrationPct !== null
                                  ? ` · ${formatPct(rec.computedTotalHydrationPct, intlLocale)}`
                                  : ""}
                              </p>
                            </td>
                            <td className="py-2.5 pr-3 text-xs text-zinc-600">
                              {tCat(rec.category as "breads")}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums text-zinc-700">
                              {rec.ingredientCount}
                            </td>
                            <td className="py-2.5 pr-3 text-xs text-zinc-600">
                              {rec.originalIsPublic
                                ? tCommon("public")
                                : tCommon("private")}
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setReviewDraft(backupRecipeToImportDraft(rec))
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-stone-50"
                              >
                                <Eye className="h-3.5 w-3.5 text-amber-700" />
                                {t("backupReviewOne")}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-col-reverse gap-2 border-t border-stone-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-[11px] text-zinc-500">
                    {t("backupCopiesPrivateNote")}
                  </p>
                  <button
                    type="button"
                    disabled={
                      isPending ||
                      selectedBackupIndices.length === 0 ||
                      !quota.canImport
                    }
                    onClick={handleConfirmBackupImport}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-zinc-800 disabled:opacity-50 sm:min-h-[38px] sm:text-sm"
                  >
                    <Lock className="h-4 w-4 text-amber-300" />
                    <span>
                      {t("backupImportSelectedButton", {
                        count: selectedBackupIndices.length,
                      })}
                    </span>
                    <ArrowRight className="h-4 w-4 text-amber-300" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
