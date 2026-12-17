"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowLeftRight,
  Eye,
  GitCommitHorizontal,
  GitCompare,
  Pencil,
} from "lucide-react";
import {
  DEFAULT_CURRENCY,
  getIngredientTypeLabel,
  PERCENTAGE_BASE_MODES,
  type CurrencyCode,
} from "@/lib/constants";
import {
  computeCostPerUnit,
  computeFormulaSummary,
  formatCurrency,
  formatCurrencyDelta,
  formatDelta,
  formatGrams,
  formatPct,
  formatYieldSummary,
  formatYieldUnits,
} from "@/lib/formula";
import { diffVersions, type VersionSnapshot } from "@/lib/diff";

interface VersionHistoryDiffProps {
  recipeId: string;
  versions: VersionSnapshot[];
  activeViewVersionNumber: number;
  currency?: CurrencyCode;
  showCosts?: boolean;
  isOwner?: boolean;
  onSelectVersionToView: (versionNumber: number) => void;
}

function formatDatePt(iso: Date | string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

const DIFF_MARKDOWN_COMPONENTS: Components = {
  h1: ({ children }) => (
    <div className="text-sm font-bold text-zinc-950">{children}</div>
  ),
  h2: ({ children }) => (
    <div className="text-sm font-semibold text-zinc-950">{children}</div>
  ),
  h3: ({ children }) => (
    <div className="text-[13px] font-semibold text-zinc-900">{children}</div>
  ),
  h4: ({ children }) => (
    <div className="text-xs font-semibold text-zinc-900">{children}</div>
  ),
  p: ({ children }) => <p className="m-0 leading-relaxed">{children}</p>,
  ul: ({ children }) => (
    <ul className="m-0 list-disc pl-4 leading-relaxed">{children}</ul>
  ),
  ol: ({ children, start }) => (
    <ol start={start} className="m-0 list-decimal pl-5 leading-relaxed">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="m-0">{children}</li>,
  strong: ({ children }) => (
    <strong className="font-semibold text-zinc-950">{children}</strong>
  ),
  em: ({ children }) => <em className="italic">{children}</em>,
  code: ({ children }) => (
    <code className="rounded border border-stone-200 bg-stone-100/80 px-1 py-0.5 font-mono text-[11px]">
      {children}
    </code>
  ),
  blockquote: ({ children }) => (
    <blockquote className="m-0 border-l-2 border-amber-500 pl-2.5 italic">
      {children}
    </blockquote>
  ),
};

function DiffMarkdownLine({ text }: { text: string }) {
  if (!text || text.trim().length === 0) {
    return <span>&nbsp;</span>;
  }

  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={DIFF_MARKDOWN_COMPONENTS}
    >
      {text}
    </ReactMarkdown>
  );
}

export function VersionHistoryDiff({
  recipeId,
  versions,
  activeViewVersionNumber,
  currency = DEFAULT_CURRENCY,
  showCosts = false,
  isOwner = false,
  onSelectVersionToView,
}: VersionHistoryDiffProps) {
  // versions arrives sorted desc (vLatest first)
  const latestVersion = versions[0];
  const previousVersion = versions[1] ?? versions[0];

  const [leftVersionNum, setLeftVersionNum] = useState<number>(
    previousVersion?.versionNumber ?? 1
  );
  const [rightVersionNum, setRightVersionNum] = useState<number>(
    latestVersion?.versionNumber ?? 1
  );
  const [hideUnchanged, setHideUnchanged] = useState<boolean>(false);
  const [instructionViewMode, setInstructionViewMode] = useState<
    "formatted" | "raw"
  >("formatted");

  const leftVersion = useMemo(
    () =>
      versions.find((v) => v.versionNumber === leftVersionNum) ?? versions[0],
    [versions, leftVersionNum]
  );

  const rightVersion = useMemo(
    () =>
      versions.find((v) => v.versionNumber === rightVersionNum) ?? versions[0],
    [versions, rightVersionNum]
  );

  const diff = useMemo(() => {
    if (!leftVersion || !rightVersion) return null;
    return diffVersions(leftVersion, rightVersion);
  }, [leftVersion, rightVersion]);

  const handleComparePair = (baseNum: number, compareNum: number) => {
    setLeftVersionNum(baseNum);
    setRightVersionNum(compareNum);
  };

  const handleSwap = () => {
    setLeftVersionNum(rightVersionNum);
    setRightVersionNum(leftVersionNum);
  };

  const visibleIngredientRows = useMemo(() => {
    if (!diff) return [];
    if (!hideUnchanged) return diff.ingredientRows;
    return diff.ingredientRows.filter((row) => row.status !== "unchanged");
  }, [diff, hideUnchanged]);

  return (
    <div className="space-y-6">
      {/* Commit History List */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-stone-200 bg-stone-50/80 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <GitCommitHorizontal className="h-4 w-4 text-amber-700" />
            <h2 className="text-sm font-semibold text-zinc-900">
              Histórico de Revisões da Fórmula
            </h2>
          </div>
          <span className="font-mono text-xs text-zinc-500">
            {versions.length} {versions.length === 1 ? "versão" : "versões"}
          </span>
        </div>

        <div className="divide-y divide-stone-100">
          {versions.map((ver, index) => {
            const summary = computeFormulaSummary(ver.ingredients, 1, {
              percentageBaseMode: ver.percentageBaseMode,
              showHydration: ver.showHydration,
              prefermentGroups: ver.prefermentGroups,
            });
            const yieldSummary = formatYieldSummary(ver);
            const costPerUnit = computeCostPerUnit(
              summary.totalCost,
              ver.yieldUnits
            );
            const prevVer = versions[index + 1];
            const isViewing = ver.versionNumber === activeViewVersionNumber;

            return (
              <div
                key={ver.id}
                className="flex flex-col justify-between gap-3 px-5 py-4 transition-colors hover:bg-stone-50/60 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-xs font-semibold text-amber-900">
                      v{ver.versionNumber}
                    </span>
                    {index === 0 && (
                      <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-white uppercase">
                        Atual
                      </span>
                    )}
                    <span className="text-sm font-semibold text-zinc-900">
                      {ver.commitMessage}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 tabular-nums">
                    <span>{formatDatePt(ver.createdAt)}</span>
                    <span>•</span>
                    <span>Total: {formatGrams(summary.totalWeightGrams)}</span>
                    <span>•</span>
                    <span>{ver.ingredients.length} ingredientes</span>
                    {summary.shouldShowHydration &&
                      summary.totalHydrationPct !== null && (
                        <>
                          <span>•</span>
                          <span className="font-mono text-sky-800">
                            Hidratação: {formatPct(summary.totalHydrationPct)}
                          </span>
                        </>
                      )}
                    {summary.hasGroups && (
                      <>
                        <span>•</span>
                        <span className="text-zinc-600">
                          {summary.groups.filter((g) => g.name !== null).length}{" "}
                          {summary.groups.filter((g) => g.name !== null).length === 1
                            ? "seção"
                            : "seções"}
                          :{" "}
                          {summary.groups
                            .map((g) => g.name)
                            .filter((n): n is string => n !== null)
                            .join(", ")}
                        </span>
                      </>
                    )}
                    {yieldSummary && (
                      <>
                        <span>•</span>
                        <span className="text-zinc-600">
                          Rendimento: {yieldSummary}
                        </span>
                      </>
                    )}
                    {showCosts && summary.hasPricing && (
                      <>
                        <span>•</span>
                        <span className="font-mono text-zinc-700">
                          Custo: {formatCurrency(summary.totalCost, currency)}
                          {costPerUnit !== null && (
                            <> ({formatCurrency(costPerUnit, currency)}/un)</>
                          )}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/recipes/${recipeId}?v=${ver.versionNumber}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onSelectVersionToView(ver.versionNumber);
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      isViewing
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-stone-200 bg-white text-zinc-700 hover:bg-stone-100"
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {isViewing ? "Em exibição" : "Abrir fórmula"}
                  </Link>

                  {prevVer && (
                    <button
                      type="button"
                      onClick={() =>
                        handleComparePair(prevVer.versionNumber, ver.versionNumber)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100"
                    >
                      <GitCompare className="h-3.5 w-3.5 text-amber-700" />
                      Comparar v{prevVer.versionNumber} → v{ver.versionNumber}
                    </button>
                  )}

                  {isOwner && (
                    <Link
                      href={`/recipes/${recipeId}/edit?fromVersion=${ver.versionNumber}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar a partir desta
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Side-by-Side Diff Comparator */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-stone-200 bg-stone-50/90 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <GitCompare className="h-4 w-4 text-amber-700" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">
                Comparação Lado a Lado de Fórmulas
              </h2>
              <p className="text-xs text-zinc-500">
                Selecione duas versões para comparar ingredientes (g e %) e modo de preparo
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-600">
              <span>Base:</span>
              <select
                value={leftVersionNum}
                onChange={(e) => setLeftVersionNum(Number(e.target.value))}
                className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-zinc-900 focus:border-amber-600 focus:outline-none"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.versionNumber}>
                    v{v.versionNumber} — {v.commitMessage.slice(0, 32)}
                    {v.commitMessage.length > 32 ? "…" : ""}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={handleSwap}
              title="Inverter versões"
              className="rounded-lg border border-stone-200 bg-white p-1.5 text-zinc-600 hover:bg-stone-100"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>

            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-600">
              <span>Comparada:</span>
              <select
                value={rightVersionNum}
                onChange={(e) => setRightVersionNum(Number(e.target.value))}
                className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-zinc-900 focus:border-amber-600 focus:outline-none"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.versionNumber}>
                    v{v.versionNumber} — {v.commitMessage.slice(0, 32)}
                    {v.commitMessage.length > 32 ? "…" : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {versions.length < 2 && (
          <div className="border-b border-amber-200 bg-amber-50/70 px-5 py-3 text-xs text-amber-900">
            Esta receita possui apenas a versão inicial <strong className="font-mono">v1</strong>.
            Ao editar a fórmula e salvar uma nova revisão (<strong className="font-mono">v2</strong>), você poderá comparar todas as alterações aqui.
          </div>
        )}

        {diff && (
          <div className="space-y-6 p-5">
            {/* Diff Summary Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 bg-stone-50/70 px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-2.5 font-mono">
                {diff.ingredientStats.added > 0 && (
                  <span className="rounded bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                    +{diff.ingredientStats.added}{" "}
                    {diff.ingredientStats.added === 1
                      ? "adicionado"
                      : "adicionados"}
                  </span>
                )}
                {diff.ingredientStats.removed > 0 && (
                  <span className="rounded bg-rose-100 px-2 py-0.5 font-semibold text-rose-800">
                    -{diff.ingredientStats.removed}{" "}
                    {diff.ingredientStats.removed === 1
                      ? "removido"
                      : "removidos"}
                  </span>
                )}
                {diff.ingredientStats.modified > 0 && (
                  <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                    ~{diff.ingredientStats.modified}{" "}
                    {diff.ingredientStats.modified === 1
                      ? "alterado"
                      : "alterados"}
                  </span>
                )}
                {diff.ingredientStats.added === 0 &&
                  diff.ingredientStats.removed === 0 &&
                  diff.ingredientStats.modified === 0 && (
                    <span className="rounded bg-stone-200/80 px-2 py-0.5 font-sans font-medium text-zinc-700">
                      Sem alterações nos ingredientes
                    </span>
                  )}
                {diff.yieldDiff.changed && (
                  <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                    ~ rendimento alterado
                  </span>
                )}
                {showCosts && diff.costChanged && (
                  <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                    ~ custo alterado
                  </span>
                )}
                {diff.groupsChanged && (
                  <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                    ~ grupos alterados
                  </span>
                )}
                {diff.prefermentChanged && (
                  <span className="rounded bg-sky-100 px-2 py-0.5 font-semibold text-sky-900">
                    ~ pré-fermento alterado
                  </span>
                )}
                {diff.percentageBaseModeChanged && (
                  <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                    ~ base:{" "}
                    {PERCENTAGE_BASE_MODES.find(
                      (m) => m.value === diff.percentageBaseModeLeft
                    )?.shortLabel ?? diff.percentageBaseModeLeft}{" "}
                    →{" "}
                    {PERCENTAGE_BASE_MODES.find(
                      (m) => m.value === diff.percentageBaseModeRight
                    )?.shortLabel ?? diff.percentageBaseModeRight}
                  </span>
                )}
                <span className="text-zinc-500 tabular-nums">
                  Peso total: {formatGrams(diff.totalWeightLeft)} →{" "}
                  {formatGrams(diff.totalWeightRight)} (
                  {formatDelta(diff.totalWeightDelta, "g")})
                </span>
                {(diff.totalHydrationLeft !== null ||
                  diff.totalHydrationRight !== null) && (
                  <span className="text-sky-800 tabular-nums">
                    Hidratação total: {formatPct(diff.totalHydrationLeft)} →{" "}
                    {formatPct(diff.totalHydrationRight)}
                    {diff.totalHydrationDelta !== null && (
                      <> ({formatDelta(diff.totalHydrationDelta, "%")})</>
                    )}
                  </span>
                )}
                {showCosts && diff.hasAnyCost && (
                  <span className="text-zinc-600 tabular-nums">
                    Custo total: {formatCurrency(diff.totalCostLeft, currency)} →{" "}
                    {formatCurrency(diff.totalCostRight, currency)} (
                    {formatCurrencyDelta(diff.totalCostDelta, currency)})
                  </span>
                )}
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-600">
                <input
                  type="checkbox"
                  checked={hideUnchanged}
                  onChange={(e) => setHideUnchanged(e.target.checked)}
                  className="rounded border-stone-300 text-zinc-900"
                />
                Ocultar itens sem alteração
              </label>
            </div>

            {/* Metadata changes if any */}
            {(diff.titleChanged || diff.categoryChanged) && (
              <div className="grid gap-3 rounded-lg border border-stone-200 bg-stone-50/50 p-3 text-xs sm:grid-cols-2">
                <div>
                  <div className="font-mono font-semibold text-zinc-500">
                    v{diff.leftVersion.versionNumber} (Base)
                  </div>
                  <div className="mt-1 text-zinc-800">
                    <strong>{diff.leftVersion.title}</strong> •{" "}
                    {diff.leftVersion.category}
                  </div>
                </div>
                <div>
                  <div className="font-mono font-semibold text-zinc-500">
                    v{diff.rightVersion.versionNumber} (Comparada)
                  </div>
                  <div className="mt-1 text-zinc-800">
                    <strong>{diff.rightVersion.title}</strong> •{" "}
                    {diff.rightVersion.category}
                  </div>
                </div>
              </div>
            )}

            {/* Yield changes if any */}
            {diff.yieldDiff.changed && (
              <div className="overflow-hidden rounded-lg border border-stone-200">
                <div className="border-b border-stone-200 bg-stone-50 px-4 py-2.5 text-xs font-semibold text-zinc-700">
                  Alterações de Rendimento
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 bg-stone-50/50 text-[11px] font-semibold text-zinc-500 uppercase">
                        <th className="px-4 py-2">Campo</th>
                        <th className="border-l border-stone-200 px-3 py-2">
                          v{diff.leftVersion.versionNumber} (Base)
                        </th>
                        <th className="border-l border-stone-200 px-3 py-2">
                          v{diff.rightVersion.versionNumber} (Comparada)
                        </th>
                        <th className="border-l border-stone-200 px-4 py-2 text-right">
                          Diferença
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {diff.yieldDiff.unitsChanged && (
                        <tr className="bg-amber-50/45">
                          <td className="px-4 py-2.5 font-medium text-zinc-900">
                            Unidades / Porções
                          </td>
                          <td className="border-l border-stone-200/80 px-3 py-2.5 font-mono text-zinc-700 tabular-nums">
                            {diff.yieldDiff.left.yieldUnits !== null
                              ? formatYieldUnits(diff.yieldDiff.left.yieldUnits)
                              : "—"}
                          </td>
                          <td className="border-l border-stone-200/80 px-3 py-2.5 font-mono font-medium text-zinc-900 tabular-nums">
                            {diff.yieldDiff.right.yieldUnits !== null
                              ? formatYieldUnits(diff.yieldDiff.right.yieldUnits)
                              : "—"}
                          </td>
                          <td className="border-l border-stone-200/80 px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                            {diff.yieldDiff.deltaUnits !== null ? (
                              <span
                                className={
                                  diff.yieldDiff.deltaUnits > 0
                                    ? "text-emerald-700"
                                    : "text-rose-700"
                                }
                              >
                                {diff.yieldDiff.deltaUnits > 0 ? "+" : ""}
                                {diff.yieldDiff.deltaUnits}
                              </span>
                            ) : diff.yieldDiff.right.yieldUnits !== null ? (
                              <span className="text-emerald-700">definido</span>
                            ) : (
                              <span className="text-rose-700">removido</span>
                            )}
                          </td>
                        </tr>
                      )}

                      {diff.yieldDiff.unitWeightChanged && (
                        <tr className="bg-amber-50/45">
                          <td className="px-4 py-2.5 font-medium text-zinc-900">
                            Peso por unidade
                          </td>
                          <td className="border-l border-stone-200/80 px-3 py-2.5 font-mono text-zinc-700 tabular-nums">
                            {diff.yieldDiff.left.yieldUnitWeightGrams !== null
                              ? formatGrams(
                                  diff.yieldDiff.left.yieldUnitWeightGrams
                                )
                              : "—"}
                          </td>
                          <td className="border-l border-stone-200/80 px-3 py-2.5 font-mono font-medium text-zinc-900 tabular-nums">
                            {diff.yieldDiff.right.yieldUnitWeightGrams !== null
                              ? formatGrams(
                                  diff.yieldDiff.right.yieldUnitWeightGrams
                                )
                              : "—"}
                          </td>
                          <td className="border-l border-stone-200/80 px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                            {diff.yieldDiff.deltaUnitWeightGrams !== null ? (
                              <span
                                className={
                                  diff.yieldDiff.deltaUnitWeightGrams > 0
                                    ? "text-emerald-700"
                                    : "text-rose-700"
                                }
                              >
                                {formatDelta(
                                  diff.yieldDiff.deltaUnitWeightGrams,
                                  "g"
                                )}
                              </span>
                            ) : diff.yieldDiff.right.yieldUnitWeightGrams !==
                              null ? (
                              <span className="text-emerald-700">definido</span>
                            ) : (
                              <span className="text-rose-700">removido</span>
                            )}
                          </td>
                        </tr>
                      )}

                      {diff.yieldDiff.panSizeChanged && (
                        <tr className="bg-amber-50/45">
                          <td className="px-4 py-2.5 font-medium text-zinc-900">
                            Tamanho de forma
                          </td>
                          <td className="border-l border-stone-200/80 px-3 py-2.5 text-zinc-700">
                            {diff.yieldDiff.left.yieldPanSize ?? "—"}
                          </td>
                          <td className="border-l border-stone-200/80 px-3 py-2.5 font-medium text-zinc-900">
                            {diff.yieldDiff.right.yieldPanSize ?? "—"}
                          </td>
                          <td className="border-l border-stone-200/80 px-4 py-2.5 text-right font-mono text-xs font-semibold">
                            {diff.yieldDiff.left.yieldPanSize === null ? (
                              <span className="text-emerald-700">definido</span>
                            ) : diff.yieldDiff.right.yieldPanSize === null ? (
                              <span className="text-rose-700">removido</span>
                            ) : (
                              <span className="text-amber-800">alterado</span>
                            )}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Cost changes summary if any */}
            {showCosts && diff.costChanged && (
              <div className="overflow-hidden rounded-lg border border-stone-200">
                <div className="border-b border-stone-200 bg-stone-50 px-4 py-2.5 text-xs font-semibold text-zinc-700">
                  Alterações de Custo
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 bg-stone-50/50 text-[11px] font-semibold text-zinc-500 uppercase">
                        <th className="px-4 py-2">Métrica</th>
                        <th className="border-l border-stone-200 px-3 py-2 text-right">
                          v{diff.leftVersion.versionNumber} (Base)
                        </th>
                        <th className="border-l border-stone-200 px-3 py-2 text-right">
                          v{diff.rightVersion.versionNumber} (Comparada)
                        </th>
                        <th className="border-l border-stone-200 px-4 py-2 text-right">
                          Diferença
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      <tr className="bg-amber-50/45">
                        <td className="px-4 py-2.5 font-medium text-zinc-900">
                          Custo total da fórmula
                        </td>
                        <td className="border-l border-stone-200/80 px-3 py-2.5 text-right font-mono text-zinc-700 tabular-nums">
                          {formatCurrency(diff.totalCostLeft, currency)}
                        </td>
                        <td className="border-l border-stone-200/80 px-3 py-2.5 text-right font-mono font-medium text-zinc-900 tabular-nums">
                          {formatCurrency(diff.totalCostRight, currency)}
                        </td>
                        <td className="border-l border-stone-200/80 px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                          <span
                            className={
                              (diff.totalCostDelta ?? 0) > 0.005
                                ? "text-rose-700"
                                : (diff.totalCostDelta ?? 0) < -0.005
                                  ? "text-emerald-700"
                                  : "text-zinc-500"
                            }
                          >
                            {formatCurrencyDelta(diff.totalCostDelta, currency)}
                          </span>
                        </td>
                      </tr>

                      {(diff.costPerUnitLeft !== null ||
                        diff.costPerUnitRight !== null) && (
                        <tr className="bg-amber-50/45">
                          <td className="px-4 py-2.5 font-medium text-zinc-900">
                            Custo por unidade
                          </td>
                          <td className="border-l border-stone-200/80 px-3 py-2.5 text-right font-mono text-zinc-700 tabular-nums">
                            {formatCurrency(diff.costPerUnitLeft, currency)}
                          </td>
                          <td className="border-l border-stone-200/80 px-3 py-2.5 text-right font-mono font-medium text-zinc-900 tabular-nums">
                            {formatCurrency(diff.costPerUnitRight, currency)}
                          </td>
                          <td className="border-l border-stone-200/80 px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                            {diff.costPerUnitDelta !== null ? (
                              <span
                                className={
                                  diff.costPerUnitDelta > 0.005
                                    ? "text-rose-700"
                                    : diff.costPerUnitDelta < -0.005
                                      ? "text-emerald-700"
                                      : "text-zinc-500"
                                }
                              >
                                {formatCurrencyDelta(
                                  diff.costPerUnitDelta,
                                  currency
                                )}
                              </span>
                            ) : diff.costPerUnitRight !== null ? (
                              <span className="text-emerald-700">definido</span>
                            ) : (
                              <span className="text-rose-700">removido</span>
                            )}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Group structure changes if any */}
            {diff.groupsChanged && (
              <div className="overflow-hidden rounded-lg border border-stone-200">
                <div className="border-b border-stone-200 bg-stone-50 px-4 py-2.5 text-xs font-semibold text-zinc-700">
                  Alterações de Seções / Grupos
                </div>
                <div className="grid gap-3 bg-amber-50/30 p-3.5 text-xs sm:grid-cols-2">
                  <div>
                    <div className="font-mono font-semibold text-zinc-500">
                      v{diff.leftVersion.versionNumber} (Base)
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {diff.leftGroups.length > 0 ? (
                        diff.leftGroups.map((g) => (
                          <span
                            key={`left-group-${g}`}
                            className="rounded-md border border-stone-200 bg-white px-2 py-0.5 font-medium text-zinc-700"
                          >
                            {g}
                          </span>
                        ))
                      ) : (
                        <span className="text-zinc-400">
                          Sem seções (lista plana)
                        </span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono font-semibold text-zinc-500">
                      v{diff.rightVersion.versionNumber} (Comparada)
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {diff.rightGroups.length > 0 ? (
                        diff.rightGroups.map((g) => (
                          <span
                            key={`right-group-${g}`}
                            className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-amber-950"
                          >
                            {g}
                          </span>
                        ))
                      ) : (
                        <span className="text-zinc-400">
                          Sem seções (lista plana)
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Side-by-Side Ingredients Diff Table */}
            <div className="overflow-hidden rounded-lg border border-stone-200">
              <div className="border-b border-stone-200 bg-stone-50 px-4 py-2.5 text-xs font-semibold text-zinc-700">
                Ingredientes (Gramas e Porcentagem do Padeiro)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50/50 text-[11px] font-semibold text-zinc-500 uppercase">
                      <th className="px-4 py-2">Ingrediente</th>
                      <th className="border-l border-stone-200 px-3 py-2 text-right">
                        v{diff.leftVersion.versionNumber} (Peso / %)
                      </th>
                      <th className="border-l border-stone-200 px-3 py-2 text-right">
                        v{diff.rightVersion.versionNumber} (Peso / %)
                      </th>
                      <th className="border-l border-stone-200 px-4 py-2 text-right">
                        Diferença (Δ)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {visibleIngredientRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-4 py-6 text-center text-xs text-zinc-500"
                        >
                          Nenhuma alteração nos ingredientes entre v
                          {diff.leftVersion.versionNumber} e v
                          {diff.rightVersion.versionNumber}.
                        </td>
                      </tr>
                    ) : (
                      visibleIngredientRows.map((row) => {
                        const rowBg =
                          row.status === "added"
                            ? "bg-emerald-50/60"
                            : row.status === "removed"
                              ? "bg-rose-50/60"
                              : row.status === "modified"
                                ? "bg-amber-50/45"
                                : "bg-white";

                        const statusBadge =
                          row.status === "added"
                            ? { text: "+", cls: "bg-emerald-600 text-white" }
                            : row.status === "removed"
                              ? { text: "-", cls: "bg-rose-600 text-white" }
                              : row.status === "modified"
                                ? { text: "~", cls: "bg-amber-600 text-white" }
                                : null;

                        return (
                          <tr key={row.key} className={rowBg}>
                            <td className="px-4 py-2.5">
                              <div className="flex flex-wrap items-center gap-2">
                                {statusBadge && (
                                  <span
                                    className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded font-mono text-[10px] font-bold ${statusBadge.cls}`}
                                  >
                                    {statusBadge.text}
                                  </span>
                                )}
                                <span
                                  className={`font-medium ${
                                    row.status === "removed"
                                      ? "text-rose-900 line-through"
                                      : "text-zinc-900"
                                  }`}
                                >
                                  {row.name}
                                </span>
                                {row.baseFlourChanged && (
                                  <span className="rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] text-amber-900">
                                    Base alterada
                                  </span>
                                )}
                                {showCosts && row.priceChanged && row.status === "modified" && (
                                  <span className="rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] text-amber-900">
                                    Preço alterado
                                  </span>
                                )}
                                {row.groupChanged && row.status === "modified" && (
                                  <span className="rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] text-amber-900">
                                    Grupo alterado
                                  </span>
                                )}
                                {row.typeChanged && row.status === "modified" && row.left && row.right && (
                                  <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] text-sky-900">
                                    tipo: {getIngredientTypeLabel(row.left.ingredientType)} →{" "}
                                    {getIngredientTypeLabel(row.right.ingredientType)}
                                  </span>
                                )}
                                {row.hydrationChanged && row.status === "modified" && row.left && row.right && (
                                  <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] text-sky-900">
                                    água: {formatPct(row.left.effectiveHydrationContributionPct)} →{" "}
                                    {formatPct(row.right.effectiveHydrationContributionPct)}
                                  </span>
                                )}
                                {row.prefermentCostModeChanged && row.status === "modified" && (
                                  <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] text-sky-900">
                                    custo: calculado pela composição
                                  </span>
                                )}
                              </div>
                              {diff.hasAnyGroup && (
                                <div className="mt-1 text-[11px] text-zinc-500">
                                  {row.status === "modified" && row.groupChanged ? (
                                    <span>
                                      Seção:{" "}
                                      <span className="font-medium text-zinc-600">
                                        {row.left?.groupName ?? "Sem grupo"}
                                      </span>{" "}
                                      →{" "}
                                      <span className="font-semibold text-amber-900">
                                        {row.right?.groupName ?? "Sem grupo"}
                                      </span>
                                    </span>
                                  ) : (
                                    <span>
                                      Seção:{" "}
                                      <span className="font-medium text-zinc-600">
                                        {(row.right ?? row.left)?.groupName ??
                                          "Sem grupo"}
                                      </span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>

                            {/* Left version */}
                            <td className="border-l border-stone-200/80 px-3 py-2.5 text-right font-mono tabular-nums">
                              {row.left ? (
                                <div>
                                  <div>
                                    <span
                                      className={
                                        row.status === "removed"
                                          ? "font-semibold text-rose-800"
                                          : "text-zinc-800"
                                      }
                                    >
                                      {formatGrams(row.left.weightGrams)}
                                    </span>
                                    <span className="ml-2 text-xs text-zinc-500">
                                      {formatPct(row.left.bakersPct)}
                                    </span>
                                  </div>
                                  {showCosts &&
                                    diff.hasAnyCost &&
                                    row.left.cost !== null && (
                                      <div className="mt-0.5 text-[11px] text-zinc-500">
                                        {formatCurrency(row.left.cost, currency)}
                                        {row.left.pricePerKg !== null && (
                                          <span className="text-zinc-400">
                                            {" "}
                                            (
                                            {formatCurrency(
                                              row.left.pricePerKg,
                                              currency
                                            )}
                                            /kg)
                                          </span>
                                        )}
                                      </div>
                                    )}
                                </div>
                              ) : (
                                <span className="text-zinc-300">—</span>
                              )}
                            </td>

                            {/* Right version */}
                            <td className="border-l border-stone-200/80 px-3 py-2.5 text-right font-mono tabular-nums">
                              {row.right ? (
                                <div>
                                  <div>
                                    <span
                                      className={
                                        row.status === "added"
                                          ? "font-semibold text-emerald-800"
                                          : "font-medium text-zinc-900"
                                      }
                                    >
                                      {formatGrams(row.right.weightGrams)}
                                    </span>
                                    <span className="ml-2 text-xs text-zinc-500">
                                      {formatPct(row.right.bakersPct)}
                                    </span>
                                  </div>
                                  {showCosts &&
                                    diff.hasAnyCost &&
                                    row.right.cost !== null && (
                                      <div className="mt-0.5 text-[11px] text-zinc-500">
                                        {formatCurrency(
                                          row.right.cost,
                                          currency
                                        )}
                                        {row.right.pricePerKg !== null && (
                                          <span className="text-zinc-400">
                                            {" "}
                                            (
                                            {formatCurrency(
                                              row.right.pricePerKg,
                                              currency
                                            )}
                                            /kg)
                                          </span>
                                        )}
                                      </div>
                                    )}
                                </div>
                              ) : (
                                <span className="text-zinc-300">—</span>
                              )}
                            </td>

                            {/* Delta */}
                            <td className="border-l border-stone-200/80 px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                              {row.status === "unchanged" ? (
                                <span className="font-normal text-zinc-400">
                                  sem alteração
                                </span>
                              ) : (
                                <div className="space-y-0.5">
                                  <div
                                    className={
                                      (row.deltaGrams ?? 0) > 0
                                        ? "text-emerald-700"
                                        : (row.deltaGrams ?? 0) < 0
                                          ? "text-rose-700"
                                          : "text-zinc-500"
                                    }
                                  >
                                    {formatDelta(row.deltaGrams, "g")}
                                  </div>
                                  {row.deltaPct !== null && (
                                    <div className="text-[11px] font-normal text-zinc-500">
                                      {formatDelta(row.deltaPct, "%")}
                                    </div>
                                  )}
                                  {showCosts &&
                                    diff.hasAnyCost &&
                                    row.deltaCost !== null && (
                                      <div
                                        className={`text-[11px] font-medium ${
                                          row.deltaCost > 0.005
                                            ? "text-rose-700"
                                            : row.deltaCost < -0.005
                                              ? "text-emerald-700"
                                              : "text-zinc-400"
                                        }`}
                                      >
                                        {formatCurrencyDelta(
                                          row.deltaCost,
                                          currency
                                        )}
                                      </div>
                                    )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Side-by-Side Instructions Diff */}
            <div className="overflow-hidden rounded-lg border border-stone-200">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50 px-4 py-2.5 text-xs">
                <span className="font-semibold text-zinc-700">
                  Modo de Preparo &amp; Notas de Fermentação (Lado a Lado)
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2 font-mono">
                    {diff.instructionStats.removedLines === 0 &&
                    diff.instructionStats.addedLines === 0 ? (
                      <span className="font-sans text-zinc-500">
                        Sem alterações no preparo
                      </span>
                    ) : (
                      <>
                        {diff.instructionStats.removedLines > 0 && (
                          <span className="text-rose-700">
                            -{diff.instructionStats.removedLines}{" "}
                            {diff.instructionStats.removedLines === 1
                              ? "linha removida"
                              : "linhas removidas"}
                          </span>
                        )}
                        {diff.instructionStats.addedLines > 0 && (
                          <span className="text-emerald-700">
                            +{diff.instructionStats.addedLines}{" "}
                            {diff.instructionStats.addedLines === 1
                              ? "linha adicionada"
                              : "linhas adicionadas"}
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  <div
                    role="group"
                    aria-label="Modo de visualização do preparo"
                    className="inline-flex rounded-md border border-stone-200 bg-white p-0.5 text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() => setInstructionViewMode("formatted")}
                      className={`rounded px-2 py-0.5 font-medium transition-colors ${
                        instructionViewMode === "formatted"
                          ? "bg-zinc-900 text-white"
                          : "text-zinc-600 hover:text-zinc-900"
                      }`}
                    >
                      Formatado
                    </button>
                    <button
                      type="button"
                      onClick={() => setInstructionViewMode("raw")}
                      className={`rounded px-2 py-0.5 font-medium transition-colors ${
                        instructionViewMode === "raw"
                          ? "bg-zinc-900 text-white"
                          : "text-zinc-600 hover:text-zinc-900"
                      }`}
                    >
                      Markdown
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-stone-200 border-b border-stone-200 bg-stone-50/40 font-mono text-[11px] font-semibold text-zinc-500 md:grid-cols-2 md:divide-x md:divide-y-0">
                <div className="px-3 py-1.5">
                  v{diff.leftVersion.versionNumber} —{" "}
                  {diff.leftVersion.commitMessage}
                </div>
                <div className="px-3 py-1.5">
                  v{diff.rightVersion.versionNumber} —{" "}
                  {diff.rightVersion.commitMessage}
                </div>
              </div>

              <div
                className={`divide-y divide-stone-100 ${
                  instructionViewMode === "raw"
                    ? "font-mono text-xs"
                    : "text-xs sm:text-[13px]"
                }`}
              >
                {diff.instructionRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 md:grid-cols-2 md:divide-x md:divide-stone-200"
                  >
                    {/* Left Side */}
                    <div
                      className={`flex min-h-[1.75rem] items-start ${
                        row.leftType === "removed"
                          ? "bg-rose-50 text-rose-950"
                          : row.leftType === "empty"
                            ? "bg-stone-50/70 text-zinc-300"
                            : "bg-white text-zinc-700"
                      }`}
                    >
                      <span className="w-9 shrink-0 select-none border-r border-stone-200/70 px-2 py-1 text-right font-mono text-[11px] text-zinc-400">
                        {row.leftLineNumber ?? ""}
                      </span>
                      <span className="w-5 shrink-0 select-none py-1 text-center font-mono font-bold">
                        {row.leftType === "removed" ? "-" : ""}
                      </span>
                      <div className="min-w-0 flex-1 break-words py-1 pr-3">
                        {row.leftType === "empty" ? (
                          <span>&nbsp;</span>
                        ) : instructionViewMode === "formatted" ? (
                          <DiffMarkdownLine text={row.leftText} />
                        ) : (
                          <span className="whitespace-pre-wrap">
                            {row.leftText ||
                              (row.leftType === "unchanged" ? " " : "")}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right Side */}
                    <div
                      className={`flex min-h-[1.75rem] items-start ${
                        row.rightType === "added"
                          ? "bg-emerald-50 text-emerald-950"
                          : row.rightType === "empty"
                            ? "bg-stone-50/70 text-zinc-300"
                            : "bg-white text-zinc-700"
                      }`}
                    >
                      <span className="w-9 shrink-0 select-none border-r border-stone-200/70 px-2 py-1 text-right font-mono text-[11px] text-zinc-400">
                        {row.rightLineNumber ?? ""}
                      </span>
                      <span className="w-5 shrink-0 select-none py-1 text-center font-mono font-bold">
                        {row.rightType === "added" ? "+" : ""}
                      </span>
                      <div className="min-w-0 flex-1 break-words py-1 pr-3">
                        {row.rightType === "empty" ? (
                          <span>&nbsp;</span>
                        ) : instructionViewMode === "formatted" ? (
                          <DiffMarkdownLine text={row.rightText} />
                        ) : (
                          <span className="whitespace-pre-wrap">
                            {row.rightText ||
                              (row.rightType === "unchanged" ? " " : "")}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
