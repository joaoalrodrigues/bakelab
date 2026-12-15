"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Coins,
  Layers,
  Plus,
  RotateCcw,
  Scale,
  Sparkles,
  Trash2,
  Ungroup,
  Wheat,
} from "lucide-react";
import {
  SUGGESTED_INGREDIENT_GROUPS,
  type CurrencyCode,
} from "@/lib/constants";
import {
  groupEditorRows,
  type EditorGroupSection,
} from "@/lib/editor-groups";
import {
  formatCurrency,
  formatGrams,
  formatPct,
  normalizeIngredientName,
  type FormulaSummary,
} from "@/lib/formula";
import type { RecipeDraftIngredient } from "@/lib/recipe-draft";

interface IngredientsSectionProps {
  rows: RecipeDraftIngredient[];
  baseSummary: FormulaSummary;
  scaledSummary: FormulaSummary;
  baseCostPerUnit: number | null;
  currency: CurrencyCode;
  currencySymbol: string;
  currencyCode: string;
  isPro: boolean;
  catalogItems: Array<{ name: string; pricePerKg: number }>;
  catalogPriceMap: Map<string, number>;
  showPricing: boolean;
  onTogglePricing: () => void;
  isScaleOpen: boolean;
  onToggleScale: () => void;
  previewScaleFactor: number;
  previewTargetWeight: string;
  isPreviewScaled: boolean;
  onMultiplierChange: (val: number) => void;
  onTargetWeightChange: (raw: string) => void;
  onResetPreviewScale: () => void;
  onUpdateRow: (
    localId: string,
    patch: Partial<Omit<RecipeDraftIngredient, "localId">>
  ) => void;
  onUpdateRowPrice: (
    row: RecipeDraftIngredient,
    catalogPrice: number | null,
    nextValue: string
  ) => void;
  onAddRow: (groupName?: string) => void;
  onAddGroupRow: (groupLabel: string) => void;
  onRemoveRow: (localId: string) => void;
  onMoveRow: (index: number, direction: -1 | 1) => void;
  onMoveRowInGroup: (index: number, direction: -1 | 1) => void;
  onRenameGroup: (groupKey: string, nextName: string) => void;
  onUngroupSection: (groupKey: string) => void;
  onMoveGroup: (groupKey: string, direction: -1 | 1) => void;
}

export function IngredientsSection({
  rows,
  baseSummary,
  scaledSummary,
  baseCostPerUnit,
  currency,
  currencySymbol,
  currencyCode,
  isPro,
  catalogItems,
  catalogPriceMap,
  showPricing,
  onTogglePricing,
  isScaleOpen,
  onToggleScale,
  previewScaleFactor,
  previewTargetWeight,
  isPreviewScaled,
  onMultiplierChange,
  onTargetWeightChange,
  onResetPreviewScale,
  onUpdateRow,
  onUpdateRowPrice,
  onAddRow,
  onAddGroupRow,
  onRemoveRow,
  onMoveRow,
  onMoveRowInGroup,
  onRenameGroup,
  onUngroupSection,
  onMoveGroup,
}: IngredientsSectionProps) {
  const [showNewGroupPrompt, setShowNewGroupPrompt] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [showProCostHint, setShowProCostHint] = useState(false);

  const canShowCosts = isPro && showPricing;
  const useWideDesktopBreakpoint = canShowCosts || isScaleOpen;

  const sections: EditorGroupSection<RecipeDraftIngredient>[] = useMemo(
    () => groupEditorRows(rows),
    [rows]
  );

  const hasGroups = baseSummary.hasGroups;

  const namedSectionOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const s of sections) {
      if (s.name && !seen.has(s.key)) {
        seen.add(s.key);
        list.push(s.name);
      }
    }
    return list;
  }, [sections]);

  const availableGroupOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: string[] = [];
    for (const suggestion of SUGGESTED_INGREDIENT_GROUPS) {
      seen.add(suggestion.toLowerCase());
      options.push(suggestion);
    }
    for (const name of namedSectionOptions) {
      if (!seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        options.push(name);
      }
    }
    return options;
  }, [namedSectionOptions]);

  const handleCreateGroup = (label: string) => {
    const clean = label.trim().replace(/\s+/g, " ");
    if (!clean) return;
    onAddGroupRow(clean);
    setNewGroupName("");
    setShowNewGroupPrompt(false);
  };

  const renderGroupHeaderContent = (
    section: EditorGroupSection<RecipeDraftIngredient>,
    sectionIndex: number
  ) => {
    const groupSummary = scaledSummary.groups.find((g) => g.key === section.key);
    const subtotalWeight = groupSummary
      ? isPreviewScaled
        ? groupSummary.scaledSubtotalWeightGrams
        : groupSummary.subtotalWeightGrams
      : 0;
    const subtotalPct = groupSummary?.subtotalBakersPct ?? null;
    const subtotalCost = groupSummary?.hasPricing
      ? isPreviewScaled
        ? groupSummary.scaledSubtotalCost
        : groupSummary.subtotalCost
      : null;

    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Layers className="h-3.5 w-3.5 shrink-0 text-amber-700" />
          {section.name !== null ? (
            <input
              type="text"
              list="fornolab-ingredient-groups"
              maxLength={60}
              aria-label={`Nome da seção ${section.name}`}
              value={section.name}
              onChange={(e) => onRenameGroup(section.key, e.target.value)}
              className="min-w-[140px] max-w-[260px] rounded-md border border-stone-300/80 bg-white px-2 py-1 text-xs font-semibold text-zinc-900 focus:border-amber-600 focus:outline-none"
            />
          ) : (
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-600">
              Outros ingredientes (sem seção)
            </span>
          )}
          <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
            {formatGrams(subtotalWeight)} · {formatPct(subtotalPct)}
            {canShowCosts && subtotalCost !== null && (
              <> · {formatCurrency(subtotalCost, currency)}</>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => onAddRow(section.name ?? "")}
            className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-stone-50"
          >
            <Plus className="h-3 w-3" />
            Item
          </button>

          <button
            type="button"
            onClick={() => onMoveGroup(section.key, -1)}
            disabled={sectionIndex === 0}
            title="Mover seção para cima"
            className="rounded-md border border-stone-200 bg-white p-1 text-zinc-500 hover:bg-stone-100 hover:text-zinc-800 disabled:opacity-30"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onMoveGroup(section.key, 1)}
            disabled={sectionIndex === sections.length - 1}
            title="Mover seção para baixo"
            className="rounded-md border border-stone-200 bg-white p-1 text-zinc-500 hover:bg-stone-100 hover:text-zinc-800 disabled:opacity-30"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>

          {section.name !== null && (
            <button
              type="button"
              onClick={() => onUngroupSection(section.key)}
              title="Desagrupar itens desta seção"
              className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              <Ungroup className="h-3 w-3" />
              <span className="hidden sm:inline">Desagrupar</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderCardRow = (
    row: RecipeDraftIngredient,
    index: number,
    section: EditorGroupSection<RecipeDraftIngredient> | null,
    posInSection: number
  ) => {
    const computed = scaledSummary.ingredients[index];
    const matchedCatalogPrice = isPro
      ? (catalogPriceMap.get(normalizeIngredientName(row.name)) ?? null)
      : null;
    const usingCatalog =
      isPro && !row.isPriceOverride && matchedCatalogPrice !== null;
    const displayedPrice = usingCatalog
      ? String(matchedCatalogPrice)
      : row.pricePerKg;

    return (
      <div
        key={row.localId}
        className={`space-y-2.5 p-3.5 ${
          row.isBaseFlour ? "bg-amber-50/35" : "bg-white"
        }`}
      >
        {/* Line 1: Ingredient Name + Remove */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            list={
              isPro && catalogItems.length > 0
                ? "fornolab-catalog-ingredients"
                : undefined
            }
            aria-label={`Nome do ingrediente ${index + 1}`}
            value={row.name}
            onChange={(e) =>
              onUpdateRow(row.localId, { name: e.target.value })
            }
            placeholder="Ex: Farinha T65, Água, Levain..."
            className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm sm:text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => onRemoveRow(row.localId)}
            disabled={rows.length <= 1}
            aria-label={`Remover ingrediente ${index + 1}`}
            title="Remover ingrediente"
            className="inline-flex min-h-[42px] min-w-[42px] shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-zinc-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        {/* Line 2: Weight + % Padeiro + Base */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-[120px] flex-1 items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              aria-label={`Peso em gramas do ingrediente ${index + 1}`}
              value={row.weightGrams}
              onChange={(e) =>
                onUpdateRow(row.localId, {
                  weightGrams: e.target.value,
                })
              }
              placeholder="0"
              className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-2.5 text-right font-mono text-base font-semibold text-zinc-900 tabular-nums focus:outline-none"
            />
            <span className="shrink-0 pr-2.5 font-mono text-xs text-zinc-400 select-none">
              g
            </span>
          </div>

          <div
            className="min-w-[54px] shrink-0 text-right font-mono text-sm font-semibold text-zinc-800 tabular-nums"
            aria-label="Porcentagem do padeiro"
          >
            {formatPct(computed?.bakersPct ?? null)}
          </div>

          <button
            type="button"
            aria-pressed={row.isBaseFlour}
            onClick={() =>
              onUpdateRow(row.localId, {
                isBaseFlour: !row.isBaseFlour,
              })
            }
            className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
              row.isBaseFlour
                ? "border-amber-300 bg-amber-100/80 text-amber-950"
                : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-50"
            }`}
          >
            <Wheat className="h-3.5 w-3.5" />
            <span className="font-mono text-xs">
              {row.isBaseFlour ? "100% Base" : "Base"}
            </span>
          </button>
        </div>

        {/* Line 3 (PRO + Preços ativo): Price/kg + Cost */}
        {canShowCosts && (
          <div className="space-y-1 rounded-lg border border-stone-200/80 bg-stone-50/60 p-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-[140px] flex-1 items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  aria-label={`Preço por kg do ingrediente ${index + 1}`}
                  value={displayedPrice}
                  onChange={(e) =>
                    onUpdateRowPrice(row, matchedCatalogPrice, e.target.value)
                  }
                  placeholder="Preço/kg (opcional)"
                  className="min-w-0 flex-1 bg-transparent py-1.5 pr-1 pl-2.5 text-right font-mono text-sm text-zinc-900 tabular-nums placeholder:text-left placeholder:font-sans placeholder:text-xs placeholder:text-zinc-400 focus:outline-none"
                />
                <span className="shrink-0 pr-2.5 font-mono text-[11px] text-zinc-400 select-none">
                  {currencySymbol}/kg
                </span>
              </div>

              {computed?.cost !== null && (
                <div className="shrink-0 text-right font-mono text-xs font-semibold text-zinc-800 tabular-nums">
                  {formatCurrency(
                    isPreviewScaled ? computed.scaledCost : computed.cost,
                    currency
                  )}
                </div>
              )}
            </div>

            {usingCatalog && (
              <div className="text-[11px] text-emerald-700">
                Preço sincronizado do catálogo
              </div>
            )}
            {row.isPriceOverride && (
              <div className="flex items-center justify-between text-[11px] text-amber-800">
                <span>Sobrescrito nesta receita</span>
                {matchedCatalogPrice !== null && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateRow(row.localId, {
                        pricePerKg: "",
                        isPriceOverride: false,
                      })
                    }
                    className="font-medium underline hover:text-amber-950"
                  >
                    Usar catálogo
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Line 4 (Escala ativa): Scaled weight & cost */}
        {isPreviewScaled && (
          <div className="flex items-center justify-between rounded-md bg-amber-50/80 px-2.5 py-1 text-xs text-amber-900">
            <span>Na escala ({previewScaleFactor.toFixed(2)}x):</span>
            <span className="font-mono font-semibold tabular-nums">
              {formatGrams(computed?.scaledWeightGrams ?? 0)}
              {canShowCosts && computed?.scaledCost !== null && (
                <> · {formatCurrency(computed.scaledCost, currency)}</>
              )}
            </span>
          </div>
        )}

        {/* Card Footer: Reorder + Move to another section when grouped */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                section
                  ? onMoveRowInGroup(index, -1)
                  : onMoveRow(index, -1)
              }
              disabled={
                section ? posInSection === 0 : index === 0
              }
              aria-label={`Mover ingrediente ${index + 1} para cima`}
              title="Mover para cima"
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-stone-200 bg-white text-zinc-600 hover:bg-stone-100 hover:text-zinc-900 disabled:opacity-30"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                section
                  ? onMoveRowInGroup(index, 1)
                  : onMoveRow(index, 1)
              }
              disabled={
                section
                  ? posInSection === section.items.length - 1
                  : index === rows.length - 1
              }
              aria-label={`Mover ingrediente ${index + 1} para baixo`}
              title="Mover para baixo"
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-stone-200 bg-white text-zinc-600 hover:bg-stone-100 hover:text-zinc-900 disabled:opacity-30"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          </div>

          {hasGroups && namedSectionOptions.length > 0 && (
            <select
              aria-label={`Mover ${row.name || `ingrediente ${index + 1}`} para outra seção`}
              value={section?.name ?? ""}
              onChange={(e) =>
                onUpdateRow(row.localId, { groupName: e.target.value })
              }
              className="rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 text-xs text-zinc-700 focus:border-amber-600 focus:bg-white focus:outline-none"
            >
              <option value="">Sem seção</option>
              {namedSectionOptions.map((opt) => (
                <option key={opt} value={opt}>
                  Seção: {opt}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
    );
  };

  const renderDesktopRow = (
    row: RecipeDraftIngredient,
    index: number,
    section: EditorGroupSection<RecipeDraftIngredient> | null,
    posInSection: number
  ) => {
    const computed = scaledSummary.ingredients[index];
    const matchedCatalogPrice = isPro
      ? (catalogPriceMap.get(normalizeIngredientName(row.name)) ?? null)
      : null;
    const usingCatalog =
      isPro && !row.isPriceOverride && matchedCatalogPrice !== null;
    const displayedPrice = usingCatalog
      ? String(matchedCatalogPrice)
      : row.pricePerKg;

    return (
      <tr
        key={row.localId}
        className={row.isBaseFlour ? "bg-amber-50/30" : "bg-white"}
      >
        <td className="px-3 py-2 text-center">
          <div className="inline-flex items-center gap-0.5">
            <button
              type="button"
              onClick={() =>
                section ? onMoveRowInGroup(index, -1) : onMoveRow(index, -1)
              }
              disabled={section ? posInSection === 0 : index === 0}
              title="Mover para cima"
              className="rounded p-1 text-zinc-400 hover:bg-stone-100 hover:text-zinc-700 disabled:opacity-30"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                section ? onMoveRowInGroup(index, 1) : onMoveRow(index, 1)
              }
              disabled={
                section
                  ? posInSection === section.items.length - 1
                  : index === rows.length - 1
              }
              title="Mover para baixo"
              className="rounded p-1 text-zinc-400 hover:bg-stone-100 hover:text-zinc-700 disabled:opacity-30"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          </div>
        </td>

        <td className="px-3 py-2">
          <input
            type="text"
            list={
              isPro && catalogItems.length > 0
                ? "fornolab-catalog-ingredients"
                : undefined
            }
            value={row.name}
            onChange={(e) =>
              onUpdateRow(row.localId, { name: e.target.value })
            }
            placeholder="Ex: Farinha T65, Água, Levain..."
            className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
          />
        </td>

        <td className="px-3 py-2">
          <div className="flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
            <input
              type="number"
              step="any"
              min="0"
              value={row.weightGrams}
              onChange={(e) =>
                onUpdateRow(row.localId, {
                  weightGrams: e.target.value,
                })
              }
              placeholder="0"
              className="min-w-0 flex-1 bg-transparent py-1.5 pr-1 pl-2.5 text-right font-mono text-sm font-medium text-zinc-900 tabular-nums focus:outline-none"
            />
            <span className="shrink-0 pr-2.5 font-mono text-xs text-zinc-400 select-none">
              g
            </span>
          </div>
        </td>

        {isScaleOpen && (
          <td className="px-3 py-2 text-right font-mono text-sm font-semibold text-amber-900 tabular-nums">
            {formatGrams(computed?.scaledWeightGrams ?? 0)}
          </td>
        )}

        <td className="px-3 py-2 text-center">
          <button
            type="button"
            aria-pressed={row.isBaseFlour}
            onClick={() =>
              onUpdateRow(row.localId, {
                isBaseFlour: !row.isBaseFlour,
              })
            }
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
              row.isBaseFlour
                ? "border-amber-300 bg-amber-100/80 text-amber-950"
                : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-50"
            }`}
          >
            <Wheat className="h-3 w-3" />
            <span>{row.isBaseFlour ? "100%" : "Base"}</span>
          </button>
        </td>

        <td className="px-3 py-2 text-right font-mono text-sm font-semibold text-zinc-800 tabular-nums">
          {formatPct(computed?.bakersPct ?? null)}
        </td>

        {canShowCosts && (
          <>
            <td className="px-3 py-2">
              <div className="flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                <input
                  type="number"
                  step="any"
                  min="0"
                  aria-label={`Preço por kg do ingrediente ${index + 1}`}
                  value={displayedPrice}
                  onChange={(e) =>
                    onUpdateRowPrice(row, matchedCatalogPrice, e.target.value)
                  }
                  placeholder="—"
                  className="min-w-0 flex-1 bg-transparent py-1.5 pr-1 pl-2 text-right font-mono text-xs font-medium text-zinc-900 tabular-nums placeholder:text-zinc-300 focus:outline-none"
                />
                <span className="shrink-0 pr-2 font-mono text-[10px] text-zinc-400 select-none">
                  /kg
                </span>
              </div>
              {usingCatalog && (
                <div className="mt-0.5 text-right font-mono text-[10px] text-emerald-700">
                  catálogo
                </div>
              )}
              {row.isPriceOverride && (
                <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[10px]">
                  <span className="font-mono text-amber-800">sobrescrito</span>
                  {matchedCatalogPrice !== null && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateRow(row.localId, {
                          pricePerKg: "",
                          isPriceOverride: false,
                        })
                      }
                      className="text-zinc-500 underline hover:text-zinc-800"
                    >
                      catálogo
                    </button>
                  )}
                </div>
              )}
            </td>

            <td className="px-3 py-2 text-right font-mono text-xs tabular-nums">
              {computed?.cost !== null ? (
                <div>
                  <span
                    className={`font-semibold ${
                      isPreviewScaled ? "text-amber-900" : "text-zinc-800"
                    }`}
                  >
                    {formatCurrency(
                      isPreviewScaled ? computed.scaledCost : computed.cost,
                      currency
                    )}
                  </span>
                  {isPreviewScaled && (
                    <div className="text-[10px] text-zinc-400">
                      orig: {formatCurrency(computed.cost, currency)}
                    </div>
                  )}
                </div>
              ) : (
                <span className="text-zinc-300">—</span>
              )}
            </td>
          </>
        )}

        <td className="px-3 py-2 text-center">
          <button
            type="button"
            onClick={() => onRemoveRow(row.localId)}
            disabled={rows.length <= 1}
            title="Remover ingrediente"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </td>
      </tr>
    );
  };

  const desktopColCount =
    6 + (isScaleOpen ? 1 : 0) + (canShowCosts ? 2 : 0);

  return (
    <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
      {/* Section Header + On-Demand Feature Toggles */}
      <div className="flex flex-col gap-3 border-b border-stone-200 bg-stone-50/80 px-4 py-3.5 sm:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <Wheat className="h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-zinc-900">
                  Ingredientes &amp; Porcentagem do Padeiro
                </h2>
                <span className="rounded-full border border-stone-200 bg-white px-2 py-0.5 font-mono text-[11px] text-zinc-600">
                  {rows.length} {rows.length === 1 ? "item" : "itens"}
                </span>
              </div>
              <p className="text-xs text-zinc-500">
                Marque a{" "}
                <strong className="text-zinc-700">Farinha Base (100%)</strong>{" "}
                para calcular automaticamente todas as porcentagens.
              </p>
            </div>
          </div>

          {/* Compact On-Demand Toggles */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowNewGroupPrompt((prev) => !prev)}
              aria-expanded={showNewGroupPrompt}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                showNewGroupPrompt || hasGroups
                  ? "border-amber-300 bg-amber-50 text-amber-950"
                  : "border-stone-200 bg-white text-zinc-700 hover:bg-stone-100"
              }`}
            >
              <Layers className="h-3.5 w-3.5 text-amber-700" />
              <span>{hasGroups ? "+ Nova seção" : "Organizar em seções"}</span>
            </button>

            <button
              type="button"
              onClick={onToggleScale}
              aria-pressed={isScaleOpen}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                isScaleOpen || isPreviewScaled
                  ? "border-amber-300 bg-amber-50 text-amber-950"
                  : "border-stone-200 bg-white text-zinc-700 hover:bg-stone-100"
              }`}
            >
              <Scale className="h-3.5 w-3.5 text-amber-700" />
              <span>
                {isPreviewScaled
                  ? `Escala (${previewScaleFactor.toFixed(2)}x)`
                  : "Simular escala"}
              </span>
            </button>

            {isPro ? (
              <button
                type="button"
                onClick={onTogglePricing}
                aria-pressed={showPricing}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  showPricing
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                    : "border-stone-200 bg-white text-zinc-700 hover:bg-stone-100"
                }`}
              >
                <Coins className="h-3.5 w-3.5" />
                <span>Preços ({currencySymbol}/kg)</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowProCostHint((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100/70"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-700" />
                <span>Custos · PRO</span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible: New Section Prompt */}
        {showNewGroupPrompt && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3">
            <span className="text-xs font-semibold text-amber-950">
              Nova seção:
            </span>
            {SUGGESTED_INGREDIENT_GROUPS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleCreateGroup(preset)}
                className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-950 hover:bg-amber-100"
              >
                + {preset}
              </button>
            ))}
            <div className="flex flex-1 items-center gap-1.5 min-w-[200px]">
              <input
                type="text"
                maxLength={60}
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleCreateGroup(newGroupName);
                  }
                }}
                placeholder="Ou digite um nome personalizado..."
                className="min-w-0 flex-1 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
              />
              <button
                type="button"
                disabled={newGroupName.trim().length === 0}
                onClick={() => handleCreateGroup(newGroupName)}
                className="rounded-md bg-zinc-900 px-3 py-1 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-40"
              >
                Criar
              </button>
            </div>
          </div>
        )}

        {/* Collapsible: Non-destructive Bench Scaler */}
        {isScaleOpen && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 text-xs text-zinc-600">
                <span>Multiplicador:</span>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={Number(previewScaleFactor.toFixed(2))}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (Number.isFinite(val) && val > 0) {
                      onMultiplierChange(val);
                    }
                  }}
                  className="w-16 rounded border border-stone-200 px-2 py-1 font-mono text-xs font-semibold text-zinc-900 tabular-nums focus:border-amber-600 focus:outline-none"
                />
              </label>

              <label className="flex items-center gap-1.5 text-xs text-zinc-600">
                <span>Peso Total Desejado (g):</span>
                <input
                  type="number"
                  step="10"
                  min="1"
                  placeholder={String(Math.round(baseSummary.totalWeightGrams))}
                  value={previewTargetWeight}
                  onChange={(e) => onTargetWeightChange(e.target.value)}
                  className="w-24 rounded border border-stone-200 px-2 py-1 font-mono text-xs font-semibold text-zinc-900 tabular-nums placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
                />
              </label>
            </div>

            {isPreviewScaled && (
              <button
                type="button"
                onClick={onResetPreviewScale}
                className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
              >
                <RotateCcw className="h-3 w-3" />
                Resetar 1x
              </button>
            )}
          </div>
        )}

        {/* PRO Links Bar (only when pricing is open) */}
        {canShowCosts && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
            <span>
              Preços opcionais por kg em{" "}
              <strong className="font-mono text-zinc-700">
                {currencyCode} ({currencySymbol})
              </strong>
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/insumos"
                className="font-medium text-amber-800 underline decoration-amber-400 underline-offset-2 hover:text-amber-900"
              >
                Meus Insumos ({catalogItems.length})
              </Link>
              <Link
                href="/conta"
                className="font-medium text-zinc-600 underline decoration-stone-300 underline-offset-2 hover:text-zinc-900"
              >
                Alterar moeda
              </Link>
            </div>
          </div>
        )}

        {/* FREE Plan Cost Hint */}
        {!isPro && showProCostHint && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
            <span>
              O cálculo de <strong>custo por ingrediente, fornada e unidade</strong>{" "}
              com catálogo global faz parte do <strong>Plano PRO</strong>.
            </span>
            <Link
              href="/conta"
              className="font-semibold text-amber-900 underline hover:text-amber-700"
            >
              Ver planos na Conta →
            </Link>
          </div>
        )}
      </div>

      {isPreviewScaled && (
        <div className="border-b border-amber-200 bg-amber-50/75 px-4 py-2 text-xs text-amber-900 sm:px-5">
          Visualizando escala proporcional temporária de{" "}
          <strong className="font-mono">{previewScaleFactor.toFixed(2)}x</strong>{" "}
          ({formatGrams(scaledSummary.scaledTotalWeightGrams)}
          {canShowCosts && scaledSummary.hasPricing && (
            <>
              {" · "}
              <strong className="font-mono">
                {formatCurrency(scaledSummary.scaledTotalCost, currency)}
              </strong>
            </>
          )}
          ). <strong>Os pesos salvos da versão não serão alterados.</strong>
        </div>
      )}

      {!baseSummary.hasBaseFlour && (
        <div className="border-b border-rose-200 bg-rose-50/80 px-4 py-2.5 text-xs font-medium text-rose-800 sm:px-5">
          Marque pelo menos um ingrediente com peso &gt; 0 g como{" "}
          <strong>Farinha Base (100%)</strong> para calcular a Porcentagem do
          Padeiro.
        </div>
      )}

      {isPro && catalogItems.length > 0 && (
        <datalist id="fornolab-catalog-ingredients">
          {catalogItems.map((item) => (
            <option key={item.name} value={item.name} />
          ))}
        </datalist>
      )}

      <datalist id="fornolab-ingredient-groups">
        {availableGroupOptions.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>

      {/* Stacked Card View (Mobile & Tablet, or < xl when costs/scale are visible) */}
      <div className={useWideDesktopBreakpoint ? "xl:hidden" : "md:hidden"}>
        {hasGroups ? (
          <div className="divide-y divide-stone-200">
            {sections.map((section, sectionIndex) => (
              <div key={section.key}>
                <div className="border-b border-stone-200 bg-stone-100/90 px-3.5 py-2.5">
                  {renderGroupHeaderContent(section, sectionIndex)}
                </div>
                <div className="divide-y divide-stone-200">
                  {section.items.map(({ row, index }, posInSection) =>
                    renderCardRow(row, index, section, posInSection)
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="divide-y divide-stone-200">
            {rows.map((row, index) => renderCardRow(row, index, null, index))}
          </div>
        )}

        {/* Card Footer: Add Button + Summary */}
        <div className="space-y-3 border-t border-stone-200 bg-stone-50/90 p-3.5 text-xs">
          <button
            type="button"
            onClick={() => onAddRow()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 shadow-sm hover:bg-stone-50"
          >
            <Plus className="h-4 w-4" />
            Adicionar ingrediente
          </button>

          <div className="grid grid-cols-2 gap-2 rounded-lg border border-stone-200 bg-white p-3">
            <div>
              <div className="text-[11px] text-zinc-500">Peso Total</div>
              <div className="font-mono text-sm font-bold text-zinc-900 tabular-nums">
                {formatGrams(baseSummary.totalWeightGrams)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-zinc-500">Farinha Base</div>
              <div className="font-mono text-sm font-semibold text-zinc-800 tabular-nums">
                {formatGrams(baseSummary.totalBaseFlourGrams)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500">Status da Base</div>
              <div className="font-mono font-semibold text-amber-800">
                {baseSummary.hasBaseFlour ? "Base = 100%" : "Sem base"}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-zinc-500">% Total</div>
              <div className="font-mono font-semibold text-zinc-700 tabular-nums">
                {baseSummary.hasBaseFlour && baseSummary.totalBaseFlourGrams > 0
                  ? formatPct(
                      (baseSummary.totalWeightGrams /
                        baseSummary.totalBaseFlourGrams) *
                        100
                    )
                  : "—"}
              </div>
            </div>
            {canShowCosts && baseSummary.hasPricing && (
              <>
                <div className="border-t border-stone-100 pt-2">
                  <div className="text-[11px] text-zinc-500">
                    Custo Total
                    {!baseSummary.hasCompletePricing ? " (parcial)" : ""}
                  </div>
                  <div className="font-mono text-sm font-bold text-zinc-900 tabular-nums">
                    {formatCurrency(baseSummary.totalCost, currency)}
                  </div>
                </div>
                <div className="border-t border-stone-100 pt-2 text-right">
                  <div className="text-[11px] text-zinc-500">
                    Custo / unidade
                  </div>
                  <div className="font-mono text-sm font-semibold text-zinc-800 tabular-nums">
                    {formatCurrency(baseCostPerUnit, currency)}
                  </div>
                </div>
              </>
            )}
            {isPreviewScaled && (
              <div className="col-span-2 flex items-center justify-between border-t border-stone-100 pt-2 text-amber-900">
                <span>Total na escala ({previewScaleFactor.toFixed(2)}x)</span>
                <span className="font-mono font-bold tabular-nums">
                  {formatGrams(scaledSummary.scaledTotalWeightGrams)}
                  {canShowCosts && scaledSummary.hasPricing && (
                    <> · {formatCurrency(scaledSummary.scaledTotalCost, currency)}</>
                  )}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Desktop Table View (no horizontal overflow!) */}
      <div
        className={`hidden overflow-x-auto ${
          useWideDesktopBreakpoint ? "xl:block" : "md:block"
        }`}
      >
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50/50 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
              <th className="w-14 px-3 py-2.5 text-center">Ordem</th>
              <th className="px-3 py-2.5">Ingrediente</th>
              <th className="w-32 px-3 py-2.5 text-right">Peso (g)</th>
              {isScaleOpen && (
                <th className="w-28 px-3 py-2.5 text-right text-amber-800">
                  Escala ({previewScaleFactor.toFixed(2)}x)
                </th>
              )}
              <th className="w-24 px-3 py-2.5 text-center">Base</th>
              <th className="w-24 px-3 py-2.5 text-right">% Padeiro</th>
              {canShowCosts && (
                <>
                  <th className="w-32 px-3 py-2.5 text-right">
                    Preço/kg ({currencySymbol})
                  </th>
                  <th className="w-24 px-3 py-2.5 text-right">Custo</th>
                </>
              )}
              <th className="w-12 px-3 py-2.5 text-center">
                <span className="sr-only">Remover</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {hasGroups
              ? sections.map((section, sectionIndex) => (
                  <Fragment key={section.key}>
                    <tr className="border-t border-stone-200 bg-stone-100/90">
                      <td colSpan={desktopColCount} className="px-3.5 py-2">
                        {renderGroupHeaderContent(section, sectionIndex)}
                      </td>
                    </tr>
                    {section.items.map(({ row, index }, posInSection) =>
                      renderDesktopRow(row, index, section, posInSection)
                    )}
                  </Fragment>
                ))
              : rows.map((row, index) =>
                  renderDesktopRow(row, index, null, index)
                )}
          </tbody>
          <tfoot className="border-t border-stone-200 bg-stone-50/90 text-xs">
            <tr>
              <td colSpan={2} className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => onAddRow()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 shadow-sm hover:bg-stone-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar ingrediente
                </button>
              </td>
              <td className="px-3 py-3 text-right font-mono font-bold text-zinc-900 tabular-nums">
                <div>Total: {formatGrams(baseSummary.totalWeightGrams)}</div>
                <div className="text-[11px] font-normal text-zinc-500">
                  Base: {formatGrams(baseSummary.totalBaseFlourGrams)}
                </div>
              </td>
              {isScaleOpen && (
                <td className="px-3 py-3 text-right font-mono font-bold text-amber-900 tabular-nums">
                  {formatGrams(scaledSummary.scaledTotalWeightGrams)}
                </td>
              )}
              <td className="px-3 py-3 text-center font-mono font-semibold text-amber-800">
                {baseSummary.hasBaseFlour ? "Base = 100%" : "Sem base"}
              </td>
              <td className="px-3 py-3 text-right font-mono text-zinc-600 tabular-nums">
                {baseSummary.hasBaseFlour && baseSummary.totalBaseFlourGrams > 0
                  ? formatPct(
                      (baseSummary.totalWeightGrams /
                        baseSummary.totalBaseFlourGrams) *
                        100
                    )
                  : "—"}
              </td>
              {canShowCosts && (
                <td
                  colSpan={2}
                  className="px-3 py-3 text-right font-mono tabular-nums"
                >
                  {baseSummary.hasPricing ? (
                    <div>
                      <div
                        className={`font-bold ${
                          isPreviewScaled ? "text-amber-900" : "text-zinc-900"
                        }`}
                      >
                        {formatCurrency(
                          isPreviewScaled
                            ? scaledSummary.scaledTotalCost
                            : baseSummary.totalCost,
                          currency
                        )}
                      </div>
                      {baseCostPerUnit !== null && (
                        <div className="text-[11px] font-normal text-zinc-500">
                          {formatCurrency(baseCostPerUnit, currency)}/un
                        </div>
                      )}
                      {!baseSummary.hasCompletePricing && (
                        <div className="text-[10px] font-normal text-amber-700">
                          parcial ({baseSummary.pricedIngredientsCount}/
                          {baseSummary.ingredients.length})
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-zinc-400">—</span>
                  )}
                </td>
              )}
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
