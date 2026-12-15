"use client";

import { ChevronDown, ChevronUp, Layers, X } from "lucide-react";
import { formatGrams, formatYieldSummary } from "@/lib/formula";

interface YieldSectionProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  yieldUnits: string;
  yieldUnitWeightGrams: string;
  yieldPanSize: string;
  totalWeightGrams: number;
  onChangeUnits: (value: string) => void;
  onChangeUnitWeight: (value: string) => void;
  onChangePanSize: (value: string) => void;
  onClearYield: () => void;
}

export function YieldSection({
  isOpen,
  onToggleOpen,
  yieldUnits,
  yieldUnitWeightGrams,
  yieldPanSize,
  totalWeightGrams,
  onChangeUnits,
  onChangeUnitWeight,
  onChangePanSize,
  onClearYield,
}: YieldSectionProps) {
  const parsedUnits = parseInt(yieldUnits.trim(), 10);
  const parsedUnitWeight = parseFloat(
    yieldUnitWeightGrams.trim().replace(",", ".")
  );
  const summaryText = formatYieldSummary({
    yieldUnits:
      Number.isFinite(parsedUnits) && parsedUnits > 0 ? parsedUnits : null,
    yieldUnitWeightGrams:
      Number.isFinite(parsedUnitWeight) && parsedUnitWeight > 0
        ? parsedUnitWeight
        : null,
    yieldPanSize: yieldPanSize.trim() || null,
  });

  const hasAnyValue =
    yieldUnits.trim() !== "" ||
    yieldUnitWeightGrams.trim() !== "" ||
    yieldPanSize.trim() !== "";

  if (!isOpen) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50/60 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Layers className="h-3.5 w-3.5 text-amber-700" />
          <span className="font-semibold text-zinc-700">Rendimento</span>
          {summaryText ? (
            <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-900">
              {summaryText}
            </span>
          ) : (
            <span className="text-zinc-500">
              Opcional — unidades, peso por porção ou forma
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleOpen}
          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-stone-100"
        >
          <span>{summaryText ? "Editar rendimento" : "+ Adicionar rendimento"}</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-stone-200 bg-stone-50/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-amber-700" />
          <span className="text-xs font-semibold text-zinc-800">
            Rendimento da Fórmula
          </span>
          <span className="rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-500">
            Opcional
          </span>
        </div>

        <div className="flex items-center gap-2">
          {Number.isFinite(parsedUnits) &&
            parsedUnits > 0 &&
            totalWeightGrams > 0 &&
            yieldUnitWeightGrams.trim() === "" && (
              <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                Média estimada:{" "}
                <strong className="text-zinc-700">
                  {formatGrams(totalWeightGrams / parsedUnits)}
                </strong>
                /un
              </span>
            )}

          {hasAnyValue && (
            <button
              type="button"
              onClick={onClearYield}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-500 hover:bg-stone-200/70 hover:text-zinc-800"
            >
              <X className="h-3 w-3" />
              Limpar
            </button>
          )}

          <button
            type="button"
            onClick={onToggleOpen}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-stone-100"
          >
            <span>Recolher</span>
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <p className="mt-1 text-xs text-zinc-500">
        Informe quantas unidades/porções a receita rende para habilitar a escala
        por unidades na bancada.
      </p>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-3">
          <label
            htmlFor="yield-units"
            className="block text-xs font-medium text-zinc-700"
          >
            Unidades / Porções
          </label>
          <input
            id="yield-units"
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            value={yieldUnits}
            onChange={(e) => onChangeUnits(e.target.value)}
            placeholder="Ex: 12"
            className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-mono text-sm text-zinc-900 tabular-nums placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
          />
        </div>

        <div className="lg:col-span-3">
          <label
            htmlFor="yield-unit-weight"
            className="block text-xs font-medium text-zinc-700"
          >
            Peso por unidade (g)
          </label>
          <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
            <input
              id="yield-unit-weight"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={yieldUnitWeightGrams}
              onChange={(e) => onChangeUnitWeight(e.target.value)}
              placeholder="Ex: 80"
              className="min-w-0 flex-1 bg-transparent py-2 pr-1 pl-3 font-mono text-sm text-zinc-900 tabular-nums placeholder:text-zinc-400 focus:outline-none"
            />
            <span className="shrink-0 pr-3 font-mono text-xs text-zinc-400 select-none">
              g
            </span>
          </div>
        </div>

        <div className="sm:col-span-2 lg:col-span-6">
          <label
            htmlFor="yield-pan-size"
            className="block text-xs font-medium text-zinc-700"
          >
            Tamanho de forma
          </label>
          <input
            id="yield-pan-size"
            type="text"
            maxLength={120}
            value={yieldPanSize}
            onChange={(e) => onChangePanSize(e.target.value)}
            placeholder="Ex: forma de bolo inglês 22 cm"
            className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
