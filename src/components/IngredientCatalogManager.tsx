"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  History,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import {
  getCurrencyMeta,
  INGREDIENT_TYPES,
  normalizeIngredientType,
  type CurrencyCode,
} from "@/lib/constants";
import { formatCurrency, formatPct } from "@/lib/formula";
import {
  compareLocaleStrings,
  formatEditableNumber,
  parseLocaleNumber,
} from "@/lib/locale-format";
import type { CatalogIngredientItem } from "@/lib/ingredient-catalog";
import {
  deleteCatalogIngredientAction,
  upsertCatalogIngredientAction,
} from "@/app/actions";
import {
  getIngredientPriceHistoryAction,
  previewIngredientPriceImpactAction,
  type IngredientPriceHistoryEntry,
} from "@/app/pro-finance-actions";
import type { IngredientPriceImpactPreview } from "@/lib/price-impact";
import { IngredientPriceImpactAlert } from "@/components/IngredientPriceImpactAlert";

interface IngredientCatalogManagerProps {
  initialItems: CatalogIngredientItem[];
  currency: CurrencyCode;
}

export function IngredientCatalogManager({
  initialItems,
  currency,
}: IngredientCatalogManagerProps) {
  const router = useRouter();
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("catalog");
  const tCommon = useTranslations("common");
  const tTypes = useTranslations("ingredientTypes");
  const tPriceImpact = useTranslations("priceImpact");
  const currencyMeta = useMemo(() => getCurrencyMeta(currency), [currency]);

  const [items, setItems] = useState<CatalogIngredientItem[]>(initialItems);
  const [searchQuery, setSearchQuery] = useState("");
  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [newType, setNewType] = useState<string>("");
  const [newHydration, setNewHydration] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editType, setEditType] = useState<string>("");
  const [editHydration, setEditHydration] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [pendingImpact, setPendingImpact] = useState<{
    editPayload: {
      id: string;
      name: string;
      pricePerKg: number | null;
      ingredientType: string | null;
      hydrationContributionPct: number | null;
    };
    preview: IngredientPriceImpactPreview;
    mode: "preview" | "saved";
  } | null>(null);
  const [impactHistory, setImpactHistory] = useState<
    IngredientPriceHistoryEntry[] | undefined
  >(undefined);
  const [isLoadingImpactHistory, setIsLoadingImpactHistory] = useState(false);
  const [historyPanel, setHistoryPanel] = useState<{
    item: CatalogIngredientItem;
    entries?: IngredientPriceHistoryEntry[];
    isLoading: boolean;
  } | null>(null);

  const getTypeLabel = (raw?: string | null): string => {
    const normalized = normalizeIngredientType(raw);
    return normalized ? tTypes(normalized) : t("autoShort");
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, searchQuery]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    const trimmedPrice = newPrice.trim();
    const parsedPrice =
      trimmedPrice === "" ? null : parseLocaleNumber(trimmedPrice, intlLocale);
    if (
      trimmedPrice !== "" &&
      (parsedPrice === null || !Number.isFinite(parsedPrice) || parsedPrice < 0)
    ) {
      setError(t("invalidPrice"));
      return;
    }

    const trimmedHydration = newHydration.trim();
    const parsedHydration =
      trimmedHydration === ""
        ? null
        : parseLocaleNumber(trimmedHydration, intlLocale);
    if (
      trimmedHydration !== "" &&
      (parsedHydration === null ||
        !Number.isFinite(parsedHydration) ||
        parsedHydration < 0 ||
        parsedHydration > 100)
    ) {
      setError(t("invalidHydration"));
      return;
    }

    startTransition(async () => {
      const res = await upsertCatalogIngredientAction({
        name: newName,
        pricePerKg: parsedPrice,
        ingredientType: newType || null,
        hydrationContributionPct: parsedHydration,
      });

      if (!res.ok || !res.data) {
        setError(res.error ?? t("saveError"));
        return;
      }

      const saved = res.data;
      setItems((prev) => {
        const exists = prev.some((item) => item.id === saved.id);
        const next = exists
          ? prev.map((item) => (item.id === saved.id ? saved : item))
          : [...prev, saved];
        return next.sort((a, b) =>
          compareLocaleStrings(a.name, b.name, intlLocale)
        );
      });
      setNewName("");
      setNewPrice("");
      setNewType("");
      setNewHydration("");
      setFeedback(t("savedNamed", { name: saved.name }));
      router.refresh();
    });
  };

  const startEdit = (item: CatalogIngredientItem) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditPrice(
      item.pricePerKg !== null
        ? formatEditableNumber(item.pricePerKg, intlLocale, 2)
        : ""
    );
    setEditType(item.ingredientType ?? "");
    setEditHydration(
      item.hydrationContributionPct !== null &&
        item.hydrationContributionPct !== undefined
        ? formatEditableNumber(item.hydrationContributionPct, intlLocale, 1)
        : ""
    );
    setError(null);
    setFeedback(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditName("");
    setEditPrice("");
    setEditType("");
    setEditHydration("");
  };

  const commitEdit = async (payload: {
    id: string;
    name: string;
    pricePerKg: number | null;
    ingredientType: string | null;
    hydrationContributionPct: number | null;
  }) => {
    const res = await upsertCatalogIngredientAction(payload);

    if (!res.ok || !res.data) {
      setError(res.error ?? t("updateError"));
      return false;
    }

    const saved = res.data;
    setItems((prev) =>
      prev
        .map((item) => (item.id === saved.id ? saved : item))
        .sort((a, b) => compareLocaleStrings(a.name, b.name, intlLocale))
    );
    setEditingId(null);
    setFeedback(
      saved.pricePerKg !== null
        ? t("updatedNamedPrice", {
            name: saved.name,
            price: formatCurrency(saved.pricePerKg, currency, intlLocale),
          })
        : t("updatedNamed", { name: saved.name })
    );
    router.refresh();
    return true;
  };

  const handleSaveEdit = (id: string) => {
    setError(null);
    setFeedback(null);

    const trimmedPrice = editPrice.trim();
    const parsedPrice =
      trimmedPrice === "" ? null : parseLocaleNumber(trimmedPrice, intlLocale);
    if (
      trimmedPrice !== "" &&
      (parsedPrice === null || !Number.isFinite(parsedPrice) || parsedPrice < 0)
    ) {
      setError(t("invalidPrice"));
      return;
    }

    const trimmedHydration = editHydration.trim();
    const parsedHydration =
      trimmedHydration === ""
        ? null
        : parseLocaleNumber(trimmedHydration, intlLocale);
    if (
      trimmedHydration !== "" &&
      (parsedHydration === null ||
        !Number.isFinite(parsedHydration) ||
        parsedHydration < 0 ||
        parsedHydration > 100)
    ) {
      setError(t("invalidHydration"));
      return;
    }

    const editPayload = {
      id,
      name: editName,
      pricePerKg: parsedPrice,
      ingredientType: editType || null,
      hydrationContributionPct: parsedHydration,
    };

    const existingItem = items.find((item) => item.id === id);
    const priceChanged = (existingItem?.pricePerKg ?? null) !== parsedPrice;

    startTransition(async () => {
      if (priceChanged) {
        const previewRes = await previewIngredientPriceImpactAction(
          editName,
          parsedPrice
        );
        if (
          previewRes.ok &&
          previewRes.data &&
          previewRes.data.affectedRecipes.length > 0
        ) {
          setHistoryPanel(null);
          setImpactHistory(undefined);
          setPendingImpact({
            editPayload,
            preview: previewRes.data,
            mode: "preview",
          });
          return;
        }
      }

      await commitEdit(editPayload);
    });
  };

  const handleConfirmImpactSave = () => {
    if (!pendingImpact) return;
    setError(null);
    const current = pendingImpact;
    startTransition(async () => {
      const ok = await commitEdit(current.editPayload);
      if (ok) {
        setPendingImpact({
          ...current,
          mode: "saved",
        });
      }
    });
  };

  const handleLoadImpactHistory = () => {
    if (!pendingImpact) return;
    setIsLoadingImpactHistory(true);
    const normalized = pendingImpact.preview.normalizedName;
    getIngredientPriceHistoryAction(normalized)
      .then((res) => {
        setImpactHistory(res.ok && res.data ? res.data : []);
      })
      .finally(() => {
        setIsLoadingImpactHistory(false);
      });
  };

  const handleOpenItemHistory = (item: CatalogIngredientItem) => {
    setPendingImpact(null);
    setHistoryPanel({ item, entries: undefined, isLoading: true });
    getIngredientPriceHistoryAction(item.normalizedName)
      .then((res) => {
        setHistoryPanel((prev) =>
          prev && prev.item.id === item.id
            ? {
                item,
                entries: res.ok && res.data ? res.data : [],
                isLoading: false,
              }
            : prev
        );
      })
      .catch(() => {
        setHistoryPanel((prev) =>
          prev && prev.item.id === item.id
            ? { item, entries: [], isLoading: false }
            : prev
        );
      });
  };

  const handleDelete = (item: CatalogIngredientItem) => {
    setError(null);
    setFeedback(null);

    startTransition(async () => {
      const res = await deleteCatalogIngredientAction(item.id);
      if (!res.ok) {
        setError(res.error ?? t("deleteError"));
        return;
      }
      setItems((prev) => prev.filter((row) => row.id !== item.id));
      if (editingId === item.id) {
        cancelEdit();
      }
      setFeedback(t("deletedNamed", { name: item.name }));
      router.refresh();
    });
  };

  return (
    <div className="space-y-5">
      {/* Add New Ingredient Form */}
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm"
      >
        <div className="flex items-center gap-2">
          <Plus className="h-4 w-4 text-amber-700" />
          <h2 className="text-sm font-semibold text-zinc-900">
            {t("addTitle")}
          </h2>
        </div>
        <p className="mt-1 text-xs text-zinc-500">{t("addDesc")}</p>

        <div className="mt-4 grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label
              htmlFor="catalog-new-name"
              className="block text-xs font-medium text-zinc-700"
            >
              {t("nameLabel")}
            </label>
            <input
              id="catalog-new-name"
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t("namePlaceholder")}
              className="mt-1 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none sm:text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="catalog-new-type"
              className="block text-xs font-medium text-zinc-700"
            >
              {t("typeLabel")}
            </label>
            <select
              id="catalog-new-type"
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-2.5 py-2 text-base text-zinc-900 focus:border-amber-600 focus:bg-white focus:outline-none sm:text-sm"
            >
              <option value="">{t("autoOption")}</option>
              {INGREDIENT_TYPES.filter((it) => it.value !== "preferment").map(
                (it) => (
                  <option key={it.value} value={it.value}>
                    {tTypes(it.value)}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="catalog-new-hydration"
              className="block text-xs font-medium text-zinc-700"
            >
              {t("hydrationLabel")}
            </label>
            <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
              <input
                id="catalog-new-hydration"
                type="text"
                inputMode="decimal"
                value={newHydration}
                onChange={(e) => setNewHydration(e.target.value)}
                placeholder={t("autoShort")}
                className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-2.5 text-right font-mono text-base text-zinc-900 tabular-nums focus:outline-none sm:text-sm"
              />
              <span className="shrink-0 pr-2.5 font-mono text-xs text-zinc-400 select-none">
                %
              </span>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="catalog-new-price"
              className="block text-xs font-medium text-zinc-700"
            >
              {t("priceLabel", { currency: currencyMeta.code })}
            </label>
            <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
              <input
                id="catalog-new-price"
                type="text"
                inputMode="decimal"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder={tCommon("optional")}
                className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-2.5 text-right font-mono text-base text-zinc-900 tabular-nums focus:outline-none sm:text-sm"
              />
              <span className="shrink-0 pr-2.5 font-mono text-xs text-zinc-400 select-none">
                {currencyMeta.symbol}
              </span>
            </div>
          </div>

          <div className="flex items-end sm:col-span-2">
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-zinc-800 disabled:opacity-50 sm:min-h-0"
            >
              <Plus className="h-4 w-4" />
              {tCommon("save")}
            </button>
          </div>
        </div>

        {feedback && (
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
            <Check className="h-3.5 w-3.5" />
            {feedback}
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}
      </form>

      {/* Price Impact Preview / Saved Alert */}
      {pendingImpact && (
        <IngredientPriceImpactAlert
          ingredientName={pendingImpact.preview.ingredientName}
          previousPricePerKg={pendingImpact.preview.previousPricePerKg}
          newPricePerKg={pendingImpact.preview.newPricePerKg}
          currency={currency}
          impacts={pendingImpact.preview.affectedRecipes}
          history={impactHistory}
          isLoadingHistory={isLoadingImpactHistory}
          onLoadHistory={handleLoadImpactHistory}
          onConfirmSave={
            pendingImpact.mode === "preview"
              ? handleConfirmImpactSave
              : undefined
          }
          onDismiss={() => setPendingImpact(null)}
          isSaving={isPending}
          mode={pendingImpact.mode}
        />
      )}

      {/* Standalone Price History Drawer */}
      {historyPanel && (
        <IngredientPriceImpactAlert
          ingredientName={historyPanel.item.name}
          previousPricePerKg={historyPanel.item.pricePerKg}
          newPricePerKg={historyPanel.item.pricePerKg}
          currency={currency}
          impacts={[]}
          history={historyPanel.entries}
          isLoadingHistory={historyPanel.isLoading}
          onDismiss={() => setHistoryPanel(null)}
          mode="history"
        />
      )}

      {/* Catalog List (Cards on mobile, Table on md+) */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-stone-200 bg-stone-50/80 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-amber-700" />
            <h2 className="text-sm font-semibold text-zinc-900">
              {t("registeredTitle")}
            </h2>
            <span className="rounded-full border border-stone-200 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-600 tabular-nums">
              {items.length}
            </span>
          </div>

          {items.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("searchPlaceholder")}
                className="w-full rounded-lg border border-stone-200 bg-white py-1.5 pr-3 pl-8 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none sm:text-xs"
              />
            </div>
          )}
        </div>

        {items.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">
            {t("emptyCatalog")}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-6 text-center text-sm text-zinc-500">
            {t("emptySearch", { query: searchQuery })}
          </div>
        ) : (
          <>
            {/* Mobile stacked cards */}
            <div className="divide-y divide-stone-100 md:hidden">
              {filteredItems.map((item) => {
                const isEditing = editingId === item.id;
                return (
                  <div key={item.id} className="space-y-2.5 p-4">
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base text-zinc-900 focus:border-amber-600 focus:outline-none"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={editType}
                            onChange={(e) => setEditType(e.target.value)}
                            className="rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-base text-zinc-900 focus:border-amber-600 focus:outline-none"
                          >
                            <option value="">{t("autoOption")}</option>
                            {INGREDIENT_TYPES.filter(
                              (it) => it.value !== "preferment"
                            ).map((it) => (
                              <option key={it.value} value={it.value}>
                                {tTypes(it.value)}
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center rounded-lg border border-stone-300 bg-white focus-within:border-amber-600">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={editHydration}
                              onChange={(e) => setEditHydration(e.target.value)}
                              placeholder={t("autoShort")}
                              className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-2.5 text-right font-mono text-base text-zinc-900 focus:outline-none"
                            />
                            <span className="shrink-0 pr-2.5 text-xs text-zinc-400">
                              %
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center rounded-lg border border-stone-300 bg-white focus-within:border-amber-600">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={editPrice}
                            onChange={(e) => setEditPrice(e.target.value)}
                            placeholder={tCommon("optional")}
                            className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-2.5 text-right font-mono text-base text-zinc-900 focus:outline-none"
                          />
                          <span className="shrink-0 pr-2.5 text-xs text-zinc-400">
                            /kg
                          </span>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={cancelEdit}
                            className="inline-flex min-h-[44px] items-center rounded-lg border border-stone-200 bg-white px-3 text-xs font-medium text-zinc-700"
                          >
                            {tCommon("cancel")}
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleSaveEdit(item.id)}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-zinc-900 px-3.5 text-xs font-semibold text-white"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {tCommon("save")}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <p className="font-medium text-zinc-900">{item.name}</p>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="rounded border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                              {getTypeLabel(item.ingredientType)}
                            </span>
                            {item.hydrationContributionPct !== null &&
                              item.hydrationContributionPct !== undefined && (
                                <span className="font-mono font-semibold text-sky-800">
                                  {formatPct(
                                    item.hydrationContributionPct,
                                    intlLocale
                                  )}
                                </span>
                              )}
                            {item.pricePerKg !== null && (
                              <span className="font-mono font-semibold text-zinc-900">
                                {formatCurrency(
                                  item.pricePerKg,
                                  currency,
                                  intlLocale
                                )}
                                <span className="font-normal text-zinc-400">
                                  /kg
                                </span>
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleOpenItemHistory(item)}
                            title={tPriceImpact("historyButtonTitle")}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-zinc-500 hover:bg-amber-50 hover:text-amber-800"
                          >
                            <History className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => startEdit(item)}
                            title={t("editPriceTitle")}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-zinc-500 hover:bg-stone-100 hover:text-zinc-900"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleDelete(item)}
                            title={t("removeItemTitle")}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50/50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    <th className="px-5 py-2.5">{t("colIngredient")}</th>
                    <th className="px-4 py-2.5">{t("colType")}</th>
                    <th className="px-4 py-2.5 text-right">{t("colWater")}</th>
                    <th className="px-4 py-2.5 text-right">
                      {t("colPricePerKg")}
                    </th>
                    <th className="w-36 px-5 py-2.5 text-right">
                      {t("colActions")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredItems.map((item) => {
                    const isEditing = editingId === item.id;
                    return (
                      <tr key={item.id} className="hover:bg-stone-50/60">
                        <td className="px-5 py-3">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-sm text-zinc-900 focus:border-amber-600 focus:outline-none"
                            />
                          ) : (
                            <span className="font-medium text-zinc-900">
                              {item.name}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-xs">
                          {isEditing ? (
                            <select
                              value={editType}
                              onChange={(e) => setEditType(e.target.value)}
                              className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs text-zinc-900 focus:border-amber-600 focus:outline-none"
                            >
                              <option value="">{t("autoOption")}</option>
                              {INGREDIENT_TYPES.filter(
                                (it) => it.value !== "preferment"
                              ).map((it) => (
                                <option key={it.value} value={it.value}>
                                  {tTypes(it.value)}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="rounded border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                              {getTypeLabel(item.ingredientType)}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                          {isEditing ? (
                            <div className="ml-auto flex w-24 items-center rounded-lg border border-stone-300 bg-white focus-within:border-amber-600">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={editHydration}
                                onChange={(e) =>
                                  setEditHydration(e.target.value)
                                }
                                placeholder={t("autoShort")}
                                className="min-w-0 flex-1 bg-transparent py-1 pr-1 pl-2 text-right font-mono text-xs text-zinc-900 focus:outline-none"
                              />
                              <span className="shrink-0 pr-2 text-[11px] text-zinc-400">
                                %
                              </span>
                            </div>
                          ) : item.hydrationContributionPct !== null &&
                            item.hydrationContributionPct !== undefined ? (
                            <span className="font-semibold text-sky-800">
                              {formatPct(
                                item.hydrationContributionPct,
                                intlLocale
                              )}
                            </span>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {isEditing ? (
                            <div className="ml-auto flex w-36 items-center rounded-lg border border-stone-300 bg-white focus-within:border-amber-600">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={editPrice}
                                onChange={(e) => setEditPrice(e.target.value)}
                                placeholder={tCommon("optional")}
                                className="min-w-0 flex-1 bg-transparent py-1 pr-1 pl-2 text-right font-mono text-sm text-zinc-900 focus:outline-none"
                              />
                              <span className="shrink-0 pr-2 text-[11px] text-zinc-400">
                                /kg
                              </span>
                            </div>
                          ) : item.pricePerKg !== null ? (
                            <span className="font-semibold text-zinc-900">
                              {formatCurrency(
                                item.pricePerKg,
                                currency,
                                intlLocale
                              )}
                              <span className="text-xs font-normal text-zinc-400">
                                /kg
                              </span>
                            </span>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </td>

                        <td className="px-5 py-3 text-right">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleSaveEdit(item.id)}
                                title={tCommon("save")}
                                className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" />
                                {tCommon("save")}
                              </button>
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={cancelEdit}
                                title={tCommon("cancel")}
                                className="rounded-lg border border-stone-200 bg-white p-1.5 text-zinc-600 hover:bg-stone-100"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleOpenItemHistory(item)}
                                title={tPriceImpact("historyButtonTitle")}
                                className="rounded-lg p-1.5 text-zinc-500 hover:bg-amber-50 hover:text-amber-800"
                              >
                                <History className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => startEdit(item)}
                                title={t("editPriceTitle")}
                                className="rounded-lg p-1.5 text-zinc-500 hover:bg-stone-100 hover:text-zinc-900"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleDelete(item)}
                                title={t("removeItemTitle")}
                                className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
