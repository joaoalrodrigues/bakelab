"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Coins } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import { SUPPORTED_CURRENCIES, type CurrencyCode } from "@/lib/constants";
import { formatCurrency } from "@/lib/formula";
import { updateUserCurrencyAction } from "@/app/actions";

interface CurrencySettingsFormProps {
  initialCurrency: CurrencyCode;
}

export function CurrencySettingsForm({
  initialCurrency,
}: CurrencySettingsFormProps) {
  const router = useRouter();
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("account");
  const tCommon = useTranslations("common");
  const tCurrencies = useTranslations("currencies");
  const [selected, setSelected] = useState<CurrencyCode>(initialCurrency);
  const [savedCurrency, setSavedCurrency] =
    useState<CurrencyCode>(initialCurrency);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isDirty = selected !== savedCurrency;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);

    startTransition(async () => {
      const res = await updateUserCurrencyAction(selected);
      if (!res.ok || !res.data) {
        setError(res.error ?? t("currencySaveError"));
        return;
      }
      setSavedCurrency(res.data.currency);
      setSelected(res.data.currency);
      setFeedback(t("currencySaved"));
      router.refresh();
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label
            htmlFor="user-currency"
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500"
          >
            <Coins className="h-3.5 w-3.5 text-amber-700" />
            {t("currencyFieldLabel")}
          </label>
          <select
            id="user-currency"
            value={selected}
            onChange={(e) => {
              setSelected(e.target.value as CurrencyCode);
              setFeedback(null);
              setError(null);
            }}
            className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-2 text-base text-zinc-900 focus:border-amber-600 focus:bg-white focus:outline-none sm:text-sm"
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {tCurrencies(c.code)}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={isPending || !isDirty}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
        >
          {isPending ? tCommon("saving") : t("currencySave")}
        </button>
      </div>

      <p className="text-xs text-zinc-500">
        {t("currencyExamplePrefix")}{" "}
        <strong className="font-mono text-zinc-800 tabular-nums">
          {formatCurrency(42.5, selected, intlLocale)}
        </strong>{" "}
        {t("currencyExampleBatch")} ·{" "}
        <strong className="font-mono text-zinc-800 tabular-nums">
          {formatCurrency(3.54, selected, intlLocale)}
        </strong>{" "}
        {t("currencyExampleUnit")}.
      </p>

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
