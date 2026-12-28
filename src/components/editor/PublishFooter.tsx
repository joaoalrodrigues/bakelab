"use client";

import { GitCommitHorizontal, Globe, Lock, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

interface PublishFooterProps {
  mode: "create" | "edit";
  recipeId?: string;
  forkSourceId?: string;
  nextVersionNumber: number;
  isPublic: boolean;
  initialWasPublic?: boolean;
  isPro?: boolean;
  privateRecipesCount?: number | null;
  maxPrivateRecipes?: number;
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
  initialWasPublic = false,
  isPro = true,
  privateRecipesCount = null,
  maxPrivateRecipes = 5,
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
  const t = useTranslations("editor");
  const tCommon = useTranslations("common");
  const tRecipe = useTranslations("recipe");

  const cancelHref =
    mode === "edit" && recipeId
      ? ({ pathname: "/recipes/[id]", params: { id: recipeId } } as const)
      : forkSourceId
        ? ({ pathname: "/recipes/[id]", params: { id: forkSourceId } } as const)
        : ("/" as const);

  return (
    <section className="space-y-4 rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <GitCommitHorizontal className="h-4 w-4 text-amber-700" />
        <h2 className="text-sm font-semibold text-zinc-900">
          {t("commitMessageLabel")} &amp; {t("visibilityLabel")}
        </h2>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Commit Message */}
        <div className="lg:col-span-7">
          <label
            htmlFor="commit-message"
            className="block text-xs font-semibold text-zinc-700"
          >
            {t("commitMessageLabel")} *
          </label>
          <input
            id="commit-message"
            type="text"
            required
            value={commitMessage}
            onChange={(e) => onChangeCommitMessage(e.target.value)}
            placeholder={t("commitMessagePlaceholder")}
            className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-2 font-mono text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none sm:text-sm"
          />
        </div>

        {/* Compact Segmented Visibility Selector */}
        <div className="lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="block text-xs font-semibold text-zinc-700">
              {t("visibilityLabel")}
            </span>
            {!isPro && privateRecipesCount !== null && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  privateRecipesCount >= maxPrivateRecipes
                    ? "border border-amber-300 bg-amber-50 text-amber-900"
                    : "border border-stone-200 bg-stone-50 text-zinc-600"
                }`}
              >
                <Lock className="h-3 w-3" />
                {t("privateQuotaCounter", {
                  used: privateRecipesCount,
                  limit: maxPrivateRecipes,
                })}
              </span>
            )}
          </div>
          <div className="mt-1.5 grid grid-cols-2 rounded-lg border border-stone-200 bg-stone-50 p-1">
            <button
              type="button"
              onClick={() => onChangePublic(false)}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors sm:min-h-0 ${
                !isPublic
                  ? "bg-zinc-900 text-white shadow-sm"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{tCommon("private")}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangePublic(true)}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors sm:min-h-0 ${
                isPublic
                  ? "bg-emerald-700 text-white shadow-sm"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{tCommon("public")}</span>
            </button>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
            {isPublic ? t("visibilityPublicHint") : t("visibilityPrivateHint")}
          </p>
          {!isPro &&
            privateRecipesCount !== null &&
            privateRecipesCount >= maxPrivateRecipes &&
            !isPublic &&
            (mode === "create" || initialWasPublic) && (
              <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50/90 px-3 py-2 text-[11px] leading-relaxed text-amber-950">
                <span>
                  {t("privateQuotaLimitHint", { limit: maxPrivateRecipes })}{" "}
                </span>
                <Link
                  href="/planos"
                  className="font-semibold underline hover:text-amber-800"
                >
                  {t("privateQuotaUpgradeLink")}
                </Link>
              </div>
            )}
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
                <p className="font-semibold">{tRecipe("makePublic")}?</p>
                <p className="mt-0.5 text-xs text-amber-900/90">
                  {t("visibilityPublicHint")}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={onKeepPrivate}
                className="min-h-[44px] rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-0"
              >
                {tRecipe("makePrivate")}
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={onConfirmPublicSubmit}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60 sm:min-h-0"
              >
                <Globe className="h-3.5 w-3.5" />
                {isPending ? t("publishing") : tRecipe("makePublic")}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-stone-100 pt-4">
        <Link
          href={cancelHref}
          className="inline-flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-0"
        >
          {tCommon("cancel")}
        </Link>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-zinc-900 px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-50 sm:min-h-0"
        >
          <Save className="h-4 w-4" />
          {isPending
            ? t("publishing")
            : mode === "create"
              ? t("publishCreate")
              : t("publishEdit", { nextVersion: nextVersionNumber })}
        </button>
      </div>
    </section>
  );
}
