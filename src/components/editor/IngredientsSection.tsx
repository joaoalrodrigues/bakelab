"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { LOCALE_META, type AppLocale } from "@/i18n/routing";
import { formatEditableNumber, parseLocaleNumber } from "@/lib/locale-format";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookmarkCheck,
  ChevronDown,
  ChevronUp,
  Coins,
  Droplets,
  FlaskConical,
  GripVertical,
  Layers,
  Plus,
  RotateCcw,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wheat,
  X,
} from "lucide-react";
import {
  INGREDIENT_TYPES,
  PERCENTAGE_BASE_MODES,
  PREFERMENT_TYPES,
  SUGGESTED_INGREDIENT_GROUP_KEYS,
  type CurrencyCode,
  type IngredientType,
  type PercentageBaseMode,
  type PrefermentType,
} from "@/lib/constants";
import {
  groupRowsBySectionMeta,
  type EditorSectionMeta,
} from "@/lib/editor-groups";
import {
  formatCurrency,
  formatGrams,
  formatMultiplier,
  formatPct,
  getIngredientGroupKey,
  normalizeIngredientName,
  type ComputedIngredient,
  type FormulaSummary,
} from "@/lib/formula";
import {
  isFlourLikeName,
  matchBasicConcept,
} from "@/lib/ingredient-defaults";
import type {
  DraftShowHydrationMode,
  RecipeDraftIngredient,
} from "@/lib/recipe-draft";

interface SectionNameComboboxProps {
  sectionId: string;
  value: string;
  options: string[];
  onChange: (nextValue: string) => void;
  onCommit: () => void;
}

function SectionNameCombobox({
  sectionId,
  value,
  options,
  ariaLabel,
  placeholder,
  openSuggestionsAria,
  onChange,
  onCommit,
}: SectionNameComboboxProps & {
  ariaLabel: string;
  placeholder: string;
  openSuggestionsAria: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filteredOptions = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return options;
    const matches = options.filter((opt) => opt.toLowerCase().includes(q));
    return matches.length > 0 ? matches : options;
  }, [options, value]);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setHighlightedIndex(-1);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [isOpen]);

  const selectOption = (opt: string) => {
    onChange(opt);
    setIsOpen(false);
    setHighlightedIndex(-1);
    inputRef.current?.focus();
  };

  return (
    <div ref={containerRef} className="relative min-w-[150px] max-w-[250px]">
      <div className="flex items-center rounded-md border border-stone-300/90 bg-white focus-within:border-amber-600">
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={`section-listbox-${sectionId}`}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          maxLength={60}
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            onChange(e.target.value);
            setHighlightedIndex(-1);
          }}
          onBlur={(e) => {
            const nextFocused = e.relatedTarget as Node | null;
            if (
              containerRef.current &&
              nextFocused &&
              containerRef.current.contains(nextFocused)
            ) {
              return;
            }
            setIsOpen(false);
            setHighlightedIndex(-1);
            onCommit();
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              if (!isOpen) {
                setIsOpen(true);
                setHighlightedIndex(0);
              } else {
                setHighlightedIndex((prev) =>
                  prev + 1 < filteredOptions.length ? prev + 1 : 0
                );
              }
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              if (!isOpen) {
                setIsOpen(true);
                setHighlightedIndex(Math.max(0, filteredOptions.length - 1));
              } else {
                setHighlightedIndex((prev) =>
                  prev - 1 >= 0 ? prev - 1 : filteredOptions.length - 1
                );
              }
            } else if (e.key === "Enter") {
              if (
                isOpen &&
                highlightedIndex >= 0 &&
                filteredOptions[highlightedIndex]
              ) {
                e.preventDefault();
                selectOption(filteredOptions[highlightedIndex]);
              } else {
                setIsOpen(false);
                onCommit();
              }
            } else if (e.key === "Escape") {
              if (isOpen) {
                e.preventDefault();
                setIsOpen(false);
                setHighlightedIndex(-1);
              }
            }
          }}
          className="min-w-0 flex-1 bg-transparent px-2 py-1 text-xs font-semibold text-zinc-900 placeholder:font-normal placeholder:text-zinc-400 focus:outline-none"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label={openSuggestionsAria}
          onMouseDown={(e) => {
            e.preventDefault();
          }}
          onClick={() => {
            setIsOpen((prev) => !prev);
            inputRef.current?.focus();
          }}
          className="flex h-6 w-6 shrink-0 items-center justify-center text-zinc-400 hover:text-zinc-700"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </div>

      {isOpen && filteredOptions.length > 0 && (
        <ul
          id={`section-listbox-${sectionId}`}
          role="listbox"
          className="absolute left-0 z-30 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-stone-200 bg-white py-1 shadow-lg"
        >
          {filteredOptions.map((opt, idx) => (
            <li
              key={opt}
              role="option"
              aria-selected={idx === highlightedIndex}
              onMouseDown={(e) => {
                e.preventDefault();
                selectOption(opt);
              }}
              onMouseEnter={() => setHighlightedIndex(idx)}
              className={`cursor-pointer px-2.5 py-1.5 text-xs ${
                idx === highlightedIndex
                  ? "bg-amber-50 font-semibold text-amber-950"
                  : "text-zinc-700 hover:bg-stone-50"
              }`}
            >
              {opt}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export type EditorToolPanel = "sections" | "scale" | "pricing" | null;
type AuditCardKey = "totalHydration" | "finalHydration" | "flour" | "salt";

interface IngredientsSectionProps {
  rows: RecipeDraftIngredient[];
  sections: EditorSectionMeta[];
  baseSummary: FormulaSummary;
  scaledSummary: FormulaSummary;
  baseCostPerUnit: number | null;
  percentageBaseMode: PercentageBaseMode;
  onChangePercentageBaseMode: (mode: PercentageBaseMode) => void;
  showHydrationMode: DraftShowHydrationMode;
  onChangeShowHydrationMode: (mode: DraftShowHydrationMode) => void;
  showMassPct: boolean;
  onToggleShowMassPct: () => void;
  preferKg: boolean;
  onTogglePreferKg: () => void;
  onTogglePrefermentSection: (sectionId: string) => void;
  currency: CurrencyCode;
  currencySymbol: string;
  currencyCode: string;
  isPro: boolean;
  catalogItems: Array<{
    name: string;
    pricePerKg: number | null;
    ingredientType?: string | null;
    hydrationContributionPct?: number | null;
  }>;
  catalogPriceMap: Map<string, number>;
  activeToolPanel: EditorToolPanel;
  onToggleToolPanel: (panel: Exclude<EditorToolPanel, null>) => void;
  previewScaleFactor: number;
  previewTargetWeight: string;
  isPreviewScaled: boolean;
  onMultiplierChange: (val: number) => void;
  onTargetWeightChange: (raw: string) => void;
  onResetPreviewScale: () => void;
  onUpdateRow: (
    localId: string,
    patch: Partial<Omit<RecipeDraftIngredient, "localId">>,
    options?: { markManual?: boolean }
  ) => void;
  onRestoreRowDefault: (localId: string) => void;
  onSaveRowToCatalog: (
    row: RecipeDraftIngredient
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateRowPrice: (
    row: RecipeDraftIngredient,
    catalogPrice: number | null,
    nextValue: string
  ) => void;
  onAddRow: (targetSectionId?: string | null) => void;
  onAddGroupRow: (groupLabel: string) => void;
  onRemoveRow: (localId: string) => void;
  onMoveRow: (index: number, direction: -1 | 1) => void;
  onMoveRowInGroup: (index: number, direction: -1 | 1) => void;
  onMoveRowToSection: (localId: string, targetSectionId: string | null) => void;
  onReorderRow: (
    draggedLocalId: string,
    targetLocalId: string | null,
    targetSectionId: string | null
  ) => void;
  onRenameSection: (sectionId: string, nextName: string) => void;
  onCommitSectionName: (sectionId: string) => void;
  onRemoveSection: (sectionId: string) => void;
  onMoveSection: (sectionId: string, direction: -1 | 1) => void;
}

export function IngredientsSection({
  rows,
  sections,
  baseSummary,
  scaledSummary,
  baseCostPerUnit,
  percentageBaseMode,
  onChangePercentageBaseMode,
  showHydrationMode,
  onChangeShowHydrationMode,
  showMassPct,
  onToggleShowMassPct,
  preferKg,
  onTogglePreferKg,
  onTogglePrefermentSection,
  currency,
  currencySymbol,
  currencyCode,
  isPro,
  catalogItems,
  catalogPriceMap,
  activeToolPanel,
  onToggleToolPanel,
  previewScaleFactor,
  previewTargetWeight,
  isPreviewScaled,
  onMultiplierChange,
  onTargetWeightChange,
  onResetPreviewScale,
  onUpdateRow,
  onRestoreRowDefault,
  onSaveRowToCatalog,
  onUpdateRowPrice,
  onAddRow,
  onAddGroupRow,
  onRemoveRow,
  onMoveRow,
  onMoveRowInGroup,
  onMoveRowToSection,
  onReorderRow,
  onRenameSection,
  onCommitSectionName,
  onRemoveSection,
  onMoveSection,
}: IngredientsSectionProps) {
  const locale = useLocale() as AppLocale;
  const intlLocale = LOCALE_META[locale].intlLocale;
  const t = useTranslations("ingredientsEditor");
  const tGroups = useTranslations("groups");
  const tBaseModes = useTranslations("baseModes");
  const tIngTypes = useTranslations("ingredientTypes");
  const tPrefTypes = useTranslations("prefermentTypes");

  const fmtPct = (pct: number | null) => formatPct(pct, intlLocale);
  const fmtPctTrimmed = (pct: number | null) => {
    const formatted = formatPct(pct, intlLocale);
    return formatted.replace(/[.,]0%$/, "%");
  };
  const fmtCurrency = (amount: number | null | undefined) =>
    formatCurrency(amount, currency, intlLocale);
  const fmtMultiplier = (factor: number) => formatMultiplier(factor, intlLocale);
  const suggestedGroupNames = useMemo(
    () => SUGGESTED_INGREDIENT_GROUP_KEYS.map((key) => tGroups(key)),
    [tGroups]
  );

  const [newGroupName, setNewGroupName] = useState("");
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [confirmRemoveSectionId, setConfirmRemoveSectionId] = useState<
    string | null
  >(null);
  const [draggedRowId, setDraggedRowId] = useState<string | null>(null);
  const [activeAuditCard, setActiveAuditCard] = useState<AuditCardKey | null>(
    null
  );
  const [catalogSaveFeedback, setCatalogSaveFeedback] = useState<{
    localId: string;
    message: string;
    isError?: boolean;
  } | null>(null);
  const [multiplierInput, setMultiplierInput] = useState<string>(() =>
    formatEditableNumber(previewScaleFactor, intlLocale, 2)
  );
  const [scaleError, setScaleError] = useState<{
    field: "multiplier" | "weight";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (scaleError?.field === "multiplier") return;
    setMultiplierInput(formatEditableNumber(previewScaleFactor, intlLocale, 2));
  }, [intlLocale, previewScaleFactor, scaleError?.field]);

  const toggleRowDetails = (localId: string) => {
    setExpandedRowId((prev) => (prev === localId ? null : localId));
  };

  const canShowCosts = isPro && activeToolPanel === "pricing";
  const showScaleColumn = activeToolPanel === "scale" && isPreviewScaled;
  const showBaseColumn = percentageBaseMode !== "total_weight";
  const showDualMassColumn =
    showMassPct && percentageBaseMode !== "total_weight";
  const primaryPctLabel =
    percentageBaseMode === "total_weight"
      ? t("primaryPctMass")
      : percentageBaseMode === "custom_base"
        ? t("primaryPctBase")
        : t("primaryPctBakers");
  const baseLabel =
    percentageBaseMode === "total_weight"
      ? t("baseTotalWeight")
      : percentageBaseMode === "custom_base"
        ? t("baseSelected")
        : baseSummary.hasPreferment
          ? t("baseTotalFlour")
          : t("baseFlour");

  const formatW = (grams: number) =>
    formatGrams(grams, { preferKg, locale: intlLocale });

  const useWideDesktopBreakpoint =
    canShowCosts || showScaleColumn || showDualMassColumn;

  const sectionBuckets = useMemo(
    () => groupRowsBySectionMeta(rows, sections),
    [rows, sections]
  );

  const hasGroups = sections.length > 0;

  const availableGroupOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: string[] = [];
    for (const suggestion of suggestedGroupNames) {
      seen.add(suggestion.toLowerCase());
      options.push(suggestion);
    }
    for (const sec of sections) {
      const clean = sec.name.trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        options.push(clean);
      }
    }
    return options;
  }, [sections, suggestedGroupNames]);

  const handleCreateGroup = (label: string) => {
    const clean = label.trim().replace(/\s+/g, " ");
    if (!clean) return;
    onAddGroupRow(clean);
    setNewGroupName("");
  };

  const handleSaveCatalogRow = async (row: RecipeDraftIngredient) => {
    const res = await onSaveRowToCatalog(row);
    setCatalogSaveFeedback({
      localId: row.localId,
      message: res.ok
        ? t("catalogSaved", { name: row.name.trim() })
        : (res.error ?? t("catalogSaveError")),
      isError: !res.ok,
    });
  };

  const getSanityWarnings = (
    row: RecipeDraftIngredient,
    computed?: ComputedIngredient
  ): string[] => {
    if (!computed?.isPreferment || !computed.prefermentBreakdown) return [];
    const warnings: string[] = [];
    if (isFlourLikeName(row.name)) {
      warnings.push(t("warnFlourAsPreferment", { name: row.name.trim() }));
    }
    const pffRatio =
      baseSummary.totalFlourGrams > 0
        ? (computed.prefermentBreakdown.flourGrams /
            baseSummary.totalFlourGrams) *
          100
        : 0;
    if (pffRatio > 40) {
      warnings.push(t("warnHighPreferment", { pct: fmtPct(pffRatio) }));
    }
    return warnings;
  };

  const renderGroupHeaderContent = (
    section: EditorSectionMeta | null,
    sectionIndex: number
  ) => {
    const lookupKey = section
      ? getIngredientGroupKey(section.name || section.lastValidName)
      : "__ungrouped__";
    const groupSummary = scaledSummary.groups.find((g) => g.key === lookupKey);
    const subtotalWeight = groupSummary
      ? isPreviewScaled
        ? groupSummary.scaledSubtotalWeightGrams
        : groupSummary.subtotalWeightGrams
      : 0;
    const subtotalPct = groupSummary?.subtotalBakersPct ?? null;
    const subtotalMassPct = groupSummary?.subtotalMassPct ?? null;
    const subtotalCost = groupSummary?.hasPricing
      ? isPreviewScaled
        ? groupSummary.scaledSubtotalCost
        : groupSummary.subtotalCost
      : null;
    const isPrefermentSection = Boolean(section?.isPreferment);
    const isConfirmingRemove =
      section !== null && confirmRemoveSectionId === section.id;

    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <Layers className="h-3.5 w-3.5 shrink-0 text-amber-700" />
            {section !== null ? (
              <SectionNameCombobox
                sectionId={section.id}
                value={section.name}
                options={availableGroupOptions}
                ariaLabel={t("sectionNameAria")}
                placeholder={t("sectionNamePlaceholder")}
                openSuggestionsAria={t("openSectionSuggestions")}
                onChange={(nextVal) => onRenameSection(section.id, nextVal)}
                onCommit={() => onCommitSectionName(section.id)}
              />
            ) : (
              <span className="text-xs font-semibold uppercase tracking-wide text-zinc-600">
                {t("ungroupedHeader")}
              </span>
            )}
            {isPrefermentSection && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-900">
                <FlaskConical className="h-3 w-3 shrink-0 text-sky-700" />
                {t("prefermentBadge")}
                {groupSummary?.prefermentHydrationPct !== null &&
                  groupSummary?.prefermentHydrationPct !== undefined && (
                    <>
                      {" "}
                      {t("hydrShort", {
                        pct: fmtPct(groupSummary.prefermentHydrationPct),
                      })}
                    </>
                  )}
                {groupSummary?.prefermentPffPct !== null &&
                  groupSummary?.prefermentPffPct !== undefined && (
                    <>
                      {" "}
                      {t("pffShort", {
                        pct: fmtPct(groupSummary.prefermentPffPct),
                      })}
                    </>
                  )}
              </span>
            )}
            <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
              {formatW(subtotalWeight)} · {fmtPct(subtotalPct)}
              {showDualMassColumn && subtotalMassPct !== null && (
                <> {t("massPctInline", { pct: fmtPct(subtotalMassPct) })}</>
              )}
              {canShowCosts && subtotalCost !== null && (
                <> · {fmtCurrency(subtotalCost)}</>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {section !== null && (
              <button
                type="button"
                aria-pressed={isPrefermentSection}
                onClick={() => onTogglePrefermentSection(section.id)}
                title={t("markPrefermentTitle")}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                  isPrefermentSection
                    ? "border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100"
                    : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-50"
                }`}
              >
                <FlaskConical className="h-3 w-3" />
                <span>{t("prefermentBadge")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onAddRow(section ? section.id : null)}
              className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-stone-50"
            >
              <Plus className="h-3 w-3" />
              {t("addItem")}
            </button>

            {section !== null && (
              <>
                <button
                  type="button"
                  onClick={() => onMoveSection(section.id, -1)}
                  disabled={sectionIndex === 0}
                  title={t("moveSectionUp")}
                  aria-label={t("moveSectionUp")}
                  className="rounded-md border border-stone-200 bg-white p-1 text-zinc-500 hover:bg-stone-100 hover:text-zinc-800 disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => onMoveSection(section.id, 1)}
                  disabled={sectionIndex >= sections.length - 1}
                  title={t("moveSectionDown")}
                  aria-label={t("moveSectionDown")}
                  className="rounded-md border border-stone-200 bg-white p-1 text-zinc-500 hover:bg-stone-100 hover:text-zinc-800 disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setConfirmRemoveSectionId((prev) =>
                      prev === section.id ? null : section.id
                    )
                  }
                  title={t("removeSectionTitle")}
                  className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-3 w-3" />
                  <span className="hidden sm:inline">{t("removeLabel")}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {isConfirmingRemove && section && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rose-200 bg-rose-50/90 px-3 py-2 text-xs text-rose-950">
            <span>
              {t.rich("confirmRemoveSection", {
                name: section.name.trim() || section.lastValidName,
                strong: (chunks) => <strong>{chunks}</strong>,
              })}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onRemoveSection(section.id);
                  setConfirmRemoveSectionId(null);
                }}
                className="rounded bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
              >
                {t("confirmRemoveSectionCta")}
              </button>
              <button
                type="button"
                onClick={() => setConfirmRemoveSectionId(null)}
                className="rounded border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-stone-50"
              >
                {t("cancel")}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderInlineTypeAndMeta = (
    row: RecipeDraftIngredient,
    computed?: ComputedIngredient
  ) => {
    const activeType: IngredientType =
      row.ingredientType ?? computed?.effectiveIngredientType ?? "other";
    const showMissingWaterHint =
      Boolean(computed?.isHydrationUndefined) ||
      (!isPro &&
        Boolean(computed?.isKnownLiquidWithoutHydration) &&
        row.hydrationContributionPct?.trim() !== "0");
    const showProUnknownHint =
      isPro &&
      !showMissingWaterHint &&
      row.name.trim().length > 0 &&
      !row.ingredientType &&
      computed?.effectiveIngredientType === "other";

    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <select
          aria-label={t("typeAria", {
            name: row.name || t("typeNewFallback"),
          })}
          value={activeType}
          onChange={(e) =>
            onUpdateRow(row.localId, {
              ingredientType: e.target.value as IngredientType,
            })
          }
          className={`rounded-md border px-1.5 py-0.5 text-[11px] font-medium focus:outline-none ${
            activeType === "preferment"
              ? "border-sky-300 bg-sky-50 text-sky-900"
              : activeType === "flour"
                ? "border-amber-300 bg-amber-50/80 text-amber-950"
                : activeType === "salt"
                  ? "border-zinc-300 bg-zinc-100 text-zinc-800"
                  : "border-stone-200 bg-stone-50 text-zinc-700"
          }`}
        >
          {INGREDIENT_TYPES.map((typeOpt) => (
            <option key={typeOpt.value} value={typeOpt.value}>
              {tIngTypes(typeOpt.value)}
            </option>
          ))}
        </select>

        {computed?.isPreferment && computed.prefermentBreakdown ? (
          <span className="inline-flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-sky-900">
            <button
              type="button"
              onClick={() => setExpandedRowId(row.localId)}
              title={t("prefermentHydrationEditHint")}
              className="whitespace-nowrap rounded border border-sky-200 bg-sky-50 px-1.5 py-0 text-[10px] font-semibold hover:bg-sky-100"
            >
              {tPrefTypes(computed.prefermentBreakdown.prefermentType ?? "outro")}
              {computed.prefermentBreakdown.hydrationPct !== null
                ? ` · ${fmtPct(computed.prefermentBreakdown.hydrationPct)}`
                : ""}
            </button>
            <span className="whitespace-nowrap text-zinc-600">
              {t("prefermentFlourPlusWater", {
                flour: formatW(
                  isPreviewScaled
                    ? computed.prefermentBreakdown.scaledFlourGrams
                    : computed.prefermentBreakdown.flourGrams
                ),
                water: formatW(
                  isPreviewScaled
                    ? computed.prefermentBreakdown.scaledWaterGrams
                    : computed.prefermentBreakdown.waterGrams
                ),
              })}
            </span>
          </span>
        ) : computed && computed.effectiveWaterGrams > 0 ? (
          <span className="whitespace-nowrap font-mono text-[11px] text-sky-800 tabular-nums">
            {t("waterInline", {
              water: formatW(
                isPreviewScaled
                  ? computed.scaledEffectiveWaterGrams
                  : computed.effectiveWaterGrams
              ),
              pct: fmtPctTrimmed(computed.effectiveHydrationContributionPct),
            })}
          </span>
        ) : null}

        {showMissingWaterHint && (
          <button
            type="button"
            onClick={() => setExpandedRowId(row.localId)}
            title={t("waterUndefinedHint")}
            className="whitespace-nowrap rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-900 hover:bg-amber-100"
          >
            {t("waterUndefined")}
          </button>
        )}

        {showProUnknownHint && (
          <button
            type="button"
            onClick={() => setExpandedRowId(row.localId)}
            className="whitespace-nowrap rounded border border-stone-300 bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 hover:bg-stone-200"
          >
            {t("typeQuestion")}
          </button>
        )}
      </div>
    );
  };

  const renderRowTechnicalPanel = (
    row: RecipeDraftIngredient,
    computed?: ComputedIngredient
  ) => {
    const activeType: IngredientType =
      row.ingredientType ?? computed?.effectiveIngredientType ?? "other";
    const isPreferment = activeType === "preferment" || Boolean(row.isPreferment);
    const prefermentMode = row.prefermentMode ?? "hydration";
    const parsedFlour =
      parseLocaleNumber(row.prefermentFlourGrams ?? "", intlLocale) ?? NaN;
    const parsedWater =
      parseLocaleNumber(row.prefermentWaterGrams ?? "", intlLocale) ?? NaN;
    const parsedWeight =
      parseLocaleNumber(row.weightGrams, intlLocale) ?? NaN;
    const compositionSum =
      (Number.isFinite(parsedFlour) && parsedFlour >= 0 ? parsedFlour : 0) +
      (Number.isFinite(parsedWater) && parsedWater >= 0 ? parsedWater : 0);
    const compositionExceedsWeight =
      isPreferment &&
      prefermentMode === "composition" &&
      Number.isFinite(parsedWeight) &&
      compositionSum > parsedWeight + 0.01;

    const showHydrationControl =
      !isPreferment &&
      activeType !== "flour" &&
      activeType !== "salt" &&
      activeType !== "yeast";

    const sanityWarnings = getSanityWarnings(row, computed);
    const rowFeedback =
      catalogSaveFeedback?.localId === row.localId ? catalogSaveFeedback : null;

    return (
      <div className="space-y-3 rounded-lg border border-stone-200 bg-stone-50/90 p-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 font-medium text-zinc-700">
              <span>{t("typeLabel")}</span>
              <select
                value={activeType}
                onChange={(e) =>
                  onUpdateRow(row.localId, {
                    ingredientType: e.target.value as IngredientType,
                  })
                }
                className="rounded-md border border-stone-300 bg-white px-2 py-1 text-xs font-medium text-zinc-900 focus:border-amber-600 focus:outline-none"
              >
                {INGREDIENT_TYPES.map((typeOpt) => (
                  <option key={typeOpt.value} value={typeOpt.value}>
                    {tIngTypes(typeOpt.value)}
                  </option>
                ))}
              </select>
            </label>

            {sections.length > 0 && (
              <label className="inline-flex items-center gap-1.5 font-medium text-zinc-700">
                <span>{t("sectionLabel")}</span>
                <select
                  aria-label={t("sectionAria", {
                    name: row.name || t("typeNewFallback"),
                  })}
                  value={row.sectionId ?? ""}
                  onChange={(e) =>
                    onMoveRowToSection(
                      row.localId,
                      e.target.value ? e.target.value : null
                    )
                  }
                  className="rounded-md border border-stone-300 bg-white px-2 py-1 text-xs font-medium text-zinc-900 focus:border-amber-600 focus:outline-none"
                >
                  <option value="">{t("noSection")}</option>
                  {sections.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      {sec.name.trim() || sec.lastValidName}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {activeType === "flour" && (
              <span className="text-[11px] text-zinc-500">{t("flourHint")}</span>
            )}
            {activeType === "salt" && (
              <span className="text-[11px] text-zinc-500">{t("saltHint")}</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setExpandedRowId(null)}
            className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900"
          >
            {t("close")}
          </button>
        </div>

        {isPreferment && (
          <div className="space-y-2.5 border-t border-stone-200/80 pt-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-zinc-600">
                {t("prefermentLabel")}
              </span>
              {PREFERMENT_TYPES.map((typeOption) => {
                const active =
                  (row.prefermentType ?? "levain") === typeOption.value;
                return (
                  <button
                    key={typeOption.value}
                    type="button"
                    onClick={() =>
                      onUpdateRow(row.localId, {
                        prefermentType: typeOption.value as PrefermentType,
                        ...(prefermentMode === "hydration" &&
                        (!row.prefermentHydrationPct ||
                          row.prefermentHydrationPct === "100" ||
                          row.prefermentHydrationPct === "50" ||
                          row.prefermentHydrationPct === "65")
                          ? {
                              prefermentHydrationPct: String(
                                typeOption.defaultHydrationPct
                              ),
                            }
                          : {}),
                      })
                    }
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      active
                        ? "border-sky-300 bg-sky-100/80 text-sky-950"
                        : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-100"
                    }`}
                  >
                    {tPrefTypes(typeOption.value)}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-zinc-600">
                {t("inputModeLabel")}
              </span>
              <div className="inline-flex rounded-md border border-stone-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateRow(row.localId, {
                      prefermentMode: "hydration",
                      prefermentHydrationPct:
                        row.prefermentHydrationPct ||
                        (computed?.prefermentBreakdown?.hydrationPct !== null &&
                        computed?.prefermentBreakdown?.hydrationPct !== undefined
                          ? formatEditableNumber(
                              computed.prefermentBreakdown.hydrationPct,
                              intlLocale,
                              1
                            )
                          : "100"),
                    })
                  }
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    prefermentMode === "hydration"
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-600 hover:bg-stone-100"
                  }`}
                >
                  {t("modeHydration")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const b = computed?.prefermentBreakdown;
                    onUpdateRow(row.localId, {
                      prefermentMode: "composition",
                      prefermentFlourGrams:
                        row.prefermentFlourGrams ||
                        (b
                          ? formatEditableNumber(b.flourGrams, intlLocale, 1)
                          : ""),
                      prefermentWaterGrams:
                        row.prefermentWaterGrams ||
                        (b
                          ? formatEditableNumber(b.waterGrams, intlLocale, 1)
                          : ""),
                    });
                  }}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    prefermentMode === "composition"
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-600 hover:bg-stone-100"
                  }`}
                >
                  {t("modeComposition")}
                </button>
              </div>
            </div>

            {prefermentMode === "hydration" ? (
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-zinc-700">
                  <span>{t("hydrationLabel")}</span>
                  <div className="flex items-center rounded-md border border-stone-200 bg-white focus-within:border-sky-600">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={row.prefermentHydrationPct ?? "100"}
                      onChange={(e) =>
                        onUpdateRow(row.localId, {
                          prefermentHydrationPct: e.target.value,
                        })
                      }
                      className="w-16 bg-transparent px-2 py-1 text-right font-mono text-xs font-semibold text-zinc-900 focus:outline-none"
                    />
                    <span className="pr-2 font-mono text-[11px] text-zinc-400">
                      %
                    </span>
                  </div>
                </label>
                {computed?.prefermentBreakdown && (
                  <span className="whitespace-nowrap font-mono text-[11px] text-sky-900">
                    {t("prefCompositionArrow", {
                      flour: formatW(computed.prefermentBreakdown.flourGrams),
                      water: formatW(computed.prefermentBreakdown.waterGrams),
                    })}
                  </span>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1.5 text-zinc-700">
                    <span>{t("flourLabel")}</span>
                    <div className="flex items-center rounded-md border border-stone-200 bg-white focus-within:border-sky-600">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={row.prefermentFlourGrams ?? ""}
                        onChange={(e) =>
                          onUpdateRow(row.localId, {
                            prefermentFlourGrams: e.target.value,
                          })
                        }
                        placeholder="50"
                        className="w-20 bg-transparent px-2 py-1 text-right font-mono text-xs font-semibold text-zinc-900 focus:outline-none"
                      />
                      <span className="pr-2 font-mono text-[11px] text-zinc-400">
                        g
                      </span>
                    </div>
                  </label>

                  <label className="flex items-center gap-1.5 text-zinc-700">
                    <span>{t("waterLabel")}</span>
                    <div className="flex items-center rounded-md border border-stone-200 bg-white focus-within:border-sky-600">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={row.prefermentWaterGrams ?? ""}
                        onChange={(e) =>
                          onUpdateRow(row.localId, {
                            prefermentWaterGrams: e.target.value,
                          })
                        }
                        placeholder="50"
                        className="w-20 bg-transparent px-2 py-1 text-right font-mono text-xs font-semibold text-zinc-900 focus:outline-none"
                      />
                      <span className="pr-2 font-mono text-[11px] text-zinc-400">
                        g
                      </span>
                    </div>
                  </label>

                  {computed?.prefermentBreakdown?.hydrationPct !== null &&
                    computed?.prefermentBreakdown?.hydrationPct !== undefined && (
                      <span className="whitespace-nowrap font-mono text-[11px] text-sky-900">
                        {t("equivHydration", {
                          pct: fmtPct(computed.prefermentBreakdown.hydrationPct),
                        })}
                      </span>
                    )}
                </div>

                {compositionExceedsWeight && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-950">
                    <span>
                      {t("compositionExceeds", {
                        sum: formatW(compositionSum),
                        weight: formatW(parsedWeight || 0),
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateRow(row.localId, {
                          weightGrams: formatEditableNumber(
                            compositionSum,
                            intlLocale,
                            1
                          ),
                        })
                      }
                      className="rounded border border-amber-300 bg-white px-2 py-0.5 font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      {t("adjustWeightTo", { sum: formatW(compositionSum) })}
                    </button>
                  </div>
                )}
              </div>
            )}

            {sanityWarnings.length > 0 && (
              <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50/90 px-2.5 py-2 text-[11px] text-amber-950">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                <div className="space-y-0.5">
                  {sanityWarnings.map((w) => (
                    <div key={w}>{w}</div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {showHydrationControl && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200/80 pt-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="flex items-center gap-2 font-medium text-zinc-700">
                <Droplets className="h-3.5 w-3.5 text-sky-700" />
                <span>{t("waterInIngredient")}</span>
                <div className="flex items-center rounded-md border border-stone-300 bg-white focus-within:border-sky-600">
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={t("waterInIngredientAria")}
                    value={
                      row.hydrationContributionPct?.trim()
                        ? row.hydrationContributionPct
                        : computed?.isHydrationUndefined
                          ? ""
                          : formatEditableNumber(
                              computed?.effectiveHydrationContributionPct ?? 0,
                              intlLocale,
                              1
                            )
                    }
                    placeholder={computed?.isHydrationUndefined ? "?" : "0"}
                    onChange={(e) =>
                      onUpdateRow(row.localId, {
                        hydrationContributionPct: e.target.value,
                      })
                    }
                    className="w-16 bg-transparent px-2 py-1 text-right font-mono text-xs font-semibold text-zinc-900 focus:outline-none"
                  />
                  <span className="pr-2 font-mono text-[11px] text-zinc-400">
                    %
                  </span>
                </div>
              </label>

              <button
                type="button"
                onClick={() => onRestoreRowDefault(row.localId)}
                className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-stone-100"
              >
                <RotateCcw className="h-3 w-3" />
                {t("restoreDefault")}
              </button>
            </div>

            {isPro ? (
              <button
                type="button"
                onClick={() => handleSaveCatalogRow(row)}
                disabled={!row.name.trim()}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-900 hover:bg-emerald-100 disabled:opacity-40"
              >
                <BookmarkCheck className="h-3 w-3" />
                {t("saveToCatalog")}
              </button>
            ) : (
              <span className="text-[11px] text-zinc-500">
                {matchBasicConcept(row.name)
                  ? t("basicConceptHint")
                  : t("manualOverrideHint")}{" "}
                <Link
                  href="/planos"
                  className="font-medium text-amber-800 underline hover:text-amber-950"
                >
                  {t("customCatalogPro")}
                </Link>
                .
              </span>
            )}
          </div>
        )}

        {rowFeedback && (
          <div
            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
              rowFeedback.isError
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {rowFeedback.message}
          </div>
        )}
      </div>
    );
  };

  const renderCardRow = (
    row: RecipeDraftIngredient,
    index: number,
    section: EditorSectionMeta | null,
    posInSection: number,
    sectionItemCount: number
  ) => {
    const computed = scaledSummary.ingredients[index];
    const isExpanded = expandedRowId === row.localId;
    const matchedCatalogPrice = isPro
      ? (catalogPriceMap.get(normalizeIngredientName(row.name)) ?? null)
      : null;
    const usingCatalog =
      isPro && !row.isPriceOverride && matchedCatalogPrice !== null;
    const displayedPrice = usingCatalog
      ? String(matchedCatalogPrice)
      : row.pricePerKg;
    const sanityWarnings = getSanityWarnings(row, computed);

    return (
      <div
        key={row.localId}
        className={`space-y-2.5 p-3.5 ${
          computed?.isPreferment
            ? "bg-sky-50/35"
            : row.isBaseFlour && showBaseColumn
              ? "bg-amber-50/35"
              : "bg-white"
        }`}
      >
        {/* Line 1: Ingredient Name + Technical Details + Remove */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            list={
              isPro && catalogItems.length > 0
                ? "fornolab-catalog-ingredients"
                : undefined
            }
            aria-label={t("ingredientNameAria", { index: index + 1 })}
            value={row.name}
            onChange={(e) =>
              onUpdateRow(row.localId, { name: e.target.value })
            }
            placeholder={t("ingredientNamePlaceholder")}
            className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => toggleRowDetails(row.localId)}
            aria-expanded={isExpanded}
            title={t("ingredientDetailsTitle")}
            aria-label={t("ingredientDetailsTitle")}
            className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border transition-colors ${
              isExpanded
                ? "border-amber-300 bg-amber-50 text-amber-800"
                : "border-stone-200 bg-white text-zinc-500 hover:bg-stone-50 hover:text-zinc-800"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onRemoveRow(row.localId)}
            disabled={rows.length <= 1}
            aria-label={t("removeIngredientAria", { index: index + 1 })}
            title={t("removeIngredientTitle")}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-zinc-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        {renderInlineTypeAndMeta(row, computed)}

        {sanityWarnings.length > 0 && !isExpanded && (
          <div className="flex items-start gap-1.5 rounded-md border border-amber-300 bg-amber-50/80 px-2.5 py-1.5 text-[11px] text-amber-950">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
            <span>{sanityWarnings[0]}</span>
          </div>
        )}

        {/* Line 2: Weight + % + Base */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-[120px] flex-1 items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
            <input
              type="text"
              inputMode="decimal"
              aria-label={t("weightAria", { index: index + 1 })}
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
            aria-label={primaryPctLabel}
          >
            <div>{fmtPct(computed?.bakersPct ?? null)}</div>
            {showDualMassColumn && (
              <div className="text-[10px] font-normal text-zinc-500">
                {t("massPctCard", { pct: fmtPct(computed?.massPct ?? null) })}
              </div>
            )}
          </div>

          {showBaseColumn && computed?.isBaseEligible && (
            <button
              type="button"
              aria-pressed={row.isBaseFlour}
              onClick={() =>
                onUpdateRow(row.localId, {
                  isBaseFlour: !row.isBaseFlour,
                })
              }
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                row.isBaseFlour
                  ? "border-amber-300 bg-amber-100/80 text-amber-950"
                  : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-50"
              }`}
            >
              <Wheat className="h-3.5 w-3.5" />
              <span className="font-mono text-xs">
                {row.isBaseFlour
                  ? computed.isSingleBase100
                    ? "100%"
                    : t("baseBadge")
                  : t("baseBadge")}
              </span>
            </button>
          )}
        </div>

        {isExpanded && renderRowTechnicalPanel(row, computed)}

        {/* Line 3 (PRO + Preços ativo): Price/kg + Cost */}
        {canShowCosts &&
          (computed?.isPreferment ? (
            <div className="space-y-1 rounded-lg border border-sky-200/80 bg-sky-50/40 p-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-sky-900">
                  {t("prefCostLabel")}
                </span>
                {computed.cost !== null ? (
                  <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                    {fmtCurrency(
                      isPreviewScaled ? computed.scaledCost : computed.cost
                    )}
                  </span>
                ) : (
                  <span className="font-mono text-zinc-400">—</span>
                )}
              </div>
              {computed.prefermentCostDetails && (
                <div className="font-mono text-[11px] text-zinc-600">
                  {t("prefCostFlour", {
                    flour: formatW(
                      isPreviewScaled
                        ? computed.prefermentCostDetails.scaledFlourGrams
                        : computed.prefermentCostDetails.flourGrams
                    ),
                  })}
                  {computed.prefermentCostDetails.flourPricePerKg !== null
                    ? ` × ${fmtCurrency(computed.prefermentCostDetails.flourPricePerKg)}/kg`
                    : t("prefCostNoPrice")}
                  {" · "}
                  {computed.prefermentCostDetails.waterWithoutPrice
                    ? t("prefCostWaterMissing")
                    : t("prefCostWater", {
                        water: formatW(
                          isPreviewScaled
                            ? computed.prefermentCostDetails.scaledWaterGrams
                            : computed.prefermentCostDetails.waterGrams
                        ),
                        price: fmtCurrency(
                          computed.prefermentCostDetails.waterPricePerKg
                        ),
                      })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-1 rounded-lg border border-stone-200/80 bg-stone-50/60 p-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-[140px] flex-1 items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={t("priceAria", { index: index + 1 })}
                    value={
                      usingCatalog
                        ? formatEditableNumber(matchedCatalogPrice, intlLocale, 2)
                        : displayedPrice
                    }
                    onChange={(e) =>
                      onUpdateRowPrice(row, matchedCatalogPrice, e.target.value)
                    }
                    placeholder={t("pricePlaceholder")}
                    className="min-w-0 flex-1 bg-transparent py-1.5 pr-1 pl-2.5 text-right font-mono text-sm text-zinc-900 tabular-nums placeholder:text-left placeholder:font-sans placeholder:text-xs placeholder:text-zinc-400 focus:outline-none"
                  />
                  <span className="shrink-0 pr-2.5 font-mono text-[11px] text-zinc-400 select-none">
                    {currencySymbol}/kg
                  </span>
                </div>

                {computed?.cost !== null && (
                  <div className="shrink-0 text-right font-mono text-xs font-semibold text-zinc-800 tabular-nums">
                    {fmtCurrency(
                      isPreviewScaled ? computed.scaledCost : computed.cost
                    )}
                  </div>
                )}
              </div>

              {usingCatalog && (
                <div className="text-[11px] text-emerald-700">
                  {t("priceFromCatalog")}
                </div>
              )}
              {row.isPriceOverride && (
                <div className="flex items-center justify-between text-[11px] text-amber-800">
                  <span>{t("priceOverrideHint")}</span>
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
                      {t("useCatalog")}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}

        {/* Line 4 (Escala ativa): Scaled weight & cost */}
        {isPreviewScaled && (
          <div className="flex items-center justify-between rounded-md bg-amber-50/80 px-2.5 py-1 text-xs text-amber-900">
            <span>
              {t("scaledRowLabel", { mult: fmtMultiplier(previewScaleFactor) })}
            </span>
            <span className="font-mono font-semibold tabular-nums">
              {formatW(computed?.scaledWeightGrams ?? 0)}
              {canShowCosts && computed?.scaledCost !== null && (
                <> · {fmtCurrency(computed.scaledCost)}</>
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
              disabled={section ? posInSection === 0 : index === 0}
              aria-label={t("moveUpAria", { index: index + 1 })}
              title={t("moveUpTitle")}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-stone-200 bg-white text-zinc-600 hover:bg-stone-100 hover:text-zinc-900 disabled:opacity-30"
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
                  ? posInSection === sectionItemCount - 1
                  : index === rows.length - 1
              }
              aria-label={t("moveDownAria", { index: index + 1 })}
              title={t("moveDownTitle")}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-stone-200 bg-white text-zinc-600 hover:bg-stone-100 hover:text-zinc-900 disabled:opacity-30"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          </div>

          {sections.length > 0 && (
            <select
              aria-label={t("moveToSectionAria", {
                name: row.name || `${index + 1}`,
              })}
              value={row.sectionId ?? ""}
              onChange={(e) =>
                onMoveRowToSection(
                  row.localId,
                  e.target.value ? e.target.value : null
                )
              }
              className="min-h-[44px] rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs text-zinc-700 focus:border-amber-600 focus:bg-white focus:outline-none"
            >
              <option value="">{t("noSection")}</option>
              {sections.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {t("sectionOptionPrefix", {
                    name: sec.name.trim() || sec.lastValidName,
                  })}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
    );
  };

  const desktopColCount =
    5 +
    (showBaseColumn ? 1 : 0) +
    (showDualMassColumn ? 1 : 0) +
    (showScaleColumn ? 1 : 0) +
    (canShowCosts ? 2 : 0);

  const renderDesktopRow = (
    row: RecipeDraftIngredient,
    index: number,
    section: EditorSectionMeta | null,
    posInSection: number,
    sectionItemCount: number
  ) => {
    const computed = scaledSummary.ingredients[index];
    const isExpanded = expandedRowId === row.localId;
    const matchedCatalogPrice = isPro
      ? (catalogPriceMap.get(normalizeIngredientName(row.name)) ?? null)
      : null;
    const usingCatalog =
      isPro && !row.isPriceOverride && matchedCatalogPrice !== null;
    const displayedPrice = usingCatalog
      ? String(matchedCatalogPrice)
      : row.pricePerKg;
    const sanityWarnings = getSanityWarnings(row, computed);

    return (
      <Fragment key={row.localId}>
        <tr
          draggable
          onDragStart={() => setDraggedRowId(row.localId)}
          onDragEnd={() => setDraggedRowId(null)}
          onDragOver={(e) => {
            if (draggedRowId && draggedRowId !== row.localId) {
              e.preventDefault();
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (draggedRowId && draggedRowId !== row.localId) {
              onReorderRow(
                draggedRowId,
                row.localId,
                section ? section.id : null
              );
            }
            setDraggedRowId(null);
          }}
          className={
            draggedRowId === row.localId
              ? "opacity-50"
              : computed?.isPreferment
                ? "bg-sky-50/35"
                : row.isBaseFlour && showBaseColumn
                  ? "bg-amber-50/30"
                  : "bg-white"
          }
        >
          <td className="px-3 py-2 text-center align-top">
            <div className="inline-flex items-center gap-0.5 pt-1">
              <span
                title={t("dragToReorderTitle")}
                className="cursor-grab text-zinc-300 hover:text-zinc-500 active:cursor-grabbing"
              >
                <GripVertical className="h-3.5 w-3.5" />
              </span>
              <button
                type="button"
                onClick={() =>
                  section ? onMoveRowInGroup(index, -1) : onMoveRow(index, -1)
                }
                disabled={section ? posInSection === 0 : index === 0}
                title={t("moveUpTitle")}
                aria-label={t("moveUpAria", { index: index + 1 })}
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
                    ? posInSection === sectionItemCount - 1
                    : index === rows.length - 1
                }
                title={t("moveDownTitle")}
                aria-label={t("moveDownAria", { index: index + 1 })}
                className="rounded p-1 text-zinc-400 hover:bg-stone-100 hover:text-zinc-700 disabled:opacity-30"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </td>

          <td className="min-w-[240px] px-3 py-2 align-top">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                list={
                  isPro && catalogItems.length > 0
                    ? "fornolab-catalog-ingredients"
                    : undefined
                }
                value={row.name}
                title={row.name}
                onChange={(e) =>
                  onUpdateRow(row.localId, { name: e.target.value })
                }
                placeholder={t("ingredientNamePlaceholder")}
                className="min-w-[180px] flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => toggleRowDetails(row.localId)}
                aria-expanded={isExpanded}
                title={t("ingredientDetailsTitle")}
                aria-label={t("ingredientDetailsTitle")}
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                  isExpanded
                    ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    : "border-stone-200 bg-white text-zinc-500 hover:bg-stone-50 hover:text-zinc-800"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>
            </div>
            {renderInlineTypeAndMeta(row, computed)}
            {sanityWarnings.length > 0 && !isExpanded && (
              <div className="mt-1 flex items-start gap-1.5 rounded border border-amber-300 bg-amber-50/80 px-2 py-1 text-[11px] text-amber-950">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-700" />
                <span>{sanityWarnings[0]}</span>
              </div>
            )}
          </td>

          <td className="w-32 px-3 py-2 align-top">
            <div className="flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
              <input
                type="text"
                inputMode="decimal"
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

          {showScaleColumn && (
            <td className="w-28 px-3 py-2.5 text-right align-top font-mono text-sm font-semibold text-amber-900 tabular-nums">
              {formatW(computed?.scaledWeightGrams ?? 0)}
            </td>
          )}

          {showBaseColumn && (
            <td className="w-24 px-3 py-2 text-center align-top">
              {computed?.isPreferment ? (
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-sky-200 bg-sky-50 px-2 py-1 font-mono text-[11px] font-medium text-sky-900">
                  {t("prefShortBadge")}
                </span>
              ) : computed?.isBaseEligible ? (
                <button
                  type="button"
                  aria-pressed={row.isBaseFlour}
                  title={
                    percentageBaseMode === "custom_base"
                      ? t("includeInCustomBaseTitle")
                      : t("markAsBaseFlourTitle")
                  }
                  onClick={() =>
                    onUpdateRow(row.localId, {
                      isBaseFlour: !row.isBaseFlour,
                    })
                  }
                  className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                    row.isBaseFlour
                      ? "border-amber-300 bg-amber-100/80 text-amber-950"
                      : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-50"
                  }`}
                >
                  <Wheat className="h-3 w-3" />
                  <span>
                    {row.isBaseFlour
                      ? computed.isSingleBase100
                        ? "100%"
                        : t("baseBadge")
                      : t("baseBadge")}
                  </span>
                </button>
              ) : (
                <span className="inline-block pt-1.5 font-mono text-xs text-zinc-300">
                  —
                </span>
              )}
            </td>
          )}

          <td className="w-24 px-3 py-2.5 text-right align-top font-mono text-sm font-semibold text-zinc-800 tabular-nums">
            {fmtPct(computed?.bakersPct ?? null)}
          </td>

          {showDualMassColumn && (
            <td className="w-24 px-3 py-2.5 text-right align-top font-mono text-xs text-zinc-500 tabular-nums">
              {fmtPct(computed?.massPct ?? null)}
            </td>
          )}

          {canShowCosts &&
            (computed?.isPreferment ? (
              <>
                <td className="w-36 px-3 py-2 align-top">
                  <div
                    title={t("prefCostTitle")}
                    className="rounded-lg border border-sky-200/80 bg-sky-50/60 px-2.5 py-1.5 text-center text-[11px] font-medium text-sky-900"
                  >
                    {t("prefCostShort")}
                  </div>
                </td>

                <td className="w-32 px-3 py-2 text-right align-top font-mono text-xs tabular-nums">
                  {computed.cost !== null ? (
                    <div>
                      <span
                        className={`font-semibold ${
                          isPreviewScaled ? "text-amber-900" : "text-zinc-800"
                        }`}
                      >
                        {fmtCurrency(
                          isPreviewScaled ? computed.scaledCost : computed.cost
                        )}
                      </span>
                      {computed.prefermentCostDetails && (
                        <div className="mt-0.5 text-[10px] font-normal text-zinc-500">
                          {t("prefCostFlour", {
                            flour: formatW(
                              isPreviewScaled
                                ? computed.prefermentCostDetails.scaledFlourGrams
                                : computed.prefermentCostDetails.flourGrams
                            ),
                          })}
                          {computed.prefermentCostDetails.waterWithoutPrice
                            ? t("prefCostWaterMissingShort")
                            : ""}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-zinc-400">—</span>
                  )}
                </td>
              </>
            ) : (
              <>
                <td className="w-32 px-3 py-2 align-top">
                  <div className="flex items-center rounded-lg border border-stone-200 bg-white focus-within:border-amber-600">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={t("priceAria", { index: index + 1 })}
                      value={
                        usingCatalog
                          ? formatEditableNumber(
                              matchedCatalogPrice,
                              intlLocale,
                              2
                            )
                          : displayedPrice
                      }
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
                      {t("catalogBadge")}
                    </div>
                  )}
                  {row.isPriceOverride && (
                    <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[10px]">
                      <span className="font-mono text-amber-800">
                        {t("overrideBadge")}
                      </span>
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
                          {t("catalogBadge")}
                        </button>
                      )}
                    </div>
                  )}
                </td>

                <td className="w-24 px-3 py-2.5 text-right align-top font-mono text-xs tabular-nums">
                  {computed?.cost !== null ? (
                    <div>
                      <span
                        className={`font-semibold ${
                          isPreviewScaled ? "text-amber-900" : "text-zinc-800"
                        }`}
                      >
                        {fmtCurrency(
                          isPreviewScaled ? computed.scaledCost : computed.cost
                        )}
                      </span>
                      {isPreviewScaled && (
                        <div className="text-[10px] text-zinc-400">
                          {t("origPrefix")} {fmtCurrency(computed.cost)}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-zinc-300">—</span>
                  )}
                </td>
              </>
            ))}

          <td className="w-12 px-3 py-2 text-center align-top">
            <button
              type="button"
              onClick={() => onRemoveRow(row.localId)}
              disabled={rows.length <= 1}
              title={t("removeIngredientTitle")}
              aria-label={t("removeIngredientAria", { index: index + 1 })}
              className="mt-0.5 rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </td>
        </tr>
        {isExpanded && (
          <tr className="bg-stone-50/40">
            <td colSpan={desktopColCount} className="px-4 py-2.5">
              {renderRowTechnicalPanel(row, computed)}
            </td>
          </tr>
        )}
      </Fragment>
    );
  };

  const renderAuditDrawer = () => {
    if (!activeAuditCard) return null;

    return (
      <div className="mt-2.5 rounded-lg border border-stone-200 bg-white p-3 text-xs shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2">
          <span className="font-semibold text-zinc-900">
            {activeAuditCard === "totalHydration"
              ? t("auditTotalHydrationTitle", {
                  pct: fmtPct(baseSummary.totalHydrationPct),
                })
              : activeAuditCard === "finalHydration"
                ? t("auditFinalHydrationTitle", {
                    pct: fmtPct(baseSummary.finalDoughHydrationPct),
                  })
                : activeAuditCard === "flour"
                  ? t("auditFlourTitle", {
                      weight: formatW(
                        isPreviewScaled
                          ? scaledSummary.scaledTotalFlourGrams
                          : baseSummary.totalFlourGrams
                      ),
                    })
                  : t("auditSaltTitle", {
                      pct: fmtPct(baseSummary.saltTotalFlourPct),
                    })}
          </span>
          <button
            type="button"
            onClick={() => setActiveAuditCard(null)}
            aria-label={t("closeAudit")}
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
                    {entry.name}{" "}
                    {formatW(
                      isPreviewScaled ? entry.scaledWeightGrams : entry.weightGrams
                    )}
                    {entry.isPreferment
                      ? entry.hydrationPct !== null
                        ? ` ${t("auditPrefShort", {
                            pct: fmtPct(entry.hydrationPct),
                          })}`
                        : ` ${t("auditPrefNoPct")}`
                      : entry.hydrationPct !== null
                        ? ` × ${fmtPctTrimmed(entry.hydrationPct)}`
                        : ""}
                  </span>
                  <span className="font-semibold text-sky-900 tabular-nums">
                    {t("auditWaterEquals", {
                      water: formatW(
                        isPreviewScaled ? entry.scaledWaterGrams : entry.waterGrams
                      ),
                    })}
                  </span>
                </div>
              ))}
            <div className="border-t border-stone-100 pt-1.5 font-semibold text-zinc-900">
              {activeAuditCard === "finalHydration"
                ? t("auditFinalDoughTotal", {
                    water: formatW(
                      isPreviewScaled
                        ? scaledSummary.scaledFinalDoughWaterGrams
                        : baseSummary.finalDoughWaterGrams
                    ),
                    flour: formatW(
                      isPreviewScaled
                        ? scaledSummary.scaledFinalDoughFlourGrams
                        : baseSummary.finalDoughFlourGrams
                    ),
                    pct: fmtPct(baseSummary.finalDoughHydrationPct),
                  })
                : t("auditTotalHydration", {
                    water: formatW(
                      isPreviewScaled
                        ? scaledSummary.scaledTotalWaterGrams
                        : baseSummary.totalWaterGrams
                    ),
                    flour: formatW(
                      isPreviewScaled
                        ? scaledSummary.scaledTotalFlourGrams
                        : baseSummary.totalFlourGrams
                    ),
                    pct: fmtPct(baseSummary.totalHydrationPct),
                  })}
            </div>
            {baseSummary.undefinedHydrationItems.length > 0 && (
              <div className="mt-2 flex items-start gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 font-sans text-[11px] font-medium text-amber-950">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>
                  {t("partialHydrationDesc", {
                    items: baseSummary.undefinedHydrationItems
                      .map((item) => item.name)
                      .join(", "),
                  })}
                </span>
              </div>
            )}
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
                  {entry.isPreferment ? t("auditFromPreferment") : ""}
                </span>
                <span className="font-semibold text-zinc-900 tabular-nums">
                  {formatW(
                    isPreviewScaled ? entry.scaledFlourGrams : entry.flourGrams
                  )}{" "}
                  ({fmtPct(entry.pctOfTotalFlour)})
                </span>
              </div>
            ))}
            <div className="border-t border-stone-100 pt-1.5 font-semibold text-zinc-900">
              {t("auditSum", {
                weight: formatW(
                  isPreviewScaled
                    ? scaledSummary.scaledTotalFlourGrams
                    : baseSummary.totalFlourGrams
                ),
                pct: fmtPct(100),
              })}
            </div>
          </div>
        )}

        {activeAuditCard === "salt" && (
          <div className="mt-2 space-y-1 font-mono text-[11px] text-zinc-700">
            {scaledSummary.saltAudit.length === 0 ? (
              <div className="text-zinc-500">{t("auditNoSalt")}</div>
            ) : (
              <>
                {scaledSummary.saltAudit.map((entry, idx) => (
                  <div
                    key={`${entry.name}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span>{entry.name}</span>
                    <span className="font-semibold text-zinc-900 tabular-nums">
                      {formatW(
                        isPreviewScaled
                          ? entry.scaledWeightGrams
                          : entry.weightGrams
                      )}{" "}
                      ({fmtPct(entry.pctOfTotalFlour)})
                    </span>
                  </div>
                ))}
                <div className="border-t border-stone-100 pt-1.5 font-semibold text-zinc-900">
                  {t("auditSaltTotal", {
                    salt: formatW(
                      isPreviewScaled
                        ? scaledSummary.scaledTotalSaltGrams
                        : baseSummary.totalSaltGrams
                    ),
                    flour: formatW(
                      isPreviewScaled
                        ? scaledSummary.scaledTotalFlourGrams
                        : baseSummary.totalFlourGrams
                    ),
                    pct: fmtPct(baseSummary.saltTotalFlourPct),
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  const hasOver1000g =
    baseSummary.totalWeightGrams >= 1000 ||
    scaledSummary.scaledTotalWeightGrams >= 1000;

  return (
    <section className="rounded-xl border border-stone-200 bg-white shadow-sm">
      {/* Section Header + Unified Segmented Toolbar */}
      <div className="flex flex-col gap-3 rounded-t-xl border-b border-stone-200 bg-stone-50/80 px-4 py-3.5 sm:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <Wheat className="h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-zinc-900">
                  {t("title")}
                </h2>
                <span className="rounded-full border border-stone-200 bg-white px-2 py-0.5 font-mono text-[11px] text-zinc-600">
                  {t("itemsCount", { count: rows.length })}
                </span>
              </div>
              <p className="text-xs text-zinc-500">
                {percentageBaseMode === "total_weight"
                  ? t("subtitleTotalWeight")
                  : percentageBaseMode === "custom_base"
                    ? t("subtitleCustomBase")
                    : t("subtitleTotalFlour")}
              </p>
            </div>
          </div>

          {/* Unified Segmented Toolbar (at most 1 panel open) */}
          <div className="inline-flex w-full shrink-0 items-center rounded-lg border border-stone-200 bg-white p-0.5 sm:w-auto">
            <button
              type="button"
              onClick={() => onToggleToolPanel("sections")}
              aria-pressed={activeToolPanel === "sections"}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:flex-initial ${
                activeToolPanel === "sections"
                  ? "bg-zinc-900 text-white shadow-sm"
                  : "text-zinc-600 hover:bg-stone-100 hover:text-zinc-900"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{t("toolSections")}</span>
              {hasGroups && activeToolPanel !== "sections" && (
                <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onToggleToolPanel("scale")}
              aria-pressed={activeToolPanel === "scale"}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:flex-initial ${
                activeToolPanel === "scale"
                  ? "bg-zinc-900 text-white shadow-sm"
                  : "text-zinc-600 hover:bg-stone-100 hover:text-zinc-900"
              }`}
            >
              <Scale className="h-3.5 w-3.5" />
              <span>
                {isPreviewScaled
                  ? t("toolScaleActive", {
                      mult: fmtMultiplier(previewScaleFactor),
                    })
                  : t("toolScale")}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onToggleToolPanel("pricing")}
              aria-pressed={activeToolPanel === "pricing"}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:flex-initial ${
                activeToolPanel === "pricing"
                  ? "bg-zinc-900 text-white shadow-sm"
                  : "text-zinc-600 hover:bg-stone-100 hover:text-zinc-900"
              }`}
            >
              {isPro ? (
                <Coins className="h-3.5 w-3.5" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-amber-700" />
              )}
              <span>{isPro ? t("toolPricing") : t("toolPricingPro")}</span>
            </button>
          </div>
        </div>

        {/* Percentage Base Selector & Display Options */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200/70 pt-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              {t("basePctLabel")}
            </span>
            <div className="inline-flex flex-wrap items-center rounded-lg border border-stone-200 bg-white p-0.5">
              {PERCENTAGE_BASE_MODES.map((option) => {
                const active = percentageBaseMode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => onChangePercentageBaseMode(option.value)}
                    title={tBaseModes(`${option.value}.description`)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "bg-zinc-900 text-white shadow-sm"
                        : "text-zinc-600 hover:bg-stone-100 hover:text-zinc-900"
                    }`}
                  >
                    {tBaseModes(`${option.value}.shortLabel`)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {percentageBaseMode !== "total_weight" && (
              <button
                type="button"
                aria-pressed={showMassPct}
                onClick={onToggleShowMassPct}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  showMassPct
                    ? "border-amber-300 bg-amber-50 text-amber-950"
                    : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-100"
                }`}
              >
                <span>{t("showMassPct")}</span>
              </button>
            )}

            {hasOver1000g && (
              <button
                type="button"
                aria-pressed={preferKg}
                onClick={onTogglePreferKg}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition-colors ${
                  preferKg
                    ? "border-amber-300 bg-amber-50 text-amber-950"
                    : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-100"
                }`}
              >
                <span>{preferKg ? t("unitKg") : t("unitGKg")}</span>
              </button>
            )}

            {percentageBaseMode === "total_flour" && (
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs text-zinc-600">
                <Droplets className="h-3.5 w-3.5 text-sky-700" />
                <span>{t("hydrationVisibilityLabel")}</span>
                <select
                  aria-label={t("hydrationVisibilityAria")}
                  value={showHydrationMode}
                  onChange={(e) =>
                    onChangeShowHydrationMode(
                      e.target.value as DraftShowHydrationMode
                    )
                  }
                  className="bg-transparent font-medium text-zinc-900 focus:outline-none"
                >
                  <option value="auto">{t("hydrationAuto")}</option>
                  <option value="show">{t("hydrationShow")}</option>
                  <option value="hide">{t("hydrationHide")}</option>
                </select>
              </label>
            )}
          </div>
        </div>

        {/* Single Accordion Panel: Sections OR Scale OR Pricing */}
        {activeToolPanel === "sections" && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-stone-200 bg-white p-3">
            <span className="text-xs font-semibold text-zinc-800">
              {t("newSectionLabel")}
            </span>
            {suggestedGroupNames.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleCreateGroup(preset)}
                className="rounded-md border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-medium text-zinc-800 hover:bg-stone-100"
              >
                + {preset}
              </button>
            ))}
            <div className="flex min-w-[200px] flex-1 items-center gap-1.5">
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
                placeholder={t("customSectionPlaceholder")}
                className="min-w-0 flex-1 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none"
              />
              <button
                type="button"
                disabled={newGroupName.trim().length === 0}
                onClick={() => handleCreateGroup(newGroupName)}
                className="rounded-md bg-zinc-900 px-3 py-1 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-40"
              >
                {t("createSection")}
              </button>
            </div>
          </div>
        )}

        {activeToolPanel === "scale" && (
          <div className="space-y-2 rounded-lg border border-stone-200 bg-white px-3.5 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs text-zinc-600">
                  <span>{t("multiplierLabel")}</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={multiplierInput}
                    aria-invalid={scaleError?.field === "multiplier"}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setMultiplierInput(raw);
                      const trimmed = raw.trim();
                      if (trimmed === "") {
                        setScaleError({
                          field: "multiplier",
                          message: t("errMultiplierEmpty"),
                        });
                        return;
                      }
                      const parsed = parseLocaleNumber(trimmed, intlLocale);
                      if (
                        parsed === null ||
                        !Number.isFinite(parsed) ||
                        parsed <= 0
                      ) {
                        setScaleError({
                          field: "multiplier",
                          message: t("errMultiplierInvalid"),
                        });
                        return;
                      }
                      setScaleError(null);
                      onMultiplierChange(parsed);
                    }}
                    className={`w-16 rounded border px-2 py-1 font-mono text-base font-semibold text-zinc-900 tabular-nums focus:outline-none sm:text-xs ${
                      scaleError?.field === "multiplier"
                        ? "border-rose-400 bg-rose-50/40 focus:border-rose-500"
                        : "border-stone-200 focus:border-amber-600"
                    }`}
                  />
                </label>

                <label className="flex items-center gap-1.5 text-xs text-zinc-600">
                  <span>{t("targetWeightLabel")}</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={String(Math.round(scaledSummary.scaledTotalWeightGrams))}
                    value={previewTargetWeight}
                    aria-invalid={scaleError?.field === "weight"}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const trimmed = raw.trim();
                      if (trimmed === "") {
                        setScaleError(null);
                      } else {
                        const parsed = parseLocaleNumber(trimmed, intlLocale);
                        if (
                          parsed === null ||
                          !Number.isFinite(parsed) ||
                          parsed <= 0
                        ) {
                          setScaleError({
                            field: "weight",
                            message: t("errTargetWeightInvalid"),
                          });
                        } else {
                          setScaleError(null);
                        }
                      }
                      onTargetWeightChange(raw);
                    }}
                    className={`w-24 rounded border px-2 py-1 font-mono text-base font-semibold text-zinc-900 tabular-nums placeholder:text-zinc-400 focus:outline-none sm:text-xs ${
                      scaleError?.field === "weight"
                        ? "border-rose-400 bg-rose-50/40 focus:border-rose-500"
                        : "border-stone-200 focus:border-amber-600"
                    }`}
                  />
                </label>
              </div>

              {(isPreviewScaled || scaleError !== null) && (
                <button
                  type="button"
                  onClick={() => {
                    setScaleError(null);
                    setMultiplierInput("1");
                    onResetPreviewScale();
                  }}
                  className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  {t("resetScale")}
                </button>
              )}
            </div>

            {scaleError && (
              <div
                role="alert"
                className="flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-800"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                <span>{scaleError.message}</span>
              </div>
            )}
          </div>
        )}

        {activeToolPanel === "pricing" &&
          (isPro ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-3.5 py-2 text-xs text-zinc-600">
              <span>
                {t("pricesInLabel")}{" "}
                <strong className="font-mono text-zinc-800">
                  {currencyCode} ({currencySymbol})
                </strong>
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/insumos"
                  className="font-medium text-amber-800 underline decoration-amber-400 underline-offset-2 hover:text-amber-900"
                >
                  {t("myIngredientsLink", { count: catalogItems.length })}
                </Link>
                <Link
                  href="/conta"
                  className="font-medium text-zinc-600 underline decoration-stone-300 underline-offset-2 hover:text-zinc-900"
                >
                  {t("changeCurrencyLink")}
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
              <span>
                {t.rich("proCostBanner", {
                  strong: (chunks) => <strong>{chunks}</strong>,
                })}
              </span>
              <Link
                href="/planos"
                className="font-semibold text-amber-900 underline hover:text-amber-700"
              >
                {t("seePlansLink")}
              </Link>
            </div>
          ))}
      </div>

      {showBaseColumn && !baseSummary.hasValidBase && (
        <div className="border-b border-rose-200 bg-rose-50/80 px-4 py-2.5 text-xs font-medium text-rose-800 sm:px-5">
          {percentageBaseMode === "custom_base"
            ? t.rich("missingCustomBaseError", {
                strong: (chunks) => <strong>{chunks}</strong>,
              })
            : t.rich("missingFlourBaseError", {
                strong: (chunks) => <strong>{chunks}</strong>,
              })}
        </div>
      )}

      {isPreviewScaled && (
        <div className="border-b border-amber-200 bg-amber-50/75 px-4 py-2 text-xs text-amber-900 sm:px-5">
          {t("tempScaleBannerPrefix")}{" "}
          <strong className="font-mono">
            {fmtMultiplier(previewScaleFactor)}
          </strong>{" "}
          ({formatW(scaledSummary.scaledTotalWeightGrams)}
          {canShowCosts && scaledSummary.hasPricing && (
            <>
              {" · "}
              <strong className="font-mono">
                {fmtCurrency(scaledSummary.scaledTotalCost)}
              </strong>
            </>
          )}
          ).{" "}
          {t.rich("tempScaleBannerSuffix", {
            strong: (chunks) => <strong>{chunks}</strong>,
          })}
        </div>
      )}

      {/* Sticky Compact Summary Strip (clickable cards for audit) */}
      {baseSummary.shouldShowHydration && (
        <div className="sticky top-0 z-20 border-b border-sky-200/80 bg-sky-50/95 px-4 py-2.5 backdrop-blur-sm sm:px-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button
              type="button"
              onClick={() =>
                setActiveAuditCard((prev) =>
                  prev === "totalHydration" ? null : "totalHydration"
                )
              }
              aria-expanded={activeAuditCard === "totalHydration"}
              className={`rounded-lg border px-3 py-1.5 text-left transition-colors ${
                activeAuditCard === "totalHydration"
                  ? "border-sky-400 bg-white ring-1 ring-sky-300"
                  : "border-sky-200 bg-white/90 hover:border-sky-300"
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-sky-900">
                <span>
                  {baseSummary.hasPreferment
                    ? t("stripTotalHydration")
                    : t("stripHydration")}
                </span>
                {activeAuditCard === "totalHydration" ? (
                  <ChevronUp className="h-3 w-3 shrink-0" />
                ) : (
                  <ChevronDown className="h-3 w-3 shrink-0" />
                )}
              </div>
              <div className="font-mono text-sm font-bold text-sky-950 tabular-nums sm:text-base">
                {fmtPct(baseSummary.totalHydrationPct)}
              </div>
            </button>

            {baseSummary.hasPreferment && (
              <button
                type="button"
                onClick={() =>
                  setActiveAuditCard((prev) =>
                    prev === "finalHydration" ? null : "finalHydration"
                  )
                }
                aria-expanded={activeAuditCard === "finalHydration"}
                title={t("stripFinalDoughHint")}
                className={`rounded-lg border px-3 py-1.5 text-left transition-colors ${
                  activeAuditCard === "finalHydration"
                    ? "border-sky-400 bg-white ring-1 ring-sky-300"
                    : "border-stone-200 bg-white/90 hover:border-stone-300"
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-zinc-600">
                  <span>{t("stripFinalDough")}</span>
                  {activeAuditCard === "finalHydration" ? (
                    <ChevronUp className="h-3 w-3 shrink-0" />
                  ) : (
                    <ChevronDown className="h-3 w-3 shrink-0" />
                  )}
                </div>
                <div className="font-mono text-sm font-semibold text-zinc-900 tabular-nums sm:text-base">
                  {fmtPct(baseSummary.finalDoughHydrationPct)}
                </div>
                <div className="text-[10px] leading-tight text-zinc-500">
                  {t("stripFinalDoughHint")}
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setActiveAuditCard((prev) => (prev === "flour" ? null : "flour"))
              }
              aria-expanded={activeAuditCard === "flour"}
              className={`rounded-lg border px-3 py-1.5 text-left transition-colors ${
                activeAuditCard === "flour"
                  ? "border-amber-400 bg-white ring-1 ring-amber-300"
                  : "border-stone-200 bg-white/90 hover:border-stone-300"
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-zinc-600">
                <span>{t("stripTotalFlour")}</span>
                {activeAuditCard === "flour" ? (
                  <ChevronUp className="h-3 w-3 shrink-0" />
                ) : (
                  <ChevronDown className="h-3 w-3 shrink-0" />
                )}
              </div>
              <div className="font-mono text-sm font-semibold text-zinc-900 tabular-nums sm:text-base">
                {formatW(
                  isPreviewScaled
                    ? scaledSummary.scaledTotalFlourGrams
                    : baseSummary.totalFlourGrams
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setActiveAuditCard((prev) => (prev === "salt" ? null : "salt"))
              }
              aria-expanded={activeAuditCard === "salt"}
              className={`rounded-lg border px-3 py-1.5 text-left transition-colors ${
                activeAuditCard === "salt"
                  ? "border-amber-400 bg-white ring-1 ring-amber-300"
                  : "border-stone-200 bg-white/90 hover:border-stone-300"
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-zinc-600">
                <span>{t("stripSalt")}</span>
                {activeAuditCard === "salt" ? (
                  <ChevronUp className="h-3 w-3 shrink-0" />
                ) : (
                  <ChevronDown className="h-3 w-3 shrink-0" />
                )}
              </div>
              <div className="font-mono text-sm font-semibold text-zinc-900 tabular-nums sm:text-base">
                {fmtPct(baseSummary.saltTotalFlourPct)}
              </div>
            </button>
          </div>

          {baseSummary.undefinedHydrationItems.length > 0 && (
            <div
              role="status"
              className="mt-2 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div className="min-w-0">
                <p className="font-semibold">{t("partialHydrationTitle")}</p>
                <p className="mt-0.5 text-amber-900/90">
                  {t("partialHydrationDesc", {
                    items: baseSummary.undefinedHydrationItems
                      .map((item) => item.name)
                      .join(", "),
                  })}
                </p>
              </div>
            </div>
          )}

          {renderAuditDrawer()}
        </div>
      )}

      {isPro && catalogItems.length > 0 && (
        <datalist id="fornolab-catalog-ingredients">
          {catalogItems.map((item) => (
            <option key={item.name} value={item.name} />
          ))}
        </datalist>
      )}

      {/* Stacked Card View (Mobile & Tablet) */}
      <div className={useWideDesktopBreakpoint ? "xl:hidden" : "md:hidden"}>
        {hasGroups ? (
          <div className="divide-y divide-stone-200">
            {sectionBuckets.map((bucket, sectionIndex) => (
              <div key={bucket.id}>
                <div className="border-b border-stone-200 bg-stone-100/90 px-3.5 py-2.5">
                  {renderGroupHeaderContent(bucket.section, sectionIndex)}
                </div>
                {bucket.items.length === 0 ? (
                  <div className="bg-stone-50/50 px-3.5 py-3 text-xs text-zinc-500">
                    {t("emptySectionMobile")}
                  </div>
                ) : (
                  <div className="divide-y divide-stone-200">
                    {bucket.items.map(({ row, index }, posInSection) =>
                      renderCardRow(
                        row,
                        index,
                        bucket.section,
                        posInSection,
                        bucket.items.length
                      )
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="divide-y divide-stone-200">
            {rows.map((row, index) =>
              renderCardRow(row, index, null, index, rows.length)
            )}
          </div>
        )}

        {/* Card Footer: Add Button + Summary */}
        <div className="space-y-3 rounded-b-xl border-t border-stone-200 bg-stone-50/90 p-3.5 text-xs">
          <button
            type="button"
            onClick={() => onAddRow()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 shadow-sm hover:bg-stone-50"
          >
            <Plus className="h-4 w-4" />
            {t("addIngredient")}
          </button>

          <div className="grid grid-cols-2 gap-2 rounded-lg border border-stone-200 bg-white p-3">
            <div>
              <div className="text-[11px] text-zinc-500">{t("totalWeight")}</div>
              <div className="font-mono text-sm font-bold text-zinc-900 tabular-nums">
                {formatW(baseSummary.totalWeightGrams)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-zinc-500">{baseLabel}</div>
              <div className="font-mono text-sm font-semibold text-zinc-800 tabular-nums">
                {formatW(baseSummary.baseWeightGrams)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500">{t("baseStatus")}</div>
              <div className="font-mono font-semibold text-amber-800">
                {baseSummary.hasValidBase ? t("baseValid") : t("baseMissing")}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-zinc-500">{t("totalPct")}</div>
              <div className="font-mono font-semibold text-zinc-700 tabular-nums">
                {baseSummary.hasValidBase && baseSummary.baseWeightGrams > 0
                  ? fmtPct(
                      (baseSummary.totalWeightGrams /
                        baseSummary.baseWeightGrams) *
                        100
                    )
                  : "—"}
              </div>
            </div>
            {canShowCosts && baseSummary.hasPricing && (
              <>
                <div className="border-t border-stone-100 pt-2">
                  <div className="text-[11px] text-zinc-500">
                    {t("totalCost")}
                    {!baseSummary.hasCompletePricing ? t("partialParen") : ""}
                  </div>
                  <div className="font-mono text-sm font-bold text-zinc-900 tabular-nums">
                    {fmtCurrency(baseSummary.totalCost)}
                  </div>
                </div>
                <div className="border-t border-stone-100 pt-2 text-right">
                  <div className="text-[11px] text-zinc-500">
                    {t("costPerUnit")}
                  </div>
                  <div className="font-mono text-sm font-semibold text-zinc-800 tabular-nums">
                    {fmtCurrency(baseCostPerUnit)}
                  </div>
                </div>
              </>
            )}
            {isPreviewScaled && (
              <div className="col-span-2 flex items-center justify-between border-t border-stone-100 pt-2 text-amber-900">
                <span>
                  {t("totalInScale", {
                    mult: fmtMultiplier(previewScaleFactor),
                  })}
                </span>
                <span className="font-mono font-bold tabular-nums">
                  {formatW(scaledSummary.scaledTotalWeightGrams)}
                  {canShowCosts && scaledSummary.hasPricing && (
                    <> · {fmtCurrency(scaledSummary.scaledTotalCost)}</>
                  )}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Desktop Table View */}
      <div
        className={`hidden overflow-x-auto rounded-b-xl ${
          useWideDesktopBreakpoint ? "xl:block" : "md:block"
        }`}
      >
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50/50 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
              <th className="w-14 px-3 py-2.5 text-center">{t("colOrder")}</th>
              <th className="min-w-[240px] px-3 py-2.5">{t("colIngredient")}</th>
              <th className="w-32 px-3 py-2.5 text-right">{t("colWeight")}</th>
              {showScaleColumn && (
                <th className="w-28 px-3 py-2.5 text-right text-amber-800">
                  {t("colScale", { mult: fmtMultiplier(previewScaleFactor) })}
                </th>
              )}
              {showBaseColumn && (
                <th className="w-24 px-3 py-2.5 text-center">{t("colBase")}</th>
              )}
              <th className="w-24 px-3 py-2.5 text-right">{primaryPctLabel}</th>
              {showDualMassColumn && (
                <th className="w-24 px-3 py-2.5 text-right">{t("colMassPct")}</th>
              )}
              {canShowCosts && (
                <>
                  <th className="w-32 px-3 py-2.5 text-right">
                    {t("colPricePerKg", { symbol: currencySymbol })}
                  </th>
                  <th className="w-24 px-3 py-2.5 text-right">{t("colCost")}</th>
                </>
              )}
              <th className="w-12 px-3 py-2.5 text-center">
                <span className="sr-only">{t("removeLabel")}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {hasGroups
              ? sectionBuckets.map((bucket, sectionIndex) => (
                  <Fragment key={bucket.id}>
                    <tr
                      onDragOver={(e) => {
                        if (draggedRowId) e.preventDefault();
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggedRowId) {
                          onReorderRow(
                            draggedRowId,
                            null,
                            bucket.section ? bucket.section.id : null
                          );
                        }
                        setDraggedRowId(null);
                      }}
                      className="border-t border-stone-200 bg-stone-100/90"
                    >
                      <td colSpan={desktopColCount} className="px-3.5 py-2">
                        {renderGroupHeaderContent(bucket.section, sectionIndex)}
                      </td>
                    </tr>
                    {bucket.items.length === 0 ? (
                      <tr className="bg-stone-50/40">
                        <td
                          colSpan={desktopColCount}
                          className="px-4 py-3 text-xs text-zinc-500"
                        >
                          {t("emptySectionDesktop")}
                        </td>
                      </tr>
                    ) : (
                      bucket.items.map(({ row, index }, posInSection) =>
                        renderDesktopRow(
                          row,
                          index,
                          bucket.section,
                          posInSection,
                          bucket.items.length
                        )
                      )
                    )}
                  </Fragment>
                ))
              : rows.map((row, index) =>
                  renderDesktopRow(row, index, null, index, rows.length)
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
                  {t("addIngredient")}
                </button>
              </td>
              <td className="px-3 py-3 text-right font-mono font-bold text-zinc-900 tabular-nums">
                <div>{t("totalPrefix", { weight: formatW(baseSummary.totalWeightGrams) })}</div>
                <div className="text-[11px] font-normal text-zinc-500">
                  {baseLabel}: {formatW(baseSummary.baseWeightGrams)}
                </div>
              </td>
              {showScaleColumn && (
                <td className="px-3 py-3 text-right font-mono font-bold text-amber-900 tabular-nums">
                  {formatW(scaledSummary.scaledTotalWeightGrams)}
                </td>
              )}
              {showBaseColumn && (
                <td className="px-3 py-3 text-center font-mono font-semibold text-amber-800">
                  {baseSummary.hasValidBase ? t("baseValid") : t("baseMissing")}
                </td>
              )}
              <td className="px-3 py-3 text-right font-mono text-zinc-600 tabular-nums">
                {baseSummary.hasValidBase && baseSummary.baseWeightGrams > 0
                  ? fmtPct(
                      (baseSummary.totalWeightGrams /
                        baseSummary.baseWeightGrams) *
                        100
                    )
                  : "—"}
              </td>
              {showDualMassColumn && (
                <td className="px-3 py-3 text-right font-mono text-zinc-500 tabular-nums">
                  {baseSummary.totalWeightGrams > 0 ? fmtPct(100) : "—"}
                </td>
              )}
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
                        {fmtCurrency(
                          isPreviewScaled
                            ? scaledSummary.scaledTotalCost
                            : baseSummary.totalCost
                        )}
                      </div>
                      {baseCostPerUnit !== null && (
                        <div className="text-[11px] font-normal text-zinc-500">
                          {t("perUnitSuffix", {
                            price: fmtCurrency(baseCostPerUnit),
                          })}
                        </div>
                      )}
                      {!baseSummary.hasCompletePricing && (
                        <div className="text-[10px] font-normal text-amber-700">
                          {t("partialCount", {
                            priced: baseSummary.pricedIngredientsCount,
                            total: baseSummary.ingredients.length,
                          })}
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
