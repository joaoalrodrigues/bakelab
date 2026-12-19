"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Coins, Package, RotateCcw, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import {
  getCurrencyMeta,
  type CurrencyCode,
  type UserPlan,
} from "@/lib/constants";
import { formatCurrency, type FormulaIngredientInput } from "@/lib/formula";
import { formatEditableNumber, parseLocaleNumber } from "@/lib/locale-format";
import {
  updateRecipePricesAction,
  type UpdateRecipePriceItemInput,
} from "@/app/actions";

interface RecipePriceEditorFormProps {
  recipeId: string;
  versionNumber: number;
  ingredients: Array<FormulaIngredientInput & { id: string }>;
  currency: CurrencyCode;
  userPlan: UserPlan;
  onClose: () => void;
}

interface PriceDraftRow {
  ingredientId: string;
  name: string;
  groupName: string | null;
  priceInput: string;
  isPriceOverride: boolean;
  catalogPricePerKg: number | null;
  saveToCatalog: boolean;
}

export function RecipePriceEditorForm({
  recipeId,
  versionNumber,
  ingredients,
  currency,
  userPlan,
  onClose,
}: RecipePriceEditorFormProps) {
  const router = useRouter();
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("recipe");
  const tCommon = useTranslations("common");
  const tCatalog = useTranslations("catalog");
  const tIngEditor = useTranslations("ingredientsEditor");
  const currencyMeta = useMemo(() => getCurrencyMeta(currency), [currency]);
  const isPro = userPlan === "PRO";

  const [rows, setRows] = useState<PriceDraftRow[]>(() =>
    ingredients.map((ing) => ({
      ingredientId: ing.id,
      name: ing.name,
      groupName: ing.groupName ?? null,
      priceInput:
        ing.pricePerKg !== null && ing.pricePerKg !== undefined
          ? formatEditableNumber(ing.pricePerKg, intlLocale, 2)
          : "",
      isPriceOverride: Boolean(ing.isPriceOverride),
      catalogPricePerKg:
        ing.catalogPricePerKg !== null && ing.catalogPricePerKg !== undefined
          ? ing.catalogPricePerKg
          : null,
      saveToCatalog: false,
    }))
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const updateRow = (
    ingredientId: string,
    patch: Partial<Omit<PriceDraftRow, "ingredientId" | "name">>
  ) => {
    setRows((prev) =>
      prev.map((row) =>
        row.ingredientId === ingredientId ? { ...row, ...patch } : row
      )
    );
  };

  const handlePriceInputChange = (row: PriceDraftRow, nextValue: string) => {
    if (!isPro || row.catalogPricePerKg === null) {
      updateRow(row.ingredientId, {
        priceInput: nextValue,
      });
      return;
    }

    const parsed =
      nextValue.trim() === "" ? null : parseLocaleNumber(nextValue, intlLocale);
    const matchesCatalog =
      parsed !== null &&
      Number.isFinite(parsed) &&
      Math.abs(parsed - row.catalogPricePerKg) < 0.0001;

    updateRow(row.ingredientId, {
      priceInput: nextValue,
      isPriceOverride: !matchesCatalog,
      saveToCatalog: matchesCatalog ? false : row.saveToCatalog,
    });
  };

  const handleRevertToCatalog = (row: PriceDraftRow) => {
    if (row.catalogPricePerKg === null) return;
    updateRow(row.ingredientId, {
      priceInput: formatEditableNumber(row.catalogPricePerKg, intlLocale, 2),
      isPriceOverride: false,
      saveToCatalog: false,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const payloadItems: UpdateRecipePriceItemInput[] = [];
    for (const row of rows) {
      const trimmed = row.priceInput.trim();
      if (trimmed === "") {
        payloadItems.push({
          ingredientId: row.ingredientId,
          pricePerKg: null,
          isPriceOverride: isPro && row.catalogPricePerKg !== null ? true : false,
          saveToCatalog: false,
        });
        continue;
      }

      const parsed = parseLocaleNumber(trimmed, intlLocale);
      if (parsed === null || !Number.isFinite(parsed) || parsed < 0) {
        setError(tCatalog("invalidPrice"));
        return;
      }

      payloadItems.push({
        ingredientId: row.ingredientId,
        pricePerKg: parsed,
        isPriceOverride: row.isPriceOverride,
        saveToCatalog: isPro && row.saveToCatalog,
      });
    }

    startTransition(async () => {
      const res = await updateRecipePricesAction(recipeId, payloadItems);
      if (!res.ok) {
        setError(res.error ?? tCatalog("updateError"));
        return;
      }
      router.refresh();
      onClose();
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-amber-200 bg-amber-50/50 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Coins className="h-4 w-4 text-amber-700" />
          <h3 className="text-xs font-semibold text-zinc-900 sm:text-sm">
            {t("editPricesTitle")} (v{versionNumber})
          </h3>
        </div>

        {isPro && (
          <Link
            href="/insumos"
            className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 hover:underline"
          >
            <Package className="h-3.5 w-3.5" />
            {tCatalog("title")}
          </Link>
        )}
      </div>

      <p className="mt-1 text-xs text-zinc-600">{t("editPricesHint")}</p>

      <div className="mt-3 divide-y divide-stone-200/80 overflow-hidden rounded-lg border border-stone-200 bg-white">
        {rows.map((row) => {
          const hasCatalogMatch = isPro && row.catalogPricePerKg !== null;
          const usingCatalog = hasCatalogMatch && !row.isPriceOverride;

          return (
            <div
              key={row.ingredientId}
              className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-medium text-zinc-900">
                    {row.name}
                  </span>
                  {row.groupName && (
                    <span className="rounded border border-stone-200 bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600">
                      {row.groupName}
                    </span>
                  )}
                  {usingCatalog && (
                    <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                      {tIngEditor("catalogBadge")}
                    </span>
                  )}
                  {isPro && row.isPriceOverride && (
                    <span className="rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                      {tIngEditor("overrideBadge")}
                    </span>
                  )}
                </div>
                {hasCatalogMatch && (
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    <span className="font-mono">
                      {formatCurrency(row.catalogPricePerKg, currency, intlLocale)}/kg
                    </span>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isPro && row.isPriceOverride && hasCatalogMatch && (
                  <button
                    type="button"
                    onClick={() => handleRevertToCatalog(row)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-stone-100 sm:min-h-0"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {tCatalog("autoShort")}
                  </button>
                )}

                <div className="flex w-36 items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`${t("pricePerKg")} ${row.name}`}
                    value={row.priceInput}
                    onChange={(e) => handlePriceInputChange(row, e.target.value)}
                    placeholder="—"
                    className="min-w-0 flex-1 bg-transparent py-1.5 pr-1 pl-2.5 text-right font-mono text-base text-zinc-900 tabular-nums placeholder:text-zinc-300 focus:outline-none sm:text-sm"
                  />
                  <span className="shrink-0 pr-2.5 font-mono text-[11px] text-zinc-400 select-none">
                    {currencyMeta.symbol}/kg
                  </span>
                </div>

                {isPro && (!hasCatalogMatch || row.isPriceOverride) && (
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 text-[11px] text-zinc-600 sm:min-h-0">
                    <input
                      type="checkbox"
                      checked={row.saveToCatalog}
                      disabled={row.priceInput.trim() === ""}
                      onChange={(e) =>
                        updateRow(row.ingredientId, {
                          saveToCatalog: e.target.checked,
                        })
                      }
                      className="rounded border-stone-300 text-amber-700 focus:ring-amber-600 disabled:opacity-40"
                    />
                    <span>{tCatalog("addButton")}</span>
                  </label>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {error && (
        <p className="mt-2.5 text-xs font-medium text-rose-700">{error}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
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
          {isPending ? tCommon("saving") : t("editPricesSave")}
        </button>
      </div>
    </form>
  );
}
