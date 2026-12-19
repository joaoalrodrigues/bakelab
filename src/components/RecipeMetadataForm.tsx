"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { AppLocale } from "@/i18n/routing";
import { normalizeCategoryKey } from "@/lib/categories";
import { RECIPE_CATEGORIES } from "@/lib/constants";
import { updateRecipeMetadataAction } from "@/app/actions";

interface RecipeMetadataFormProps {
  recipeId: string;
  initialTitle: string;
  initialCategory: string;
  initialContentLocale?: AppLocale;
  compact?: boolean;
  onClose: () => void;
}

export function RecipeMetadataForm({
  recipeId,
  initialTitle,
  initialCategory,
  initialContentLocale,
  compact = false,
  onClose,
}: RecipeMetadataFormProps) {
  const router = useRouter();
  const t = useTranslations("recipe");
  const tCommon = useTranslations("common");
  const tCat = useTranslations("categories");
  const [isPending, startTransition] = useTransition();

  const normalizedInitial = normalizeCategoryKey(initialCategory);
  const [title, setTitle] = useState(initialTitle);
  const [categorySelect, setCategorySelect] = useState(
    normalizedInitial ?? "__custom__"
  );
  const [customCategory, setCustomCategory] = useState(
    normalizedInitial ? "" : initialCategory
  );
  const [contentLocale, setContentLocale] = useState<AppLocale>(
    initialContentLocale ?? "pt"
  );
  const [error, setError] = useState<string | null>(null);

  const resolvedCategory =
    categorySelect === "__custom__" ? customCategory.trim() : categorySelect;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await updateRecipeMetadataAction(recipeId, {
        title,
        category: resolvedCategory,
        contentLocale,
      });

      if (!res.ok) {
        setError(res.error ?? t("metaFormSaveError"));
        return;
      }

      router.refresh();
      onClose();
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-xl border border-amber-200 bg-amber-50/50 ${
        compact ? "p-3.5" : "p-4"
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label className="block text-[11px] font-semibold text-zinc-700">
            {t("metaFormTitleLabel")}
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("metaFormTitlePlaceholder")}
            className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-base text-zinc-900 focus:border-amber-600 focus:outline-none sm:text-sm"
          />
        </div>

        <div className={compact ? "sm:w-44" : "sm:w-52"}>
          <label className="block text-[11px] font-semibold text-zinc-700">
            {t("metaFormCategoryLabel")}
          </label>
          <select
            value={categorySelect}
            onChange={(e) => setCategorySelect(e.target.value)}
            className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-base text-zinc-900 focus:border-amber-600 focus:outline-none sm:text-sm"
          >
            {RECIPE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {tCat(cat)}
              </option>
            ))}
            <option value="__custom__">{t("metaFormCustomCategory")}</option>
          </select>
        </div>

        <div className={compact ? "sm:w-32" : "sm:w-36"}>
          <label className="block text-[11px] font-semibold text-zinc-700">
            {t("metaFormLanguageLabel")}
          </label>
          <select
            value={contentLocale}
            onChange={(e) => setContentLocale(e.target.value as AppLocale)}
            className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-base text-zinc-900 focus:border-amber-600 focus:outline-none sm:text-sm"
          >
            <option value="pt">{t("contentLanguagePt")}</option>
            <option value="en">{t("contentLanguageEn")}</option>
          </select>
        </div>
      </div>

      {categorySelect === "__custom__" && (
        <div className="mt-2.5">
          <input
            type="text"
            required
            value={customCategory}
            onChange={(e) => setCustomCategory(e.target.value)}
            placeholder={t("metaFormCustomCategoryPlaceholder")}
            className="w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-base text-zinc-900 focus:border-amber-600 focus:outline-none sm:text-sm"
          />
        </div>
      )}

      {error && (
        <p className="mt-2 text-xs font-medium text-rose-700">{error}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-zinc-600">{t("metaFormHint")}</span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-0"
          >
            <X className="h-3.5 w-3.5" />
            {tCommon("cancel")}
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 sm:min-h-0"
          >
            <Check className="h-3.5 w-3.5" />
            {isPending ? tCommon("saving") : tCommon("save")}
          </button>
        </div>
      </div>
    </form>
  );
}
