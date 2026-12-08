"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { RECIPE_CATEGORIES } from "@/lib/constants";
import { updateRecipeMetadataAction } from "@/app/actions";

interface RecipeMetadataFormProps {
  recipeId: string;
  initialTitle: string;
  initialCategory: string;
  compact?: boolean;
  onClose: () => void;
}

export function RecipeMetadataForm({
  recipeId,
  initialTitle,
  initialCategory,
  compact = false,
  onClose,
}: RecipeMetadataFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const isPreset = RECIPE_CATEGORIES.includes(initialCategory as never);
  const [title, setTitle] = useState(initialTitle);
  const [categorySelect, setCategorySelect] = useState(
    isPreset ? initialCategory : "__custom__"
  );
  const [customCategory, setCustomCategory] = useState(
    isPreset ? "" : initialCategory
  );
  const [error, setError] = useState<string | null>(null);

  const resolvedCategory =
    categorySelect === "__custom__" ? customCategory.trim() : categorySelect;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await updateRecipeMetadataAction(recipeId, {
        title,
        category: resolvedCategory,
      });

      if (!res.ok) {
        setError(res.error ?? "Erro ao salvar alterações.");
        return;
      }

      router.refresh();
      onClose();
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-xl border border-amber-200 bg-amber-50/50 ${
        compact ? "p-3.5" : "p-4"
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label className="block text-[11px] font-semibold text-zinc-700">
            Nome da Receita
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Nome da receita"
            className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-amber-600 focus:outline-none"
          />
        </div>

        <div className={compact ? "sm:w-44" : "sm:w-56"}>
          <label className="block text-[11px] font-semibold text-zinc-700">
            Categoria
          </label>
          <select
            value={categorySelect}
            onChange={(e) => setCategorySelect(e.target.value)}
            className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm text-zinc-900 focus:border-amber-600 focus:outline-none"
          >
            {RECIPE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
            <option value="__custom__">+ Outra categoria...</option>
          </select>
        </div>
      </div>

      {categorySelect === "__custom__" && (
        <div className="mt-2.5">
          <input
            type="text"
            required
            value={customCategory}
            onChange={(e) => setCustomCategory(e.target.value)}
            placeholder="Digite o nome da categoria"
            className="w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-amber-600 focus:outline-none"
          />
        </div>
      )}

      {error && (
        <p className="mt-2 text-xs font-medium text-rose-700">{error}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-zinc-600">
          Altera apenas o nome e a categoria no caderno, sem gerar nova revisão.
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-stone-50"
          >
            <X className="h-3.5 w-3.5" />
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            {isPending ? "Salvando..." : "Salvar"}
          </button>
        </div>
      </div>
    </form>
  );
}
