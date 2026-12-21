"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Check,
  ImagePlus,
  Link2,
  Lock,
  Trash2,
  Upload,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { AppLocale } from "@/i18n/routing";
import { MAX_BAKERY_NAME_LENGTH } from "@/lib/constants";
import { resizeImageFileToDataUrl } from "@/lib/client-image";
import { updateBakeryBrandingAction } from "@/app/pro-branding-actions";

interface BakeryBrandingFormProps {
  initialBakeryName: string | null;
  initialBakeryLogoUrl: string | null;
  isPro: boolean;
}

export function BakeryBrandingForm({
  initialBakeryName,
  initialBakeryLogoUrl,
  isPro,
}: BakeryBrandingFormProps) {
  const router = useRouter();
  const locale = useLocale() as AppLocale;
  const t = useTranslations("branding");
  const tCommon = useTranslations("common");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [bakeryName, setBakeryName] = useState<string>(initialBakeryName ?? "");
  const [logoUrl, setLogoUrl] = useState<string>(initialBakeryLogoUrl ?? "");
  const [savedName, setSavedName] = useState<string>(initialBakeryName ?? "");
  const [savedLogoUrl, setSavedLogoUrl] = useState<string>(
    initialBakeryLogoUrl ?? ""
  );
  const [isResizing, setIsResizing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isDirty =
    bakeryName.trim() !== savedName.trim() ||
    logoUrl.trim() !== savedLogoUrl.trim();

  const isDataUrl = logoUrl.trim().startsWith("data:image/");

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFeedback(null);
    setIsResizing(true);
    try {
      const resized = await resizeImageFileToDataUrl(file, {
        maxDimension: 480,
        quality: 0.86,
        maxDataUrlLength: 320_000,
        locale,
      });
      setLogoUrl(resized);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("uploadError"));
    } finally {
      setIsResizing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleClearLogo = () => {
    setLogoUrl("");
    setFeedback(null);
    setError(null);
  };

  const handleClearAll = () => {
    setBakeryName("");
    setLogoUrl("");
    setFeedback(null);
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPro) return;
    setFeedback(null);
    setError(null);

    startTransition(async () => {
      const res = await updateBakeryBrandingAction({
        bakeryName: bakeryName.trim() || null,
        bakeryLogoUrl: logoUrl.trim() || null,
      });
      if (!res.ok || !res.data) {
        setError(res.error ?? t("saveError"));
        return;
      }
      const nextName = res.data.bakeryName ?? "";
      const nextLogo = res.data.bakeryLogoUrl ?? "";
      setSavedName(nextName);
      setSavedLogoUrl(nextLogo);
      setBakeryName(nextName);
      setLogoUrl(nextLogo);
      setFeedback(t("saved"));
      router.refresh();
    });
  };

  const hasPreviewContent =
    bakeryName.trim().length > 0 || logoUrl.trim().length > 0;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {!isPro && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>{t("proOnlyNote")}</span>
        </div>
      )}

      {/* Bakery Name */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="bakery-branding-name"
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500"
          >
            <Building2 className="h-3.5 w-3.5 text-amber-700" />
            {t("bakeryNameLabel")}
          </label>
          <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
            {bakeryName.length}/{MAX_BAKERY_NAME_LENGTH}
          </span>
        </div>
        <input
          id="bakery-branding-name"
          type="text"
          maxLength={MAX_BAKERY_NAME_LENGTH}
          disabled={!isPro || isPending}
          value={bakeryName}
          onChange={(e) => {
            setBakeryName(e.target.value);
            setFeedback(null);
            setError(null);
          }}
          placeholder={t("bakeryNamePlaceholder")}
          className="mt-1.5 min-h-[44px] w-full rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:text-sm"
        />
      </div>

      {/* Logo Upload or URL */}
      <div className="space-y-2.5">
        <label
          htmlFor="bakery-logo-url"
          className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500"
        >
          <ImagePlus className="h-3.5 w-3.5 text-amber-700" />
          {t("logoLabel")}
        </label>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleFileChange}
            disabled={!isPro || isPending || isResizing}
            className="hidden"
          />
          <button
            type="button"
            disabled={!isPro || isPending || isResizing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 shadow-sm transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
          >
            <Upload className="h-4 w-4 text-amber-700" />
            {isResizing ? t("uploading") : t("uploadLogo")}
          </button>

          <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50/50 px-3 focus-within:border-amber-600 focus-within:bg-white">
            <Link2 className="h-4 w-4 shrink-0 text-zinc-400" />
            <input
              id="bakery-logo-url"
              type="url"
              disabled={!isPro || isPending}
              value={isDataUrl ? "" : logoUrl}
              onChange={(e) => {
                setLogoUrl(e.target.value);
                setFeedback(null);
                setError(null);
              }}
              placeholder={
                isDataUrl ? t("uploadedImageActive") : t("logoUrlPlaceholder")
              }
              className="min-h-[44px] min-w-0 flex-1 bg-transparent py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:text-sm"
            />
          </div>

          {logoUrl.trim().length > 0 && (
            <button
              type="button"
              disabled={!isPro || isPending}
              onClick={handleClearLogo}
              aria-label={t("removeLogo")}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:min-w-0"
            >
              <Trash2 className="h-4 w-4" />
              <span className="sm:hidden">{t("removeLogo")}</span>
            </button>
          )}
        </div>
        <p className="text-xs text-zinc-500">{t("logoHint")}</p>
      </div>

      {/* Live Print Header Preview */}
      <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
          {t("previewTitle")}
        </p>
        <div className="mt-2 rounded-lg border border-stone-300 bg-white p-3">
          {hasPreviewContent ? (
            <div className="flex items-center justify-between gap-3 border-b-2 border-zinc-900 pb-2">
              <div className="flex min-w-0 items-center gap-2.5">
                {logoUrl.trim().length > 0 && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl.trim()}
                    alt={bakeryName.trim() || t("logoAlt")}
                    className="h-9 max-w-[120px] shrink-0 object-contain"
                  />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-zinc-900">
                    {bakeryName.trim() || t("previewDefaultBakery")}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {t("previewSheetSubtitle")}
                  </p>
                </div>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                v1 · 1x
              </span>
            </div>
          ) : (
            <p className="text-xs text-zinc-500">{t("previewEmpty")}</p>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          disabled={!isPro || isPending || !hasPreviewContent}
          onClick={handleClearAll}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-600 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0"
        >
          {t("clearAll")}
        </button>

        <button
          type="submit"
          disabled={!isPro || isPending || isResizing || !isDirty}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
        >
          {isPending ? tCommon("saving") : t("save")}
        </button>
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
    </form>
  );
}
