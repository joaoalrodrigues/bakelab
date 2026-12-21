"use client";

import { useState, useTransition } from "react";
import { Check, Globe } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  buildLocalizedPath,
  LOCALE_META,
  LOCALES,
  resolveInternalPath,
  type AppLocale,
} from "@/i18n/routing";
import {
  updateUserLocaleAction,
  updateUserOnlyMyLanguageAction,
} from "@/app/actions";

interface LanguagePreferencesFormProps {
  initialLocale: AppLocale | null;
  initialOnlyMyLanguage: boolean;
}

export function LanguagePreferencesForm({
  initialLocale,
  initialOnlyMyLanguage,
}: LanguagePreferencesFormProps) {
  const activeLocale = useLocale() as AppLocale;
  const t = useTranslations("account");
  const [selectedLocale, setSelectedLocale] = useState<AppLocale>(
    initialLocale ?? activeLocale
  );
  const [onlyMyLanguage, setOnlyMyLanguage] = useState<boolean>(
    initialOnlyMyLanguage
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleLocaleChange(nextLocale: AppLocale) {
    setSelectedLocale(nextLocale);
    setStatusMessage(null);
    setErrorMessage(null);

    startTransition(async () => {
      const res = await updateUserLocaleAction(nextLocale);
      if (!res.ok) {
        setErrorMessage(res.error ?? "Failed to update language.");
        return;
      }
      document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; samesite=lax`;
      setStatusMessage(t("prefsLanguageSaved"));

      if (nextLocale !== activeLocale) {
        const internalPath = resolveInternalPath(window.location.pathname);
        const search = window.location.search ?? "";
        window.location.assign(
          `${buildLocalizedPath(nextLocale, internalPath)}${search}`
        );
      }
    });
  }

  function handleToggleOnlyMyLanguage(nextValue: boolean) {
    setOnlyMyLanguage(nextValue);
    setStatusMessage(null);
    setErrorMessage(null);

    startTransition(async () => {
      const res = await updateUserOnlyMyLanguageAction(nextValue);
      if (!res.ok) {
        setOnlyMyLanguage(!nextValue);
        setErrorMessage(res.error ?? "Failed to update preference.");
        return;
      }
      setStatusMessage(t("prefsOnlyMyLangSaved"));
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <label
          htmlFor="account-locale-select"
          className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500"
        >
          <Globe className="h-3.5 w-3.5 text-amber-700" />
          {t("prefsLanguageLabel")}
        </label>
        <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
          {LOCALES.map((loc) => {
            const isSelected = selectedLocale === loc;
            return (
              <button
                key={loc}
                type="button"
                disabled={isPending}
                onClick={() => handleLocaleChange(loc)}
                className={`flex min-h-[44px] items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-sm font-medium transition-colors disabled:opacity-60 ${
                  isSelected
                    ? "border-amber-500 bg-amber-50 text-zinc-900 shadow-sm"
                    : "border-stone-200 bg-white text-zinc-700 hover:bg-stone-50"
                }`}
              >
                <span>{LOCALE_META[loc].label}</span>
                <span className="flex items-center gap-1.5 font-mono text-xs text-zinc-500">
                  {LOCALE_META[loc].shortLabel}
                  {isSelected && <Check className="h-4 w-4 text-amber-700" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-start justify-between gap-4 border-t border-stone-100 pt-4">
        <div className="space-y-1">
          <label
            htmlFor="account-only-my-language"
            className="block text-sm font-medium text-zinc-900"
          >
            {t("prefsOnlyMyLangLabel")}
          </label>
          <p className="text-xs leading-relaxed text-zinc-500">
            {t("prefsOnlyMyLangDesc")}
          </p>
        </div>

        <button
          id="account-only-my-language"
          type="button"
          role="switch"
          aria-checked={onlyMyLanguage}
          disabled={isPending}
          onClick={() => handleToggleOnlyMyLanguage(!onlyMyLanguage)}
          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 disabled:opacity-60 ${
            onlyMyLanguage ? "bg-amber-600" : "bg-stone-300"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
              onlyMyLanguage ? "translate-x-5" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>

      {statusMessage && (
        <p role="status" className="text-xs font-medium text-emerald-700">
          {statusMessage}
        </p>
      )}
      {errorMessage && (
        <p role="alert" className="text-xs font-medium text-rose-700">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
