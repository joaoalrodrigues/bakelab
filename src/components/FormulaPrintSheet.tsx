"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { DEFAULT_CURRENCY, type CurrencyCode } from "@/lib/constants";
import type { VersionSnapshot } from "@/lib/diff";
import {
  computeCostPerUnit,
  computeFormulaSummary,
  formatCurrency,
  formatGrams,
  formatPct,
  formatYieldUnits,
  type ComputedIngredient,
} from "@/lib/formula";
import type { RecipeDetailData } from "@/lib/recipes-data";
import { MarkdownPreview } from "@/components/MarkdownPreview";

interface FormulaPrintSheetProps {
  recipe: Pick<
    RecipeDetailData,
    "id" | "title" | "category" | "authorName" | "authorUsername" | "bakeLogs"
  >;
  version: VersionSnapshot;
  scaleFactor: number;
  currency?: CurrencyCode;
  showCosts?: boolean;
}

const OUTCOME_LABELS: Record<string, string> = {
  excelente: "Excelente",
  sucesso: "Bom resultado",
  ajuste: "Precisa ajuste",
  falha: "Não deu certo",
};

function formatDatePt(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatAuthorLabel(
  authorName: string | null,
  authorUsername: string | null
): string {
  if (authorName && authorUsername) {
    return `${authorName} (@${authorUsername})`;
  }
  if (authorUsername) return `@${authorUsername}`;
  if (authorName) return authorName;
  return "@comunidade";
}

function formatScaleLabel(scaleFactor: number): string {
  if (!Number.isFinite(scaleFactor) || scaleFactor <= 0) return "1x";
  const roundedInt = Math.round(scaleFactor);
  if (Math.abs(scaleFactor - roundedInt) < 0.005) {
    return `${roundedInt}x`;
  }
  return `${Number(scaleFactor.toFixed(2))}x`;
}

/**
 * Clean A4 print-only sheet for kitchen counter use.
 * Rendered hidden on screen (`hidden print:block`) and displayed cleanly in print/PDF.
 */
export function FormulaPrintSheet({
  recipe,
  version,
  scaleFactor,
  currency = DEFAULT_CURRENCY,
  showCosts = false,
}: FormulaPrintSheetProps) {
  const [origin, setOrigin] = useState<string>("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const safeScale =
    Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;
  const isScaled = Math.abs(safeScale - 1) > 0.001;

  const baseSummary = useMemo(
    () => computeFormulaSummary(version.ingredients, 1),
    [version.ingredients]
  );

  const scaledSummary = useMemo(
    () => computeFormulaSummary(version.ingredients, safeScale),
    [version.ingredients, safeScale]
  );

  const baseYieldUnits =
    typeof version.yieldUnits === "number" &&
    Number.isFinite(version.yieldUnits) &&
    version.yieldUnits > 0
      ? version.yieldUnits
      : null;

  const hasVisiblePricing = showCosts && scaledSummary.hasPricing;
  const costPerUnit = useMemo(
    () =>
      hasVisiblePricing
        ? computeCostPerUnit(baseSummary.totalCost, baseYieldUnits)
        : null,
    [baseSummary.totalCost, baseYieldUnits, hasVisiblePricing]
  );

  const latestBakeLog = useMemo(() => {
    if (!recipe.bakeLogs || recipe.bakeLogs.length === 0) return null;
    const forActiveVersion = recipe.bakeLogs.find(
      (log) => log.versionNumber === version.versionNumber
    );
    return forActiveVersion ?? recipe.bakeLogs[0] ?? null;
  }, [recipe.bakeLogs, version.versionNumber]);

  const relativeUrl = `/recipes/${recipe.id}?v=${version.versionNumber}`;
  const fullUrl = origin ? `${origin}${relativeUrl}` : relativeUrl;
  const colCount = hasVisiblePricing ? 5 : 4;

  const renderIngredientRow = (ing: ComputedIngredient, key: string) => (
    <tr
      key={key}
      className={`border-b border-stone-200 ${
        ing.isBaseFlour ? "bg-amber-50/40" : ""
      }`}
    >
      <td className="w-6 py-1.5 pl-2 pr-1 text-center align-middle">
        <span
          aria-hidden="true"
          className="inline-block h-3 w-3 rounded-[2px] border border-zinc-500"
        />
      </td>
      <td className="py-1.5 pr-3 align-middle">
        <span className="font-medium text-zinc-900">{ing.name}</span>
        {ing.isBaseFlour && (
          <span className="ml-1.5 rounded border border-amber-400 bg-amber-50 px-1 py-0 font-mono text-[8pt] font-semibold text-amber-900">
            BASE
          </span>
        )}
      </td>
      <td className="py-1.5 px-2 text-right font-mono font-semibold tabular-nums text-zinc-900 align-middle">
        <span>{formatGrams(ing.scaledWeightGrams)}</span>
        {isScaled && (
          <span className="ml-1.5 text-[8pt] font-normal text-zinc-500">
            (1x: {formatGrams(ing.weightGrams)})
          </span>
        )}
      </td>
      <td className="py-1.5 px-2 text-right font-mono tabular-nums text-zinc-700 align-middle">
        {formatPct(ing.bakersPct)}
      </td>
      {hasVisiblePricing && (
        <td className="py-1.5 pl-2 pr-2 text-right font-mono tabular-nums text-zinc-700 align-middle">
          {ing.scaledCost !== null
            ? formatCurrency(ing.scaledCost, currency)
            : "—"}
        </td>
      )}
    </tr>
  );

  return (
    <article className="print-sheet hidden print:block text-[10pt] leading-snug text-zinc-900">
      {/* Document Header */}
      <header className="border-b-2 border-zinc-900 pb-2.5">
        <div className="flex items-center justify-between gap-4 text-[8.5pt] font-semibold tracking-wider text-zinc-600 uppercase">
          <span>FornoLab · Ficha de Bancada</span>
          <span className="font-mono">
            v{version.versionNumber} · {formatDatePt(version.createdAt)}
          </span>
        </div>

        <div className="mt-1.5 flex items-baseline justify-between gap-4">
          <h1 className="text-[17pt] font-bold leading-tight tracking-tight text-zinc-950">
            {recipe.title}
          </h1>
          <span className="shrink-0 rounded border border-zinc-800 px-2 py-0.5 font-mono text-[9pt] font-bold text-zinc-950">
            Escala {formatScaleLabel(safeScale)}
          </span>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[9pt] text-zinc-700">
          <span>
            <strong>Categoria:</strong> {recipe.category}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong>Autor:</strong>{" "}
            {formatAuthorLabel(recipe.authorName, recipe.authorUsername)}
          </span>
        </div>

        {version.commitMessage && version.commitMessage.trim().length > 0 && (
          <p className="mt-0.5 text-[8.5pt] text-zinc-600">
            <strong className="text-zinc-700">
              Revisão v{version.versionNumber}:
            </strong>{" "}
            {version.commitMessage}
          </p>
        )}
      </header>

      {/* Yield & Batch Summary Strip */}
      <section className="print-avoid-break mt-3 rounded-md border border-stone-300 bg-stone-50 px-3 py-2">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[9pt]">
          <div>
            <span className="text-zinc-600">Peso total: </span>
            <strong className="font-mono text-zinc-950 tabular-nums">
              {formatGrams(scaledSummary.scaledTotalWeightGrams)}
            </strong>
            {isScaled && (
              <span className="ml-1 font-mono text-[8pt] text-zinc-500">
                (1x: {formatGrams(baseSummary.totalWeightGrams)})
              </span>
            )}
          </div>

          {baseYieldUnits !== null && (
            <div>
              <span className="text-zinc-600">Rendimento: </span>
              <strong className="font-mono text-zinc-950 tabular-nums">
                {formatYieldUnits(baseYieldUnits * safeScale)}
              </strong>
              {isScaled && (
                <span className="ml-1 font-mono text-[8pt] text-zinc-500">
                  (1x: {formatYieldUnits(baseYieldUnits)})
                </span>
              )}
            </div>
          )}

          {typeof version.yieldUnitWeightGrams === "number" &&
            version.yieldUnitWeightGrams > 0 && (
              <div>
                <span className="text-zinc-600">Peso/unidade: </span>
                <strong className="font-mono text-zinc-950 tabular-nums">
                  {formatGrams(version.yieldUnitWeightGrams)}
                </strong>
              </div>
            )}

          {version.yieldPanSize && version.yieldPanSize.trim().length > 0 && (
            <div>
              <span className="text-zinc-600">Forma: </span>
              <strong className="text-zinc-950">
                {version.yieldPanSize.trim()}
              </strong>
            </div>
          )}

          {hasVisiblePricing && (
            <div>
              <span className="text-zinc-600">
                {isScaled ? "Custo escalado: " : "Custo total: "}
              </span>
              <strong className="font-mono text-zinc-950 tabular-nums">
                {formatCurrency(scaledSummary.scaledTotalCost, currency)}
              </strong>
              {costPerUnit !== null && (
                <span className="ml-1 font-mono text-[8pt] text-zinc-600">
                  ({formatCurrency(costPerUnit, currency)}/un)
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Ingredients Table */}
      <section className="mt-3.5">
        <div className="mb-1 flex items-baseline justify-between">
          <h2 className="text-[10.5pt] font-bold tracking-wide text-zinc-950 uppercase">
            Ingredientes{" "}
            {isScaled ? `(Escala ${formatScaleLabel(safeScale)})` : ""}
          </h2>
          <span className="font-mono text-[8.5pt] text-zinc-600">
            {scaledSummary.hasGroups
              ? `${scaledSummary.groups.length} ${
                  scaledSummary.groups.length === 1 ? "seção" : "seções"
                } · `
              : ""}
            {scaledSummary.ingredients.length} itens
          </span>
        </div>

        <table className="w-full border border-stone-300 text-[9.5pt]">
          <thead>
            <tr className="border-b border-zinc-400 bg-stone-100 text-[8.5pt] font-bold tracking-wider text-zinc-700 uppercase">
              <th className="w-6 py-1.5 pl-2 pr-1 text-center">✓</th>
              <th className="py-1.5 pr-3 text-left">Ingrediente</th>
              <th className="py-1.5 px-2 text-right">Peso</th>
              <th className="py-1.5 px-2 text-right">% Padeiro</th>
              {hasVisiblePricing && (
                <th className="py-1.5 pl-2 pr-2 text-right">Custo</th>
              )}
            </tr>
          </thead>
          <tbody>
            {scaledSummary.hasGroups
              ? scaledSummary.groups.map((group) => (
                  <Fragment key={group.key}>
                    <tr className="border-y border-stone-300 bg-stone-100/90">
                      <td
                        colSpan={colCount}
                        className="px-2 py-1 text-[8.5pt] font-bold tracking-wide text-zinc-800 uppercase"
                      >
                        ▸ {group.name ?? "Sem grupo"} ({group.ingredients.length}{" "}
                        {group.ingredients.length === 1 ? "item" : "itens"})
                      </td>
                    </tr>
                    {group.ingredients.map((ing, idx) =>
                      renderIngredientRow(
                        ing,
                        ing.id ?? `${group.key}-${ing.name}-${idx}`
                      )
                    )}
                    <tr className="border-b border-stone-300 bg-stone-50 text-[8.5pt]">
                      <td className="py-1" />
                      <td className="py-1 pr-3 font-semibold text-zinc-700">
                        Subtotal · {group.name ?? "Sem grupo"}
                      </td>
                      <td className="py-1 px-2 text-right font-mono font-semibold tabular-nums text-zinc-900">
                        {formatGrams(group.scaledSubtotalWeightGrams)}
                      </td>
                      <td className="py-1 px-2 text-right font-mono font-semibold tabular-nums text-zinc-700">
                        {formatPct(group.subtotalBakersPct)}
                      </td>
                      {hasVisiblePricing && (
                        <td className="py-1 pl-2 pr-2 text-right font-mono font-semibold tabular-nums text-zinc-800">
                          {group.scaledSubtotalCost !== null
                            ? formatCurrency(group.scaledSubtotalCost, currency)
                            : "—"}
                        </td>
                      )}
                    </tr>
                  </Fragment>
                ))
              : scaledSummary.ingredients.map((ing, idx) =>
                  renderIngredientRow(ing, ing.id ?? `${ing.name}-${idx}`)
                )}
          </tbody>
          <tfoot className="border-t-2 border-zinc-400 bg-stone-50 text-[9pt]">
            <tr className="border-b border-stone-200">
              <td className="py-1.5" />
              <td className="py-1.5 pr-3 font-medium text-zinc-700">
                Farinha Base (100%)
              </td>
              <td className="py-1.5 px-2 text-right font-mono font-semibold tabular-nums text-zinc-900">
                {formatGrams(scaledSummary.scaledBaseFlourGrams)}
              </td>
              <td className="py-1.5 px-2 text-right font-mono font-semibold tabular-nums text-zinc-800">
                {scaledSummary.hasBaseFlour ? "100.0%" : "—"}
              </td>
              {hasVisiblePricing && <td className="py-1.5" />}
            </tr>
            <tr>
              <td className="py-1.5" />
              <td className="py-1.5 pr-3 font-bold text-zinc-950">
                Peso Total da Massa
              </td>
              <td className="py-1.5 px-2 text-right font-mono text-[10pt] font-bold tabular-nums text-zinc-950">
                {formatGrams(scaledSummary.scaledTotalWeightGrams)}
              </td>
              <td className="py-1.5 px-2 text-right font-mono font-semibold tabular-nums text-zinc-700">
                {scaledSummary.hasBaseFlour && scaledSummary.totalBaseFlourGrams > 0
                  ? formatPct(
                      (scaledSummary.totalWeightGrams /
                        scaledSummary.totalBaseFlourGrams) *
                        100
                    )
                  : "—"}
              </td>
              {hasVisiblePricing && (
                <td className="py-1.5 pl-2 pr-2 text-right font-mono font-bold tabular-nums text-zinc-950">
                  {formatCurrency(scaledSummary.scaledTotalCost, currency)}
                </td>
              )}
            </tr>
          </tfoot>
        </table>
      </section>

      {/* Method & Fermentation Notes */}
      <section className="mt-4">
        <h2 className="mb-1.5 border-b border-stone-300 pb-0.5 text-[10.5pt] font-bold tracking-wide text-zinc-950 uppercase">
          Modo de Preparo &amp; Notas de Fermentação
        </h2>
        <MarkdownPreview content={version.instructions} />
      </section>

      {/* Most Recent Bake Log Observation (if any) */}
      {latestBakeLog && (
        <section className="print-avoid-break mt-3.5 rounded-md border border-stone-300 bg-stone-50/70 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[8.5pt] font-bold tracking-wide text-zinc-700 uppercase">
            <span>
              Última Observação do Diário (v{latestBakeLog.versionNumber} ·{" "}
              {formatDatePt(latestBakeLog.bakedAt)})
            </span>
            <span className="rounded border border-stone-400 bg-white px-1.5 py-0 text-[8pt] text-zinc-800">
              {OUTCOME_LABELS[latestBakeLog.outcome] ?? latestBakeLog.outcome}
            </span>
          </div>
          <p className="mt-1 whitespace-pre-line text-[9pt] leading-snug text-zinc-800">
            {latestBakeLog.notes}
          </p>
        </section>
      )}

      {/* Bench Handwritten Notes Space */}
      <section className="print-avoid-break mt-3.5">
        <p className="text-[8.5pt] font-bold tracking-wide text-zinc-700 uppercase">
          Anotações de Bancada (Temp. massa · Horários · Forno)
        </p>
        <div className="mt-1 space-y-4 pt-2">
          <div className="border-b border-stone-400" />
          <div className="border-b border-stone-400" />
          <div className="border-b border-stone-400" />
        </div>
      </section>

      {/* Document Footer */}
      <footer className="mt-5 flex items-center justify-between gap-4 border-t border-stone-300 pt-2 text-[8pt] text-zinc-600">
        <span className="font-semibold text-zinc-800">
          FornoLab · Caderno de Fórmulas
        </span>
        <span className="truncate font-mono">{fullUrl}</span>
      </footer>
    </article>
  );
}
