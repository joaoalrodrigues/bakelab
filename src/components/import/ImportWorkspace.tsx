"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  ClipboardPaste,
  FileJson,
  Globe,
  Link2,
  Lock,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { UserPlan } from "@/lib/constants";
import type {
  ImportQuotaStatus,
  ParsedImportDraft,
} from "@/lib/recipe-import/types";
import {
  fetchRecipeFromUrlAction,
  parseRecipeTextAction,
} from "@/app/recipe-import-actions";
import { RecipeImportReview } from "./RecipeImportReview";

interface ImportWorkspaceProps {
  initialQuota: ImportQuotaStatus;
  userPlan: UserPlan;
}

type ImportTab = "text" | "url" | "backup";

export function ImportWorkspace({
  initialQuota,
  userPlan,
}: ImportWorkspaceProps) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("import");
  const tCommon = useTranslations("common");

  const [quota, setQuota] = useState<ImportQuotaStatus>(initialQuota);
  const [activeTab, setActiveTab] = useState<ImportTab>("text");
  const [rawText, setRawText] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [intendedSourceUrl, setIntendedSourceUrl] = useState<string>("");
  const [urlFallbackOffer, setUrlFallbackOffer] = useState<string | null>(null);
  const [reviewDraft, setReviewDraft] = useState<ParsedImportDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const switchTab = (next: ImportTab) => {
    setActiveTab(next);
    setError(null);
    if (next !== "url") {
      setUrlFallbackOffer(null);
    }
  };

  const handleAnalyzeText = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!quota.canImport) {
      setError(t("quotaExceededError", { limit: quota.monthlyLimit ?? 3 }));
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
      setError(t("quotaExceededError", { limit: quota.monthlyLimit ?? 3 }));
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
                    limit: quota.monthlyLimit ?? 3,
                  })
                : t("quotaFreeExhaustedTitle", {
                    limit: quota.monthlyLimit ?? 3,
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
              href="/conta"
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
            disabled
            aria-disabled="true"
            title={t("comingNextPhase")}
            className="inline-flex min-h-[44px] cursor-not-allowed items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-2 text-xs font-medium text-zinc-400 sm:min-h-[36px] sm:text-sm"
          >
            <FileJson className="h-4 w-4" />
            <span>{t("tabBackup")}</span>
            <span className="rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-500">
              {t("phaseBadge3")}
            </span>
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
      </div>
    </div>
  );
}
