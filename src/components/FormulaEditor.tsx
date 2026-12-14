"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Eye,
  GitCommitHorizontal,
  Globe,
  Lock,
  PenLine,
  Plus,
  RotateCcw,
  Save,
  Scale,
  Trash2,
  Wheat,
} from "lucide-react";
import { RECIPE_CATEGORIES } from "@/lib/constants";
import {
  computeFormulaSummary,
  formatGrams,
  formatPct,
  scaleFactorFromTargetWeight,
} from "@/lib/formula";
import { commitNewVersionAction, createRecipeAction } from "@/app/actions";
import { MarkdownPreview } from "@/components/MarkdownPreview";

interface EditorIngredientRow {
  localId: string;
  name: string;
  weightGrams: string;
  isBaseFlour: boolean;
}

interface FormulaEditorProps {
  mode: "create" | "edit";
  recipeId?: string;
  currentVersionNumber?: number;
  initialTitle?: string;
  initialCategory?: string;
  initialIsPublic?: boolean;
  initialInstructions?: string;
  initialIngredients?: Array<{
    name: string;
    weightGrams: number;
    isBaseFlour: boolean;
  }>;
  forkedFromVersion?: number | null;
}

function makeRow(
  name = "",
  weightGrams = "",
  isBaseFlour = false
): EditorIngredientRow {
  return {
    localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    weightGrams,
    isBaseFlour,
  };
}

const DEFAULT_CREATE_ROWS: EditorIngredientRow[] = [
  makeRow("Farinha de Trigo", "500", true),
  makeRow("Água", "350", false),
  makeRow("Sal", "10", false),
];

const DEFAULT_MARKDOWN_TEMPLATE = `### Mistura & Fermentação
- Temperatura desejada da massa: **25°C**
- Tempo de fermentação: ...

### Cocção
- Forno pré-aquecido a **240°C**`;

export function FormulaEditor({
  mode,
  recipeId,
  currentVersionNumber = 0,
  initialTitle = "",
  initialCategory = RECIPE_CATEGORIES[0],
  initialIsPublic = false,
  initialInstructions = DEFAULT_MARKDOWN_TEMPLATE,
  initialIngredients,
  forkedFromVersion = null,
}: FormulaEditorProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const isPresetCategory = RECIPE_CATEGORIES.includes(initialCategory as never);
  const [title, setTitle] = useState(initialTitle);
  const [categorySelect, setCategorySelect] = useState(
    isPresetCategory ? initialCategory : "__custom__"
  );
  const [customCategory, setCustomCategory] = useState(
    isPresetCategory ? "" : initialCategory
  );

  const [commitMessage, setCommitMessage] = useState(
    mode === "create"
      ? "Versão inicial da fórmula"
      : forkedFromVersion
        ? `Nova versão baseada em v${forkedFromVersion}`
        : ""
  );

  const [isPublic, setIsPublic] = useState<boolean>(initialIsPublic);
  const [confirmMakePublic, setConfirmMakePublic] = useState(false);

  const [instructions, setInstructions] = useState(initialInstructions);
  const [markdownTab, setMarkdownTab] = useState<"write" | "preview">("write");

  const [rows, setRows] = useState<EditorIngredientRow[]>(() =>
    initialIngredients && initialIngredients.length > 0
      ? initialIngredients.map((ing) =>
          makeRow(ing.name, String(ing.weightGrams), ing.isBaseFlour)
        )
      : DEFAULT_CREATE_ROWS
  );

  // Non-destructive bench scaling preview
  const [previewScaleFactor, setPreviewScaleFactor] = useState<number>(1);
  const [previewTargetWeight, setPreviewTargetWeight] = useState<string>("");

  const [error, setError] = useState<string | null>(null);

  const parsedIngredients = useMemo(
    () =>
      rows.map((row, index) => ({
        id: row.localId,
        name: row.name,
        weightGrams: parseFloat(row.weightGrams.replace(",", ".")) || 0,
        isBaseFlour: row.isBaseFlour,
        sortOrder: index,
      })),
    [rows]
  );

  const baseSummary = useMemo(
    () => computeFormulaSummary(parsedIngredients, 1),
    [parsedIngredients]
  );

  const scaledSummary = useMemo(
    () => computeFormulaSummary(parsedIngredients, previewScaleFactor),
    [parsedIngredients, previewScaleFactor]
  );

  const isPreviewScaled = Math.abs(previewScaleFactor - 1) > 0.001;

  const updateRow = (
    localId: string,
    patch: Partial<Omit<EditorIngredientRow, "localId">>
  ) => {
    setRows((prev) =>
      prev.map((row) => (row.localId === localId ? { ...row, ...patch } : row))
    );
  };

  const addRow = () => {
    setRows((prev) => [...prev, makeRow("", "", false)]);
  };

  const removeRow = (localId: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.localId !== localId) : prev));
  };

  const moveRow = (index: number, direction: -1 | 1) => {
    setRows((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleMultiplierChange = (val: number) => {
    if (!Number.isFinite(val) || val <= 0) return;
    setPreviewScaleFactor(val);
    setPreviewTargetWeight("");
  };

  const handleTargetWeightChange = (raw: string) => {
    setPreviewTargetWeight(raw);
    const parsed = parseFloat(raw.replace(",", "."));
    if (
      Number.isFinite(parsed) &&
      parsed > 0 &&
      baseSummary.totalWeightGrams > 0
    ) {
      setPreviewScaleFactor(
        scaleFactorFromTargetWeight(baseSummary.totalWeightGrams, parsed)
      );
    } else if (raw.trim() === "") {
      setPreviewScaleFactor(1);
    }
  };

  const resetPreviewScale = () => {
    setPreviewScaleFactor(1);
    setPreviewTargetWeight("");
  };

  const resolvedCategory =
    categorySelect === "__custom__" ? customCategory.trim() : categorySelect;

  const needsPublishConfirmation =
    isPublic && (mode === "create" || !initialIsPublic);

  const submitFormula = () => {
    setError(null);

    const payload = {
      title,
      category: resolvedCategory,
      commitMessage,
      instructions,
      isPublic,
      ingredients: parsedIngredients.map(({ name, weightGrams, isBaseFlour }) => ({
        name,
        weightGrams,
        isBaseFlour,
      })),
    };

    startTransition(async () => {
      const result =
        mode === "create"
          ? await createRecipeAction(payload)
          : await commitNewVersionAction(recipeId!, payload);

      if (!result.ok || !result.data) {
        setError(result.error ?? "Erro ao salvar fórmula.");
        return;
      }

      router.push(`/recipes/${result.data.recipeId}`);
      router.refresh();
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (needsPublishConfirmation && !confirmMakePublic) {
      setConfirmMakePublic(true);
      return;
    }

    submitFormula();
  };

  const nextVersionNumber = mode === "create" ? 1 : currentVersionNumber + 1;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Header Card */}
      <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={mode === "edit" && recipeId ? `/recipes/${recipeId}` : "/"}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {mode === "edit" ? "Voltar para a receita" : "Voltar para Receitas"}
          </Link>

          <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 font-mono text-xs font-semibold text-amber-900">
            <GitCommitHorizontal className="h-3.5 w-3.5 text-amber-700" />
            {mode === "create"
              ? "Nova ficha: v1"
              : `Nova revisão: v${nextVersionNumber}`}
          </span>
        </div>

        <h1 className="mt-3 text-2xl font-bold tracking-tight text-zinc-900">
          {mode === "create"
            ? "Nova Fórmula de Bancada"
            : `Editar Fórmula — Revisão v${nextVersionNumber}`}
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          {mode === "create"
            ? "Defina a farinha base (100%) e os pesos em gramas para calcular automaticamente todas as porcentagens."
            : "Cada salvamento registra uma nova revisão da receita, preservando todas as versões anteriores no caderno."}
        </p>

        {/* Metadata Inputs */}
        <div className="mt-5 grid gap-4 sm:grid-cols-12">
          <div className="sm:col-span-7">
            <label className="block text-xs font-semibold text-zinc-700">
              Título da Receita *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Pão Campagne 75% Hidratação"
              className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="sm:col-span-5">
            <label className="block text-xs font-semibold text-zinc-700">
              Categoria *
            </label>
            <select
              value={categorySelect}
              onChange={(e) => setCategorySelect(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-2 text-sm text-zinc-900 focus:border-amber-600 focus:bg-white focus:outline-none"
            >
              {RECIPE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
              <option value="__custom__">+ Outra categoria...</option>
            </select>
            {categorySelect === "__custom__" && (
              <input
                type="text"
                required
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Digite o nome da categoria"
                className="mt-2 w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-amber-600 focus:outline-none"
              />
            )}
          </div>

          <div className="sm:col-span-12">
            <label className="block text-xs font-semibold text-zinc-700">
              Nota da Revisão (O que mudou nesta receita?) *
            </label>
            <input
              type="text"
              required
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              placeholder={
                mode === "create"
                  ? "Ex: Fórmula base inicial"
                  : "Ex: Aumentei a água para 78% e reduzi o fermento em 20%"
              }
              className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-2 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none sm:text-sm"
            />
          </div>

          {/* Visibility Selector */}
          <div className="sm:col-span-12">
            <fieldset className="space-y-2">
              <legend className="block text-xs font-semibold text-zinc-700">
                Visibilidade da Fórmula
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                    !isPublic
                      ? "border-zinc-900 bg-stone-50 ring-1 ring-zinc-900/10"
                      : "border-stone-200 bg-white hover:border-stone-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="recipe-visibility"
                    value="private"
                    checked={!isPublic}
                    onChange={() => {
                      setIsPublic(false);
                      setConfirmMakePublic(false);
                    }}
                    className="mt-0.5 text-zinc-900 focus:ring-zinc-900"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5 text-zinc-700" />
                      <span className="text-sm font-semibold text-zinc-900">
                        Privada
                      </span>
                      {mode === "create" && (
                        <span className="rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-600">
                          Padrão
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                      Visível apenas para você no seu caderno. Não aparece em
                      Explorar, buscas, página inicial nem no seu perfil
                      público.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                    isPublic
                      ? "border-emerald-600 bg-emerald-50/40 ring-1 ring-emerald-600/15"
                      : "border-stone-200 bg-white hover:border-stone-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="recipe-visibility"
                    value="public"
                    checked={isPublic}
                    onChange={() => {
                      setIsPublic(true);
                      setConfirmMakePublic(false);
                    }}
                    className="mt-0.5 text-emerald-700 focus:ring-emerald-600"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Globe className="h-3.5 w-3.5 text-emerald-700" />
                      <span className="text-sm font-semibold text-zinc-900">
                        Pública
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                      Qualquer visitante ou usuário pode visualizar ingredientes,
                      preparo e revisões em Explorar, buscas, página inicial e
                      no seu perfil público.
                    </p>
                  </div>
                </label>
              </div>
            </fieldset>
          </div>
        </div>
      </div>

      {/* Dynamic Ingredients Table + Live Baker's Percentage & Scaler */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-stone-200 bg-stone-50/80 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <Wheat className="h-4 w-4 text-amber-700" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">
                Ingredientes &amp; Porcentagem do Padeiro
              </h2>
              <p className="text-xs text-zinc-500">
                Marque os itens que compõem a{" "}
                <strong className="text-zinc-700">Farinha Base (100%)</strong>.
                As porcentagens são atualizadas em tempo real.
              </p>
            </div>
          </div>

          {/* Non-destructive Scaler */}
          <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-stone-200 bg-white px-3 py-2">
            <Scale className="h-4 w-4 text-amber-700" />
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
                    handleMultiplierChange(val);
                  }
                }}
                className="w-16 rounded border border-stone-200 px-2 py-1 font-mono text-xs font-semibold text-zinc-900 tabular-nums focus:border-amber-600 focus:outline-none"
              />
            </label>
            <span className="text-stone-300">|</span>
            <label className="flex items-center gap-1.5 text-xs text-zinc-600">
              <span>Peso Total Desejado (g):</span>
              <input
                type="number"
                step="10"
                min="1"
                placeholder={String(Math.round(baseSummary.totalWeightGrams))}
                value={previewTargetWeight}
                onChange={(e) => handleTargetWeightChange(e.target.value)}
                className="w-24 rounded border border-stone-200 px-2 py-1 font-mono text-xs font-semibold text-zinc-900 tabular-nums placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
              />
            </label>
            {isPreviewScaled && (
              <button
                type="button"
                onClick={resetPreviewScale}
                className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
              >
                <RotateCcw className="h-3 w-3" />
                1x
              </button>
            )}
          </div>
        </div>

        {isPreviewScaled && (
          <div className="border-b border-amber-200 bg-amber-50/75 px-5 py-2 text-xs text-amber-900">
            Visualizando escala proporcional temporária de{" "}
            <strong className="font-mono">{previewScaleFactor.toFixed(2)}x</strong>{" "}
            ({formatGrams(scaledSummary.scaledTotalWeightGrams)}).{" "}
            <strong>Os pesos salvos da versão não serão alterados.</strong>
          </div>
        )}

        {!baseSummary.hasBaseFlour && (
          <div className="border-b border-rose-200 bg-rose-50/80 px-5 py-2.5 text-xs font-medium text-rose-800">
            Marque pelo menos um ingrediente com peso &gt; 0 g como{" "}
            <strong>Farinha Base (100%)</strong> para calcular a Porcentagem do Padeiro.
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50/50 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
                <th className="w-16 px-3 py-2.5 text-center">Ordem</th>
                <th className="min-w-[210px] px-3 py-2.5">Ingrediente</th>
                <th className="w-36 px-3 py-2.5 text-right">Peso Salvo (g)</th>
                {isPreviewScaled && (
                  <th className="w-36 px-3 py-2.5 text-right text-amber-800">
                    Na Escala ({previewScaleFactor.toFixed(2)}x)
                  </th>
                )}
                <th className="w-36 px-3 py-2.5 text-center">
                  Farinha Base (100%)
                </th>
                <th className="w-28 px-3 py-2.5 text-right">% Padeiro</th>
                <th className="w-14 px-3 py-2.5 text-center">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {rows.map((row, index) => {
                const computed = scaledSummary.ingredients[index];
                return (
                  <tr
                    key={row.localId}
                    className={row.isBaseFlour ? "bg-amber-50/30" : "bg-white"}
                  >
                    <td className="px-3 py-2 text-center">
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveRow(index, -1)}
                          disabled={index === 0}
                          title="Mover para cima"
                          className="rounded p-1 text-zinc-400 hover:bg-stone-100 hover:text-zinc-700 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveRow(index, 1)}
                          disabled={index === rows.length - 1}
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
                        value={row.name}
                        onChange={(e) =>
                          updateRow(row.localId, { name: e.target.value })
                        }
                        placeholder="Ex: Farinha T65, Água, Levain..."
                        className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
                      />
                    </td>

                    <td className="px-3 py-2">
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={row.weightGrams}
                          onChange={(e) =>
                            updateRow(row.localId, {
                              weightGrams: e.target.value,
                            })
                          }
                          placeholder="0"
                          className="w-full rounded-lg border border-stone-200 bg-white py-1.5 pr-7 pl-2.5 text-right font-mono text-sm font-medium text-zinc-900 tabular-nums focus:border-amber-600 focus:outline-none"
                        />
                        <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 font-mono text-xs text-zinc-400">
                          g
                        </span>
                      </div>
                    </td>

                    {isPreviewScaled && (
                      <td className="px-3 py-2 text-right font-mono text-sm font-semibold text-amber-900 tabular-nums">
                        {formatGrams(computed?.scaledWeightGrams ?? 0)}
                      </td>
                    )}

                    <td className="px-3 py-2 text-center">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-stone-50">
                        <input
                          type="checkbox"
                          checked={row.isBaseFlour}
                          onChange={(e) =>
                            updateRow(row.localId, {
                              isBaseFlour: e.target.checked,
                            })
                          }
                          className="rounded border-stone-300 text-amber-700 focus:ring-amber-600"
                        />
                        <span className="font-mono text-[11px]">
                          {row.isBaseFlour ? "100% Base" : "Base"}
                        </span>
                      </label>
                    </td>

                    <td className="px-3 py-2 text-right font-mono text-sm font-semibold text-zinc-800 tabular-nums">
                      {formatPct(computed?.bakersPct ?? null)}
                    </td>

                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeRow(row.localId)}
                        disabled={rows.length <= 1}
                        title="Remover ingrediente"
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t border-stone-200 bg-stone-50/90 text-xs">
              <tr>
                <td colSpan={2} className="px-4 py-3">
                  <button
                    type="button"
                    onClick={addRow}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 shadow-sm hover:bg-stone-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar ingrediente
                  </button>
                </td>
                <td className="px-3 py-3 text-right font-mono font-bold text-zinc-900 tabular-nums">
                  <div>Total: {formatGrams(baseSummary.totalWeightGrams)}</div>
                  <div className="text-[11px] font-normal text-zinc-500">
                    Farinha Base: {formatGrams(baseSummary.totalBaseFlourGrams)}
                  </div>
                </td>
                {isPreviewScaled && (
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
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Markdown Instructions Editor */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-5 py-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">
              Modo de Preparo &amp; Notas de Fermentação
            </h2>
            <p className="text-xs text-zinc-500">
              Use títulos (#), listas numeradas ou **negrito** para destacar temperaturas, tempos e dobras.
            </p>
          </div>

          <div className="flex items-center rounded-lg border border-stone-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setMarkdownTab("write")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium ${
                markdownTab === "write"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:bg-stone-100"
              }`}
            >
              <PenLine className="h-3.5 w-3.5" />
              Escrever
            </button>
            <button
              type="button"
              onClick={() => setMarkdownTab("preview")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium ${
                markdownTab === "preview"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:bg-stone-100"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Pré-visualizar
            </button>
          </div>
        </div>

        <div className="p-5">
          {markdownTab === "write" ? (
            <textarea
              rows={10}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Descreva autólise, temperatura da água, séries de dobras, fermentação fria e cocção..."
              className="w-full rounded-lg border border-stone-200 bg-stone-50/40 p-3.5 font-mono text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
            />
          ) : (
            <div className="min-h-[240px] rounded-lg border border-stone-200 bg-stone-50/30 p-4">
              <MarkdownPreview content={instructions} />
            </div>
          )}
        </div>
      </section>

      {/* Error & Submit Bar */}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      {confirmMakePublic && needsPublishConfirmation && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-4 text-sm text-amber-950">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Globe className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-semibold">
                  Confirmar publicação pública desta fórmula?
                </p>
                <p className="mt-0.5 text-xs text-amber-900/90">
                  Ao salvar como <strong>Pública</strong>, esta receita ficará
                  visível para qualquer pessoa em Explorar, buscas, página
                  inicial e no seu perfil público.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  setIsPublic(false);
                  setConfirmMakePublic(false);
                }}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-50"
              >
                Manter privada
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={submitFormula}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
              >
                <Globe className="h-3.5 w-3.5" />
                {isPending ? "Publicando..." : "Confirmar e tornar pública"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          href={mode === "edit" && recipeId ? `/recipes/${recipeId}` : "/"}
          className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50"
        >
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {isPending
            ? "Salvando revisão..."
            : mode === "create"
              ? "Criar Fórmula (v1)"
              : `Salvar Nova Versão (v${nextVersionNumber})`}
        </button>
      </div>
    </form>
  );
}
