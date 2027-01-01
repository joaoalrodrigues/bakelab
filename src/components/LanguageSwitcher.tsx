"use client";

import { useRef, useState, useTransition } from "react";
import { Globe } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  buildLocalizedPath,
  LOCALE_META,
  LOCALES,
  resolveInternalPath,
  type AppLocale,
} from "@/i18n/routing";
import { updateUserLocaleAction } from "@/app/actions";

interface LanguageSwitcherProps {
  compact?: boolean;
}

export function LanguageSwitcher({ compact = false }: LanguageSwitcherProps) {
  const activeLocale = useLocale() as AppLocale;
  const t = useTranslations("common");
  const [isPending, startTransition] = useTransition();
  const [switchingTo, setSwitchingTo] = useState<AppLocale | null>(null);
  const switchingRef = useRef(false);

  function handleSelect(nextLocale: AppLocale) {
    if (nextLocale === activeLocale || isPending || switchingRef.current) return;
    switchingRef.current = true;
    setSwitchingTo(nextLocale);

    startTransition(async () => {
      try {
        await updateUserLocaleAction(nextLocale);
      } catch {
        // Fallback cookie set client-side so switching still works offline/DB-down
      }
      document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; samesite=lax`;

      const internalPath = resolveInternalPath(window.location.pathname);
      const search = window.location.search ?? "";
      const hash = window.location.hash ?? "";
      const targetUrl = `${buildLocalizedPath(nextLocale, internalPath)}${search}${hash}`;
      window.location.assign(targetUrl);
    });
  }

  if (compact) {
    const nextLocale: AppLocale = activeLocale === "pt" ? "en" : "pt";
    return (
      <button
        type="button"
        onClick={() => handleSelect(nextLocale)}
        disabled={isPending}
        aria-label={`${t("switchLanguage")}: ${LOCALE_META[nextLocale].label}`}
        title={`${t("switchLanguage")}: ${LOCALE_META[nextLocale].label}`}
        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 text-[11px] font-semibold text-zinc-700 transition-colors hover:bg-stone-100 hover:text-zinc-900 disabled:opacity-60 sm:hidden"
      >
        <Globe className="h-3.5 w-3.5 text-amber-700" />
        <span>{switchingTo ? "..." : LOCALE_META[activeLocale].shortLabel}</span>
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label={t("language")}
      className="hidden shrink-0 items-center rounded-lg border border-stone-200 bg-stone-50/80 p-0.5 sm:inline-flex"
    >
      {LOCALES.map((loc) => {
        const isActive = loc === activeLocale;
        return (
          <button
            key={loc}
            type="button"
            onClick={() => handleSelect(loc)}
            disabled={isPending}
            aria-pressed={isActive}
            title={LOCALE_META[loc].label}
            className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
              isActive
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-500 hover:text-zinc-900"
            }`}
          >
            {LOCALE_META[loc].shortLabel}
          </button>
        );
      })}
    </div>
  );
}
