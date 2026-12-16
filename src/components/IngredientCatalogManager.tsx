"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Package, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import {
  getCurrencyMeta,
  getIngredientTypeLabel,
  INGREDIENT_TYPES,
  type CurrencyCode,
} from "@/lib/constants";
import { formatCurrency, formatPct } from "@/lib/formula";
import type { CatalogIngredientItem } from "@/lib/ingredient-catalog";
import {
  deleteCatalogIngredientAction,
  upsertCatalogIngredientAction,
} from "@/app/actions";

interface IngredientCatalogManagerProps {
  initialItems: CatalogIngredientItem[];
  currency: CurrencyCode;
}

export function IngredientCatalogManager({
  initialItems,
  currency,
}: IngredientCatalogManagerProps) {
  const router = useRouter();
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
      trimmedPrice === "" ? null : Number(trimmedPrice.replace(",", "."));
    if (
      parsedPrice !== null &&
      (!Number.isFinite(parsedPrice) || parsedPrice < 0)
    ) {
      setError("Informe um preço por kg válido (maior ou igual a 0).");
      return;
    }

    const trimmedHydration = newHydration.trim();
    const parsedHydration =
      trimmedHydration === ""
        ? null
        : Number(trimmedHydration.replace(",", "."));
    if (
      parsedHydration !== null &&
      (!Number.isFinite(parsedHydration) ||
        parsedHydration < 0 ||
        parsedHydration > 100)
    ) {
      setError("A fração de água deve estar entre 0% e 100%.");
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
        setError(res.error ?? "Não foi possível salvar o insumo.");
        return;
      }

      const saved = res.data;
      setItems((prev) => {
        const exists = prev.some((item) => item.id === saved.id);
        const next = exists
          ? prev.map((item) => (item.id === saved.id ? saved : item))
          : [...prev, saved];
        return next.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
      });
      setNewName("");
      setNewPrice("");
      setNewType("");
      setNewHydration("");
      setFeedback(`"${saved.name}" salvo no catálogo.`);
      router.refresh();
    });
  };

  const startEdit = (item: CatalogIngredientItem) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditPrice(item.pricePerKg !== null ? String(item.pricePerKg) : "");
    setEditType(item.ingredientType ?? "");
    setEditHydration(
      item.hydrationContributionPct !== null &&
        item.hydrationContributionPct !== undefined
        ? String(item.hydrationContributionPct)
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

  const handleSaveEdit = (id: string) => {
    setError(null);
    setFeedback(null);

    const trimmedPrice = editPrice.trim();
    const parsedPrice =
      trimmedPrice === "" ? null : Number(trimmedPrice.replace(",", "."));
    if (
      parsedPrice !== null &&
      (!Number.isFinite(parsedPrice) || parsedPrice < 0)
    ) {
      setError("Informe um preço por kg válido.");
      return;
    }

    const trimmedHydration = editHydration.trim();
    const parsedHydration =
      trimmedHydration === ""
        ? null
        : Number(trimmedHydration.replace(",", "."));
    if (
      parsedHydration !== null &&
      (!Number.isFinite(parsedHydration) ||
        parsedHydration < 0 ||
        parsedHydration > 100)
    ) {
      setError("A fração de água deve estar entre 0% e 100%.");
      return;
    }

    startTransition(async () => {
      const res = await upsertCatalogIngredientAction({
        id,
        name: editName,
        pricePerKg: parsedPrice,
        ingredientType: editType || null,
        hydrationContributionPct: parsedHydration,
      });

      if (!res.ok || !res.data) {
        setError(res.error ?? "Não foi possível atualizar o insumo.");
        return;
      }

      const saved = res.data;
      setItems((prev) =>
        prev
          .map((item) => (item.id === saved.id ? saved : item))
          .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      );
      setEditingId(null);
      setFeedback(
        `"${saved.name}" atualizado${
          saved.pricePerKg !== null
            ? ` para ${formatCurrency(saved.pricePerKg, currency)}/kg`
            : ""
        }.`
      );
      router.refresh();
    });
  };

  const handleDelete = (item: CatalogIngredientItem) => {
    setError(null);
    setFeedback(null);

    startTransition(async () => {
      const res = await deleteCatalogIngredientAction(item.id);
      if (!res.ok) {
        setError(res.error ?? "Não foi possível remover o insumo.");
        return;
      }
      setItems((prev) => prev.filter((row) => row.id !== item.id));
      if (editingId === item.id) {
        cancelEdit();
      }
      setFeedback(`"${item.name}" removido do catálogo.`);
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
            Cadastrar ou Atualizar Insumo
          </h2>
        </div>
        <p className="mt-1 text-xs text-zinc-500">
          O casamento com as receitas é feito pelo nome do ingrediente (sem
          diferenciar maiúsculas/minúsculas).
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label
              htmlFor="catalog-new-name"
              className="block text-xs font-medium text-zinc-700"
            >
              Nome do ingrediente
            </label>
            <input
              id="catalog-new-name"
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ex: Farinha T65, Leite, Manteiga..."
              className="mt-1 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="catalog-new-type"
              className="block text-xs font-medium text-zinc-700"
            >
              Tipo (opcional)
            </label>
            <select
              id="catalog-new-type"
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-2.5 py-2 text-sm text-zinc-900 focus:border-amber-600 focus:bg-white focus:outline-none"
            >
              <option value="">Automático</option>
              {INGREDIENT_TYPES.filter((t) => t.value !== "preferment").map(
                (t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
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
              Água (%)
            </label>
            <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
              <input
                id="catalog-new-hydration"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                max="100"
                value={newHydration}
                onChange={(e) => setNewHydration(e.target.value)}
                placeholder="Auto"
                className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-2.5 text-right font-mono text-sm text-zinc-900 tabular-nums focus:outline-none"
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
              Preço/kg ({currencyMeta.code})
            </label>
            <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
              <input
                id="catalog-new-price"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder="Opcional"
                className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-2.5 text-right font-mono text-sm text-zinc-900 tabular-nums focus:outline-none"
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
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-zinc-800 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Salvar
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

      {/* Catalog Table */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-stone-200 bg-stone-50/80 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-amber-700" />
            <h2 className="text-sm font-semibold text-zinc-900">
              Insumos Cadastrados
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
                placeholder="Filtrar insumos..."
                className="w-full rounded-lg border border-stone-200 bg-white py-1.5 pr-3 pl-8 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
              />
            </div>
          )}
        </div>

        {items.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">
            Você ainda não cadastrou nenhum insumo no catálogo. Adicione o
            primeiro acima para sincronizar os custos das suas fórmulas.
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-6 text-center text-sm text-zinc-500">
            Nenhum insumo encontrado para &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50/50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  <th className="px-5 py-2.5">Ingrediente</th>
                  <th className="px-4 py-2.5">Tipo</th>
                  <th className="px-4 py-2.5 text-right">Água (%)</th>
                  <th className="px-4 py-2.5 text-right">Preço / kg</th>
                  <th className="w-36 px-5 py-2.5 text-right">Ações</th>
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
                            <option value="">Automático</option>
                            {INGREDIENT_TYPES.filter(
                              (t) => t.value !== "preferment"
                            ).map((t) => (
                              <option key={t.value} value={t.value}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="rounded border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                            {item.ingredientType
                              ? getIngredientTypeLabel(item.ingredientType)
                              : "Auto"}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        {isEditing ? (
                          <div className="ml-auto flex w-24 items-center rounded-lg border border-stone-300 bg-white focus-within:border-amber-600">
                            <input
                              type="number"
                              inputMode="decimal"
                              step="any"
                              min="0"
                              max="100"
                              value={editHydration}
                              onChange={(e) => setEditHydration(e.target.value)}
                              placeholder="Auto"
                              className="min-w-0 flex-1 bg-transparent py-1 pr-1 pl-2 text-right font-mono text-xs text-zinc-900 focus:outline-none"
                            />
                            <span className="shrink-0 pr-2 text-[11px] text-zinc-400">
                              %
                            </span>
                          </div>
                        ) : item.hydrationContributionPct !== null &&
                          item.hydrationContributionPct !== undefined ? (
                          <span className="font-semibold text-sky-800">
                            {formatPct(item.hydrationContributionPct)}
                          </span>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {isEditing ? (
                          <div className="ml-auto flex w-36 items-center rounded-lg border border-stone-300 bg-white focus-within:border-amber-600">
                            <input
                              type="number"
                              inputMode="decimal"
                              step="any"
                              min="0"
                              value={editPrice}
                              onChange={(e) => setEditPrice(e.target.value)}
                              placeholder="Opcional"
                              className="min-w-0 flex-1 bg-transparent py-1 pr-1 pl-2 text-right font-mono text-sm text-zinc-900 focus:outline-none"
                            />
                            <span className="shrink-0 pr-2 text-[11px] text-zinc-400">
                              /kg
                            </span>
                          </div>
                        ) : item.pricePerKg !== null ? (
                          <span className="font-semibold text-zinc-900">
                            {formatCurrency(item.pricePerKg, currency)}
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
                              title="Salvar"
                              className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Salvar
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={cancelEdit}
                              title="Cancelar"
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
                              onClick={() => startEdit(item)}
                              title="Editar preço"
                              className="rounded-lg p-1.5 text-zinc-500 hover:bg-stone-100 hover:text-zinc-900"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleDelete(item)}
                              title="Remover insumo"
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
        )}
      </section>
    </div>
  );
}
