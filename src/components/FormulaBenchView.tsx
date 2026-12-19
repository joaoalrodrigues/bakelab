"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Coins,
  ChevronDown,
  ChevronUp,
  Droplets,
  FlaskConical,
  Layers,
  Lock,
  RotateCcw,
  Scale,
  Wheat,
  X,
} from "lucide-react";
import {
  DEFAULT_CURRENCY,
  getIngredientTypeLabel,
  getPrefermentTypeLabel,
  PERCENTAGE_BASE_MODES,
  type CurrencyCode,
} from "@/lib/constants";
import {
  computeCostPerUnit,
  computeFormulaSummary,
  formatCurrency,
  formatGrams,
  formatMultiplier,
  formatNumberPt,
  formatPct,
  formatYieldUnits,
  hasYieldInfo,
  scaleFactorFromTargetUnits,
  scaleFactorFromTargetWeight,
  type ComputedIngredient,
} from "@/lib/formula";
import type { VersionSnapshot } from "@/lib/diff";
import { MarkdownPreview } from "@/components/MarkdownPreview";

interface FormulaBenchViewProps {
  recipeId?: string;
  version: VersionSnapshot;
  currency?: CurrencyCode;
  showCosts?: boolean;
  canScale?: boolean;
  scaleFactor?: number;
  onScaleFactorChange?: (factor: number) => void;
}

const MULTIPLIER_PRESETS = [0.5, 1, 1.5, 2, 3];

export function FormulaBenchView({
  recipeId,
  version,
  currency = DEFAULT_CURRENCY,
  showCosts = false,
  canScale = true,
  scaleFactor: controlledScaleFactor,
  onScaleFactorChange,
}: FormulaBenchViewProps) {
  const formulaOptions = useMemo(
    () => ({
      percentageBaseMode: version.percentageBaseMode,
      showHydration: version.showHydration,
      prefermentGroups: version.prefermentGroups,
    }),
    [
      version.percentageBaseMode,
      version.prefermentGroups,
      version.showHydration,
    ]
  );

  const baseSummary = useMemo(
    () => computeFormulaSummary(version.ingredients, 1, formulaOptions),
    [formulaOptions, version.ingredients]
  );

  const [internalScaleFactor, setInternalScaleFactor] = useState<number>(1);
  const rawScaleFactor =
    typeof controlledScaleFactor === "number" &&
    Number.isFinite(controlledScaleFactor) &&
    controlledScaleFactor > 0
      ? controlledScaleFactor
      : internalScaleFactor;
  const scaleFactor = canScale ? rawScaleFactor : 1;

  const setScaleFactor = (nextFactor: number) => {
    setInternalScaleFactor(nextFactor);
    onScaleFactorChange?.(nextFactor);
  };
  const [multiplierInput, setMultiplierInput] = useState<string>("1");
  const [targetWeightInput, setTargetWeightInput] = useState<string>("");
  const [targetUnitsInput, setTargetUnitsInput] = useState<string>("");
  const [scaleError, setScaleError] = useState<{
    field: "multiplier" | "weight" | "units";
    message: string;
  } | null>(null);
  const [showMassPct, setShowMassPct] = useState<boolean>(
    () => baseSummary.percentageBaseMode === "custom_base"
  );
  const [preferKg, setPreferKg] = useState<boolean>(true);
  const [activeAuditCard, setActiveAuditCard] = useState<
    "totalHydration" | "finalHydration" | "flour" | "salt" | null
  >(null);

  const baseYieldUnits =
    typeof version.yieldUnits === "number" &&
    Number.isFinite(version.yieldUnits) &&
    version.yieldUnits > 0
      ? version.yieldUnits
      : null;

  const showYieldCard = hasYieldInfo(version);

  const scaledSummary = useMemo(
    () =>
      computeFormulaSummary(version.ingredients, scaleFactor, formulaOptions),
    [formulaOptions, scaleFactor, version.ingredients]
  );

  const percentageBaseMode = scaledSummary.percentageBaseMode;
  const showDualMassColumn =
    showMassPct && percentageBaseMode !== "total_weight";
  const primaryPctLabel =
    percentageBaseMode === "total_weight"
      ? "% Massa"
      : percentageBaseMode === "custom_base"
        ? "% Base"
        : "% Padeiro";
  const baseModeLabel =
    PERCENTAGE_BASE_MODES.find((m) => m.value === percentageBaseMode)
      ?.shortLabel ?? "Farinha total";
  const footerBaseLabel =
    percentageBaseMode === "custom_base"
      ? "Base Selecionada (100%)"
      : scaledSummary.hasPreferment
        ? "Farinha Total (100%)"
        : "Farinha Base (100%)";

  const formatW = (grams: number) => formatGrams(grams, { preferKg });
  const hasOver1000g =
    baseSummary.totalWeightGrams >= 1000 ||
    scaledSummary.scaledTotalWeightGrams >= 1000;

  const hasVisiblePricing = showCosts && scaledSummary.hasPricing;
  const tableColSpan =
    3 + (showDualMassColumn ? 1 : 0) + (hasVisiblePricing ? 1 : 0);

  const renderIngredientPriceMeta = (ing: ComputedIngredient) => {
    if (!showCosts) return null;
    if (ing.isPreferment && ing.prefermentCostDetails) {
      const d = ing.prefermentCostDetails;
      if (d.flourPricePerKg === null && d.waterPricePerKg === null) {
        return null;
      }
      return (
        <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-[11px] text-zinc-500 tabular-nums">
          <span className="rounded border border-sky-200 bg-sky-50 px-1 py-0 text-[9px] font-semibold text-sky-800">
            composição
          </span>
          <span>
            {formatW(d.scaledFlourGrams)} farinha
            {d.flourPricePerKg !== null
              ? ` × ${formatCurrency(d.flourPricePerKg, currency)}/kg`
              : ""}
            {d.waterWithoutPrice
              ? " · água sem preço"
              : d.waterPricePerKg !== null
                ? ` + ${formatW(d.scaledWaterGrams)} água × ${formatCurrency(d.waterPricePerKg, currency)}/kg`
                : ""}
          </span>
        </div>
      );
    }
    if (ing.pricePerKg === null) return null;
    return (
      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-zinc-400 tabular-nums">
        <span>{formatCurrency(ing.pricePerKg, currency)}/kg</span>
        {ing.priceSource === "catalog" && (
          <span className="rounded border border-emerald-200 bg-emerald-50 px-1 py-0 text-[9px] font-semibold text-emerald-700">
            catálogo
          </span>
        )}
        {ing.priceSource === "override" && (
          <span className="rounded border border-amber-200 bg-amber-50 px-1 py-0 text-[9px] font-semibold text-amber-800">
            sobrescrito
          </span>
        )}
      </div>
    );
  };

  const renderIngredientBadges = (ing: ComputedIngredient) => (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-medium text-zinc-900">{ing.name}</span>
        {ing.isBaseFlour && percentageBaseMode !== "total_weight" && (
          <span className="whitespace-nowrap rounded border border-amber-300/80 bg-amber-100/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
            {ing.isSingleBase100 ? "100%" : "BASE"}
          </span>
        )}
        {ing.isPreferment && ing.prefermentBreakdown && (
          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-900">
            <FlaskConical className="h-2.5 w-2.5 shrink-0" />
            {getPrefermentTypeLabel(ing.prefermentBreakdown.prefermentType)}
            {ing.prefermentBreakdown.hydrationPct !== null
              ? ` · ${formatPct(ing.prefermentBreakdown.hydrationPct)}`
              : ""}
          </span>
        )}
        {!ing.isPreferment &&
          !ing.isBaseFlour &&
          ing.effectiveIngredientType !== "other" && (
            <span className="whitespace-nowrap rounded border border-stone-200 bg-stone-50 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600">
              {getIngredientTypeLabel(ing.effectiveIngredientType)}
            </span>
          )}
      </div>
      {ing.isPreferment && ing.prefermentBreakdown && (
        <div className="mt-0.5 whitespace-nowrap font-mono text-[11px] text-sky-800/90 tabular-nums">
          {formatW(ing.prefermentBreakdown.scaledFlourGrams)} farinha +{" "}
          {formatW(ing.prefermentBreakdown.scaledWaterGrams)} água
        </div>
      )}
      {!ing.isPreferment && ing.effectiveWaterGrams > 0 && (
        <div className="mt-0.5 whitespace-nowrap font-mono text-[11px] text-sky-700 tabular-nums">
          {formatW(ing.scaledEffectiveWaterGrams)} de água (
          {formatPct(ing.effectiveHydrationContributionPct)})
        </div>
      )}
    </>
  );

  const costPerUnit = useMemo(
    () =>
      hasVisiblePricing
        ? computeCostPerUnit(baseSummary.totalCost, baseYieldUnits)
        : null,
    [baseSummary.totalCost, baseYieldUnits, hasVisiblePricing]
  );

  const isScaled = Math.abs(scaleFactor - 1) > 0.001;

  const handleMultiplierPreset = (value: number) => {
    if (!Number.isFinite(value) || value <= 0) return;
    setScaleFactor(value);
    setMultiplierInput(formatNumberPt(value, 0, 2));
    setTargetWeightInput("");
    setTargetUnitsInput("");
    setScaleError(null);
  };

  const handleMultiplierInputChange = (raw: string) => {
    setMultiplierInput(raw);
    setTargetWeightInput("");
    setTargetUnitsInput("");

    const trimmed = raw.trim();
    if (trimmed === "") {
      setScaleError({
        field: "multiplier",
        message: "Informe um multiplicador maior que zero (ex.: 0,5 ou 2).",
      });
      return;
    }

    const normalized = trimmed.replace(",", ".");
    const parsed = Number(normalized);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setScaleError({
        field: "multiplier",
        message:
          "Multiplicador inválido: informe um número maior que zero (ex.: 0,5 ou 2).",
      });
      return;
    }

    setScaleError(null);
    setScaleFactor(parsed);
  };

  const handleTargetWeightChange = (raw: string) => {
    setTargetWeightInput(raw);
    setTargetUnitsInput("");
    const trimmed = raw.trim();
    if (trimmed === "") {
      setScaleError(null);
      setScaleFactor(1);
      setMultiplierInput("1");
      return;
    }
    const parsed = Number(trimmed.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setScaleError({
        field: "weight",
        message: "O peso total desejado deve ser maior que zero.",
      });
      return;
    }
    setScaleError(null);
    if (baseSummary.totalWeightGrams > 0) {
      const nextFactor = scaleFactorFromTargetWeight(
        baseSummary.totalWeightGrams,
        parsed
      );
      setScaleFactor(nextFactor);
      setMultiplierInput(formatNumberPt(nextFactor, 0, 2));
    }
  };

  const handleTargetUnitsChange = (raw: string) => {
    setTargetUnitsInput(raw);
    setTargetWeightInput("");
    const trimmed = raw.trim();
    if (trimmed === "") {
      setScaleError(null);
      setScaleFactor(1);
      setMultiplierInput("1");
      return;
    }
    const parsed = Number(trimmed.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setScaleError({
        field: "units",
        message: "A quantidade de unidades deve ser maior que zero.",
      });
      return;
    }
    setScaleError(null);
    if (baseYieldUnits !== null) {
      const nextFactor = scaleFactorFromTargetUnits(baseYieldUnits, parsed);
      setScaleFactor(nextFactor);
      setMultiplierInput(formatNumberPt(nextFactor, 0, 2));
    }
  };

  const resetScale = () => {
    setScaleFactor(1);
    setMultiplierInput("1");
    setTargetWeightInput("");
    setTargetUnitsInput("");
    setScaleError(null);
  };

  return (
    <div className="space-y-5">
      {/* Yield & Cost Summary Card (shown when yield or pricing info is present) */}
      {(showYieldCard || hasVisiblePricing) && (
        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-800">
                {showYieldCard ? (
                  <Layers className="h-3.5 w-3.5" />
                ) : (
                  <Coins className="h-3.5 w-3.5" />
                )}
              </div>
              <h3 className="text-sm font-semibold text-zinc-900">
                {showYieldCard && hasVisiblePricing
                  ? "Rendimento & Custo da Fórmula"
                  : showYieldCard
                    ? "Rendimento da Fórmula"
                    : "Custo da Fórmula"}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {baseYieldUnits !== null && (
                <div
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 ${
                    isScaled
                      ? "border-amber-300 bg-amber-50 text-amber-950"
                      : "border-stone-200 bg-stone-50 text-zinc-800"
                  }`}
                >
                  <span className="text-zinc-500">Porções:</span>
                  <strong className="font-mono font-semibold tabular-nums">
                    {formatYieldUnits(baseYieldUnits * scaleFactor)}
                  </strong>
                  {isScaled && (
                    <span className="font-mono text-[11px] text-amber-800/80 tabular-nums">
                      (orig: {formatYieldUnits(baseYieldUnits)})
                    </span>
                  )}
                </div>
              )}

              {typeof version.yieldUnitWeightGrams === "number" &&
                version.yieldUnitWeightGrams > 0 && (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-zinc-800">
                    <span className="text-zinc-500">Peso/unidade:</span>
                    <strong className="font-mono font-semibold tabular-nums">
                      {formatGrams(version.yieldUnitWeightGrams)}
                    </strong>
                  </div>
                )}

              {version.yieldPanSize && version.yieldPanSize.trim().length > 0 && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-zinc-800">
                  <span className="text-zinc-500">Forma:</span>
                  <strong className="font-medium text-zinc-900">
                    {version.yieldPanSize.trim()}
                  </strong>
                </div>
              )}

              {hasVisiblePricing && (
                <div
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 ${
                    isScaled
                      ? "border-amber-300 bg-amber-50 text-amber-950"
                      : "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                  }`}
                >
                  <Coins className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                  <span className="text-zinc-600">
                    {isScaled ? "Custo escalado:" : "Custo total:"}
                  </span>
                  <strong className="font-mono font-semibold tabular-nums">
                    {formatCurrency(scaledSummary.scaledTotalCost, currency)}
                  </strong>
                  {isScaled && (
                    <span className="font-mono text-[11px] text-amber-800/80 tabular-nums">
                      (orig: {formatCurrency(baseSummary.totalCost, currency)})
                    </span>
                  )}
                  {!scaledSummary.hasCompletePricing && (
                    <span className="text-[11px] text-amber-800">
                      · parcial ({scaledSummary.pricedIngredientsCount}/
                      {scaledSummary.ingredients.length})
                    </span>
                  )}
                </div>
              )}

              {costPerUnit !== null && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-zinc-800">
                  <span className="text-zinc-500">Custo/unidade:</span>
                  <strong className="font-mono font-semibold tabular-nums">
                    {formatCurrency(costPerUnit, currency)}
                  </strong>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Baking Metrics Card (contextual: shown only when hydration applies) */}
      {scaledSummary.shouldShowHydration && (
        <div className="rounded-xl border border-sky-200/80 bg-sky-50/45 p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-sky-200 bg-white text-sky-800">
                <Droplets className="h-3.5 w-3.5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-zinc-900">
                  Parâmetros Técnicos da Massa
                </h3>
                {scaledSummary.hasPreferment && (
                  <p className="text-[11px] text-zinc-600">
                    Clique em qualquer cartão para auditar a conta ({formatPct(scaledSummary.prefermentFlourPct)} de farinha pré-fermentada).
                  </p>
                )}
              </div>
            </div>
          </div>

          <div
            className={`grid grid-cols-2 gap-3 ${
              scaledSummary.hasPreferment ? "sm:grid-cols-4" : "sm:grid-cols-3"
            }`}
          >
            {scaledSummary.hasPreferment ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setActiveAuditCard((prev) =>
                      prev === "totalHydration" ? null : "totalHydration"
                    )
                  }
                  className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                    activeAuditCard === "totalHydration"
                      ? "border-sky-400 bg-white ring-1 ring-sky-300"
                      : "border-sky-200 bg-white hover:border-sky-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-sky-900">
                    <span>Hidratação Total (real)</span>
                    {activeAuditCard === "totalHydration" ? (
                      <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                    )}
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-sky-950 tabular-nums">
                    {formatPct(scaledSummary.totalHydrationPct)}
                  </div>
                  <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
                    {formatW(scaledSummary.scaledTotalWaterGrams)} água /{" "}
                    {formatW(scaledSummary.scaledTotalFlourGrams)} farinha
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setActiveAuditCard((prev) =>
                      prev === "finalHydration" ? null : "finalHydration"
                    )
                  }
                  className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                    activeAuditCard === "finalHydration"
                      ? "border-sky-400 bg-white ring-1 ring-sky-300"
                      : "border-stone-200 bg-white hover:border-stone-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-zinc-500">
                    <span>Hidratação Massa Final</span>
                    {activeAuditCard === "finalHydration" ? (
                      <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                    )}
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-semibold text-zinc-800 tabular-nums">
                    {formatPct(scaledSummary.finalDoughHydrationPct)}
                  </div>
                  <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
                    {formatW(scaledSummary.scaledFinalDoughWaterGrams)} /{" "}
                    {formatW(scaledSummary.scaledFinalDoughFlourGrams)}
                  </div>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setActiveAuditCard((prev) =>
                    prev === "totalHydration" ? null : "totalHydration"
                  )
                }
                className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                  activeAuditCard === "totalHydration"
                    ? "border-sky-400 bg-white ring-1 ring-sky-300"
                    : "border-sky-200 bg-white hover:border-sky-300"
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-sky-900">
                  <span>Hidratação</span>
                  {activeAuditCard === "totalHydration" ? (
                    <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                  )}
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-sky-950 tabular-nums">
                  {formatPct(scaledSummary.totalHydrationPct)}
                </div>
                <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  {formatW(scaledSummary.scaledTotalWaterGrams)} água
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setActiveAuditCard((prev) => (prev === "flour" ? null : "flour"))
              }
              className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                activeAuditCard === "flour"
                  ? "border-amber-400 bg-white ring-1 ring-amber-300"
                  : "border-stone-200 bg-white hover:border-stone-300"
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-zinc-500">
                <span>Farinha Total</span>
                {activeAuditCard === "flour" ? (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                )}
              </div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-zinc-900 tabular-nums">
                {formatW(scaledSummary.scaledTotalFlourGrams)}
              </div>
              {scaledSummary.hasPreferment ? (
                <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  {formatW(scaledSummary.scaledFinalDoughFlourGrams)} massa +{" "}
                  {formatW(scaledSummary.scaledPrefermentFlourGrams)} pré-f.
                </div>
              ) : (
                <div className="font-mono text-[11px] text-zinc-500">
                  Base 100% da fórmula
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                setActiveAuditCard((prev) => (prev === "salt" ? null : "salt"))
              }
              className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                activeAuditCard === "salt"
                  ? "border-amber-400 bg-white ring-1 ring-amber-300"
                  : "border-stone-200 bg-white hover:border-stone-300"
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-zinc-500">
                <span>Sal (% Farinha Total)</span>
                {activeAuditCard === "salt" ? (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                )}
              </div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-zinc-900 tabular-nums">
                {formatPct(scaledSummary.saltTotalFlourPct)}
              </div>
              {scaledSummary.totalSaltGrams > 0 ? (
                <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  {formatW(scaledSummary.scaledTotalSaltGrams)}
                  {scaledSummary.hasPreferment &&
                    scaledSummary.saltFinalDoughPct !== null && (
                      <> · {formatPct(scaledSummary.saltFinalDoughPct)} massa</>
                    )}
                </div>
              ) : (
                <div className="font-mono text-[11px] text-zinc-400">
                  Sem sal detectado
                </div>
              )}
            </button>
          </div>

          {activeAuditCard && (
            <div className="mt-3 rounded-lg border border-stone-200 bg-white p-3 text-xs">
              <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2">
                <span className="font-semibold text-zinc-900">
                  {activeAuditCard === "totalHydration"
                    ? `Detalhamento · Hidratação Total (${formatPct(scaledSummary.totalHydrationPct)})`
                    : activeAuditCard === "finalHydration"
                      ? `Detalhamento · Hidratação Massa Final (${formatPct(scaledSummary.finalDoughHydrationPct)})`
                      : activeAuditCard === "flour"
                        ? `Detalhamento · Farinha Total (${formatW(scaledSummary.scaledTotalFlourGrams)})`
                        : `Detalhamento · Sal (${formatPct(scaledSummary.saltTotalFlourPct)})`}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveAuditCard(null)}
                  className="rounded p-1 text-zinc-400 hover:bg-stone-100 hover:text-zinc-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {(activeAuditCard === "totalHydration" ||
                activeAuditCard === "finalHydration") && (
                <div className="mt-2 space-y-1 font-mono text-[11px] text-zinc-700">
                  {scaledSummary.hydrationAudit
                    .filter((e) =>
                      activeAuditCard === "finalHydration" ? e.isFinalDough : true
                    )
                    .map((entry, idx) => (
                      <div
                        key={`${entry.name}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2"
                      >
                        <span>
                          {entry.name} {formatW(entry.scaledWeightGrams)}
                          {entry.isPreferment
                            ? entry.hydrationPct !== null
                              ? ` (pré-f. ${formatPct(entry.hydrationPct)})`
                              : " (pré-f.)"
                            : entry.hydrationPct !== null
                              ? ` × ${formatPct(entry.hydrationPct)}`
                              : ""}
                        </span>
                        <span className="font-semibold text-sky-900 tabular-nums">
                          = {formatW(entry.scaledWaterGrams)} de água
                        </span>
                      </div>
                    ))}
                  <div className="border-t border-stone-100 pt-1.5 font-semibold text-zinc-900">
                    {activeAuditCard === "finalHydration"
                      ? `Total massa final: ${formatW(scaledSummary.scaledFinalDoughWaterGrams)} ÷ ${formatW(scaledSummary.scaledFinalDoughFlourGrams)} de farinha = ${formatPct(scaledSummary.finalDoughHydrationPct)}`
                      : `Total: ${formatW(scaledSummary.scaledTotalWaterGrams)} ÷ ${formatW(scaledSummary.scaledTotalFlourGrams)} de farinha = ${formatPct(scaledSummary.totalHydrationPct)}`}
                  </div>
                </div>
              )}
              {activeAuditCard === "flour" && (
                <div className="mt-2 space-y-1 font-mono text-[11px] text-zinc-700">
                  {scaledSummary.flourAudit.map((entry, idx) => (
                    <div
                      key={`${entry.name}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>
                        {entry.name}
                        {entry.isPreferment ? " (do pré-fermento)" : ""}
                      </span>
                      <span className="font-semibold text-zinc-900 tabular-nums">
                        {formatW(entry.scaledFlourGrams)} (
                        {formatPct(entry.pctOfTotalFlour)})
                      </span>
                    </div>
                  ))}
                  <div className="border-t border-stone-100 pt-1.5 font-semibold text-zinc-900">
                    Soma: {formatW(scaledSummary.scaledTotalFlourGrams)} (100,0%)
                  </div>
                </div>
              )}
              {activeAuditCard === "salt" && (
                <div className="mt-2 space-y-1 font-mono text-[11px] text-zinc-700">
                  {scaledSummary.saltAudit.length === 0 ? (
                    <div className="text-zinc-500">
                      Nenhum ingrediente do tipo Sal na fórmula.
                    </div>
                  ) : (
                    <>
                      {scaledSummary.saltAudit.map((entry, idx) => (
                        <div
                          key={`${entry.name}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <span>{entry.name}</span>
                          <span className="font-semibold text-zinc-900 tabular-nums">
                            {formatW(entry.scaledWeightGrams)} (
                            {formatPct(entry.pctOfTotalFlour)})
                          </span>
                        </div>
                      ))}
                      <div className="border-t border-stone-100 pt-1.5 font-semibold text-zinc-900">
                        Total: {formatW(scaledSummary.scaledTotalSaltGrams)} ÷{" "}
                        {formatW(scaledSummary.scaledTotalFlourGrams)} de farinha
                        total = {formatPct(scaledSummary.saltTotalFlourPct)}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Kitchen Counter Scaler Bar (authenticated users) or guest CTA */}
      {canScale ? (
        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
              <Scale className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">
                Escala de Bancada (Visualização Proporcional)
              </h3>
              <p className="text-xs text-zinc-500">
                Multiplique a receita, defina o peso total{baseYieldUnits !== null ? " ou escolha quantas unidades quer fazer" : ""} sem alterar a versão salva{" "}
                <span className="font-mono font-semibold text-zinc-700">
                  v{version.versionNumber}
                </span>
                .
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Quick Multiplier Presets */}
            <div className="flex items-center rounded-lg border border-stone-200 bg-stone-50 p-0.5">
              {MULTIPLIER_PRESETS.map((preset) => {
                const active =
                  targetWeightInput === "" &&
                  targetUnitsInput === "" &&
                  Math.abs(scaleFactor - preset) < 0.001;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleMultiplierPreset(preset)}
                    className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors ${
                      active
                        ? "bg-zinc-900 text-white shadow-sm"
                        : "text-zinc-700 hover:bg-white"
                    }`}
                  >
                    {formatMultiplier(preset)}
                  </button>
                );
              })}
            </div>

            {/* Custom Multiplier */}
            <label className="flex items-center gap-1.5 text-xs text-zinc-600">
              <span>Multiplicador:</span>
              <input
                type="text"
                inputMode="decimal"
                value={multiplierInput}
                onChange={(e) => handleMultiplierInputChange(e.target.value)}
                aria-invalid={scaleError?.field === "multiplier"}
                className={`w-20 rounded-lg border bg-white px-2.5 py-1.5 font-mono text-base font-medium text-zinc-900 tabular-nums focus:outline-none sm:text-xs ${
                  scaleError?.field === "multiplier"
                    ? "border-rose-400 bg-rose-50/40 focus:border-rose-500"
                    : "border-stone-200 focus:border-amber-600"
                }`}
              />
            </label>

            {/* Target Total Weight */}
            <label className="flex items-center gap-1.5 text-xs text-zinc-600">
              <span>Peso Total Desejado (g):</span>
              <input
                type="text"
                inputMode="decimal"
                placeholder={String(Math.round(baseSummary.totalWeightGrams))}
                value={targetWeightInput}
                onChange={(e) => handleTargetWeightChange(e.target.value)}
                aria-invalid={scaleError?.field === "weight"}
                className={`w-28 rounded-lg border bg-white px-2.5 py-1.5 font-mono text-base font-medium text-zinc-900 tabular-nums placeholder:text-zinc-400 focus:outline-none sm:text-xs ${
                  scaleError?.field === "weight"
                    ? "border-rose-400 bg-rose-50/40 focus:border-rose-500"
                    : "border-stone-200 focus:border-amber-600"
                }`}
              />
            </label>

            {/* Target Units (when yieldUnits is set) */}
            {baseYieldUnits !== null && (
              <label className="flex items-center gap-1.5 text-xs text-zinc-600">
                <span>Quero fazer (unidades):</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder={String(baseYieldUnits)}
                  value={targetUnitsInput}
                  onChange={(e) => handleTargetUnitsChange(e.target.value)}
                  aria-invalid={scaleError?.field === "units"}
                  className={`w-24 rounded-lg border bg-white px-2.5 py-1.5 font-mono text-base font-medium text-zinc-900 tabular-nums placeholder:text-zinc-400 focus:outline-none sm:text-xs ${
                    scaleError?.field === "units"
                      ? "border-rose-400 bg-rose-50/40 focus:border-rose-500"
                      : "border-stone-200 focus:border-amber-600"
                  }`}
                />
              </label>
            )}

            {(isScaled || scaleError !== null) && (
              <button
                type="button"
                onClick={resetScale}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Resetar 1x
              </button>
            )}
          </div>
        </div>

        {scaleError && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{scaleError.message}</span>
          </div>
        )}

        {isScaled && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
            <span>
              Exibindo fórmula escalada em{" "}
              <strong className="font-mono">{formatMultiplier(scaleFactor)}</strong> (de{" "}
              <span className="font-mono">{formatGrams(baseSummary.totalWeightGrams)}</span>{" "}
              para{" "}
              <strong className="font-mono">
                {formatGrams(scaledSummary.scaledTotalWeightGrams)}
              </strong>
              {baseYieldUnits !== null && (
                <>
                  {" · "}
                  <strong className="font-mono">
                    {formatYieldUnits(baseYieldUnits * scaleFactor)}
                  </strong>
                </>
              )}
              {hasVisiblePricing && (
                <>
                  {" · custo da fornada: "}
                  <strong className="font-mono">
                    {formatCurrency(scaledSummary.scaledTotalCost, currency)}
                  </strong>
                </>
              )}
              ). A porcentagem do padeiro permanece idêntica.
            </span>
          </div>
        )}
      </div>
      ) : (
        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/70 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-amber-800">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">
                Ferramentas de bancada disponíveis na conta gratuita
              </h3>
              <p className="mt-0.5 text-xs text-zinc-600">
                Entre ou crie uma conta para escalar a fórmula, imprimir em PDF
                A4, consultar o histórico de revisões e fazer fork.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={
                recipeId
                  ? `/login?next=${encodeURIComponent(`/recipes/${recipeId}`)}`
                  : "/login"
              }
              className="inline-flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100 sm:min-h-0"
            >
              Entrar
            </Link>
            <Link
              href={
                recipeId
                  ? `/cadastro?next=${encodeURIComponent(`/recipes/${recipeId}`)}`
                  : "/cadastro"
              }
              className="inline-flex min-h-[44px] items-center rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 sm:min-h-0"
            >
              Criar conta
            </Link>
          </div>
        </div>
      )}

      {/* Main Counter Grid: Ingredients Table + Instructions */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Ingredients Card */}
        <section className="lg:col-span-5">
          <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-4 py-3">
              <div className="flex items-center gap-2">
                <Wheat className="h-4 w-4 text-amber-700" />
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900">
                    {percentageBaseMode === "total_weight"
                      ? "Fórmula (% da Massa Total)"
                      : percentageBaseMode === "custom_base"
                        ? "Fórmula & Base Selecionada"
                        : "Fórmula & Porcentagem do Padeiro"}
                  </h2>
                  <p className="font-mono text-[10px] text-zinc-500">
                    Base: {baseModeLabel} ·{" "}
                    {scaledSummary.hasGroups
                      ? `${scaledSummary.groups.length} ${
                          scaledSummary.groups.length === 1 ? "seção" : "seções"
                        } · `
                      : ""}
                    {scaledSummary.ingredients.length} itens
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {hasOver1000g && (
                  <button
                    type="button"
                    aria-pressed={preferKg}
                    onClick={() => setPreferKg((prev) => !prev)}
                    className={`rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                      preferKg
                        ? "border-amber-300 bg-amber-50 text-amber-950"
                        : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-100"
                    }`}
                  >
                    {preferKg ? "kg" : "g / kg"}
                  </button>
                )}
                {percentageBaseMode !== "total_weight" && (
                  <button
                    type="button"
                    aria-pressed={showMassPct}
                    onClick={() => setShowMassPct((prev) => !prev)}
                    className={`rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                      showMassPct
                        ? "border-amber-300 bg-amber-50 text-amber-950"
                        : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-100"
                    }`}
                  >
                    {showMassPct ? "Ocultar % massa" : "+ % massa"}
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-stone-200 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
                    <th className="px-4 py-2.5">Ingrediente</th>
                    <th className="px-3 py-2.5 text-right">Peso</th>
                    <th className="px-3 py-2.5 text-right">{primaryPctLabel}</th>
                    {showDualMassColumn && (
                      <th className="px-3 py-2.5 text-right">% Massa</th>
                    )}
                    {hasVisiblePricing && (
                      <th className="px-4 py-2.5 text-right">Custo</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {scaledSummary.hasGroups
                    ? scaledSummary.groups.map((group) => (
                        <Fragment key={group.key}>
                          <tr
                            className={`border-t border-stone-200 ${
                              group.isPrefermentGroup
                                ? "bg-sky-50/75"
                                : "bg-stone-100/85"
                            }`}
                          >
                            <td colSpan={tableColSpan} className="px-4 py-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-zinc-800 uppercase">
                                    {group.isPrefermentGroup ? (
                                      <FlaskConical className="h-3.5 w-3.5 text-sky-700" />
                                    ) : (
                                      <Layers className="h-3.5 w-3.5 text-amber-700" />
                                    )}
                                    {group.name ?? "Sem grupo"}
                                  </span>
                                  {group.isPrefermentGroup && (
                                    <span className="rounded-full border border-sky-200 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-900">
                                      Pré-fermento
                                      {group.prefermentHydrationPct !== null && (
                                        <>
                                          {" "}
                                          · {formatPct(group.prefermentHydrationPct)}{" "}
                                          hidr.
                                        </>
                                      )}
                                      {group.prefermentPffPct !== null && (
                                        <> · {formatPct(group.prefermentPffPct)} PFF</>
                                      )}
                                    </span>
                                  )}
                                </div>
                                <span className="font-mono text-[11px] text-zinc-500">
                                  {group.ingredients.length}{" "}
                                  {group.ingredients.length === 1
                                    ? "item"
                                    : "itens"}
                                </span>
                              </div>
                            </td>
                          </tr>
                          {group.ingredients.map((ing, idx) => (
                            <tr
                              key={ing.id ?? `${group.key}-${ing.name}-${idx}`}
                              className={
                                ing.isPreferment
                                  ? "bg-sky-50/35"
                                  : ing.isBaseFlour &&
                                      percentageBaseMode !== "total_weight"
                                    ? "bg-amber-50/35"
                                    : "hover:bg-stone-50/60"
                              }
                            >
                              <td className="px-4 py-3">
                                {renderIngredientBadges(ing)}
                                {renderIngredientPriceMeta(ing)}
                              </td>
                              <td className="px-3 py-3 text-right font-mono tabular-nums">
                                <span
                                  className={`text-base font-semibold ${
                                    isScaled ? "text-amber-900" : "text-zinc-900"
                                  }`}
                                >
                                  {formatW(ing.scaledWeightGrams)}
                                </span>
                                {isScaled && (
                                  <div className="text-[11px] text-zinc-400">
                                    orig: {formatW(ing.weightGrams)}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-3 text-right font-mono text-xs font-medium text-zinc-600 tabular-nums">
                                {formatPct(ing.bakersPct)}
                              </td>
                              {showDualMassColumn && (
                                <td className="px-3 py-3 text-right font-mono text-xs text-zinc-500 tabular-nums">
                                  {formatPct(ing.massPct)}
                                </td>
                              )}
                              {hasVisiblePricing && (
                                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                                  {ing.scaledCost !== null ? (
                                    <>
                                      <span
                                        className={`font-semibold ${
                                          isScaled
                                            ? "text-amber-900"
                                            : "text-zinc-800"
                                        }`}
                                      >
                                        {formatCurrency(ing.scaledCost, currency)}
                                      </span>
                                      {isScaled && (
                                        <div className="text-[11px] text-zinc-400">
                                          orig:{" "}
                                          {formatCurrency(ing.cost, currency)}
                                        </div>
                                      )}
                                    </>
                                  ) : (
                                    <span className="text-zinc-300">—</span>
                                  )}
                                </td>
                              )}
                            </tr>
                          ))}
                          <tr className="bg-stone-50/75 text-xs">
                            <td className="px-4 py-2 font-semibold text-zinc-600">
                              Subtotal · {group.name ?? "Sem grupo"}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              <span
                                className={`font-semibold ${
                                  isScaled ? "text-amber-900" : "text-zinc-800"
                                }`}
                              >
                                {formatGrams(group.scaledSubtotalWeightGrams)}
                              </span>
                              {isScaled && (
                                <div className="text-[10px] text-zinc-400">
                                  orig: {formatGrams(group.subtotalWeightGrams)}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold text-zinc-600 tabular-nums">
                              {formatPct(group.subtotalBakersPct)}
                            </td>
                            {showDualMassColumn && (
                              <td className="px-3 py-2 text-right font-mono text-zinc-500 tabular-nums">
                                {formatPct(group.subtotalMassPct)}
                              </td>
                            )}
                            {hasVisiblePricing && (
                              <td className="px-4 py-2 text-right font-mono tabular-nums">
                                {group.scaledSubtotalCost !== null ? (
                                  <>
                                    <span
                                      className={`font-semibold ${
                                        isScaled
                                          ? "text-amber-900"
                                          : "text-zinc-800"
                                      }`}
                                    >
                                      {formatCurrency(
                                        group.scaledSubtotalCost,
                                        currency
                                      )}
                                    </span>
                                    {isScaled && (
                                      <div className="text-[10px] text-zinc-400">
                                        orig:{" "}
                                        {formatCurrency(
                                          group.subtotalCost,
                                          currency
                                        )}
                                      </div>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-zinc-300">—</span>
                                )}
                              </td>
                            )}
                          </tr>
                        </Fragment>
                      ))
                    : scaledSummary.ingredients.map((ing, idx) => (
                        <tr
                          key={ing.id ?? `${ing.name}-${idx}`}
                          className={
                            ing.isPreferment
                              ? "bg-sky-50/35"
                              : ing.isBaseFlour &&
                                  percentageBaseMode !== "total_weight"
                                ? "bg-amber-50/35"
                                : "hover:bg-stone-50/60"
                          }
                        >
                          <td className="px-4 py-3">
                            {renderIngredientBadges(ing)}
                            {renderIngredientPriceMeta(ing)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            <span
                              className={`text-base font-semibold ${
                                isScaled ? "text-amber-900" : "text-zinc-900"
                              }`}
                            >
                              {formatW(ing.scaledWeightGrams)}
                            </span>
                            {isScaled && (
                              <div className="text-[11px] text-zinc-400">
                                orig: {formatW(ing.weightGrams)}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-xs font-medium text-zinc-600 tabular-nums">
                            {formatPct(ing.bakersPct)}
                          </td>
                          {showDualMassColumn && (
                            <td className="px-3 py-3 text-right font-mono text-xs text-zinc-500 tabular-nums">
                              {formatPct(ing.massPct)}
                            </td>
                          )}
                          {hasVisiblePricing && (
                            <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                              {ing.scaledCost !== null ? (
                                <>
                                  <span
                                    className={`font-semibold ${
                                      isScaled
                                        ? "text-amber-900"
                                        : "text-zinc-800"
                                    }`}
                                  >
                                    {formatCurrency(ing.scaledCost, currency)}
                                  </span>
                                  {isScaled && (
                                    <div className="text-[11px] text-zinc-400">
                                      orig: {formatCurrency(ing.cost, currency)}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <span className="text-zinc-300">—</span>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                </tbody>
                <tfoot className="border-t border-stone-200 bg-stone-50/90 text-xs">
                  {percentageBaseMode !== "total_weight" && (
                    <tr>
                      <td className="px-4 py-2.5 font-medium text-zinc-600">
                        {footerBaseLabel}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-zinc-800 tabular-nums">
                        {formatW(scaledSummary.scaledBaseWeightGrams)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-amber-800 tabular-nums">
                        {scaledSummary.hasValidBase ? formatPct(100) : "—"}
                      </td>
                      {showDualMassColumn && (
                        <td className="px-3 py-2.5 text-right font-mono text-zinc-500 tabular-nums">
                          {scaledSummary.totalWeightGrams > 0 &&
                          scaledSummary.baseWeightGrams > 0
                            ? formatPct(
                                (scaledSummary.baseWeightGrams /
                                  scaledSummary.totalWeightGrams) *
                                  100
                              )
                            : "—"}
                        </td>
                      )}
                      {hasVisiblePricing && <td className="px-4 py-2.5" />}
                    </tr>
                  )}
                  <tr className="border-t border-stone-200/80">
                    <td className="px-4 py-3 font-semibold text-zinc-900">
                      Peso Total da Massa
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-base font-bold text-zinc-900 tabular-nums">
                      {formatGrams(scaledSummary.scaledTotalWeightGrams)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-zinc-500 tabular-nums">
                      {scaledSummary.hasValidBase &&
                      scaledSummary.baseWeightGrams > 0
                        ? formatPct(
                            (scaledSummary.totalWeightGrams /
                              scaledSummary.baseWeightGrams) *
                              100
                          )
                        : "—"}
                    </td>
                    {showDualMassColumn && (
                      <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-zinc-700 tabular-nums">
                        {scaledSummary.totalWeightGrams > 0 ? formatPct(100) : "—"}
                      </td>
                    )}
                    {hasVisiblePricing && (
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <div
                          className={`text-sm font-bold ${
                            isScaled ? "text-amber-900" : "text-zinc-900"
                          }`}
                        >
                          {formatCurrency(scaledSummary.scaledTotalCost, currency)}
                        </div>
                        {costPerUnit !== null && (
                          <div className="text-[11px] font-normal text-zinc-500">
                            {formatCurrency(costPerUnit, currency)}/un
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </section>

        {/* Method & Fermentation Notes Card */}
        <section className="lg:col-span-7">
          <div className="h-full rounded-xl border border-stone-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-stone-200 bg-stone-50/80 px-5 py-3">
              <h2 className="text-sm font-semibold text-zinc-900">
                Modo de Preparo &amp; Notas de Fermentação
              </h2>
              <span className="text-xs font-medium text-zinc-500">Passo a passo</span>
            </div>
            <div className="p-5 sm:p-6">
              <MarkdownPreview content={version.instructions} />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
