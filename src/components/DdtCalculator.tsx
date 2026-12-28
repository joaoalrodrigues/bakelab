"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Flame,
  Lock,
  Snowflake,
  Thermometer,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import {
  computeDdtWaterTemp,
  DDT_FRICTION_PRESETS,
  DEFAULT_DDT_AMBIENT_C,
  DEFAULT_DDT_FLOUR_C,
  DEFAULT_DDT_FRICTION_C,
  DEFAULT_DDT_PREFERMENT_C,
  DEFAULT_DDT_TARGET_C,
  detectFormulaHasPreferment,
  type DdtFrictionPresetId,
  type PrefermentDetectableVersion,
} from "@/lib/ddt";
import { formatEditableNumber, parseLocaleNumber } from "@/lib/locale-format";

export interface DdtApplyPayload {
  ambientTempC: number;
  doughTempC: number;
}

export interface DdtCalculatorProps {
  isPro: boolean;
  /** Explicit preferment flag. If omitted, auto-detected from `version`. */
  hasPreferment?: boolean;
  /** Optional recipe version snapshot used to auto-detect preferments. */
  version?: PrefermentDetectableVersion | null;
  /** Optional callback to copy ambient + target dough temp into a bake log form. */
  onApplyToBakeLog?: (payload: DdtApplyPayload) => void;
  /** Initial expanded state when rendered as an inline panel (default: false). */
  defaultOpen?: boolean;
  /** Display mode: collapsible inline panel or modal dialog. */
  mode?: "panel" | "modal";
  /** Controlled open state when mode === "modal". */
  isOpen?: boolean;
  /** Close handler when mode === "modal". */
  onClose?: () => void;
}

interface TempInputFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
}

function TempInputField({
  id,
  label,
  value,
  onChange,
  placeholder,
}: TempInputFieldProps) {
  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-zinc-700"
      >
        {label}
      </label>
      <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 px-3 focus-within:border-amber-600 focus-within:bg-white">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="min-h-[44px] min-w-0 flex-1 bg-transparent py-2 font-mono text-base text-zinc-900 tabular-nums placeholder:text-zinc-400 focus:outline-none sm:min-h-0 sm:text-sm"
        />
        <span className="shrink-0 pl-1.5 font-mono text-xs font-semibold text-zinc-500">
          °C
        </span>
      </div>
    </div>
  );
}

export function DdtCalculator({
  isPro,
  hasPreferment: explicitHasPreferment,
  version,
  onApplyToBakeLog,
  defaultOpen = false,
  mode = "panel",
  isOpen = false,
  onClose,
}: DdtCalculatorProps) {
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("ddt");
  const tCommon = useTranslations("common");

  const autoDetectedPreferment = useMemo(
    () =>
      typeof explicitHasPreferment === "boolean"
        ? explicitHasPreferment
        : detectFormulaHasPreferment(version),
    [explicitHasPreferment, version]
  );

  const [panelOpen, setPanelOpen] = useState(defaultOpen);
  const [hasPreferment, setHasPreferment] = useState<boolean>(
    autoDetectedPreferment
  );
  const [targetDdtStr, setTargetDdtStr] = useState<string>(
    formatEditableNumber(DEFAULT_DDT_TARGET_C, intlLocale)
  );
  const [ambientStr, setAmbientStr] = useState<string>(
    formatEditableNumber(DEFAULT_DDT_AMBIENT_C, intlLocale)
  );
  const [flourStr, setFlourStr] = useState<string>(
    formatEditableNumber(DEFAULT_DDT_FLOUR_C, intlLocale)
  );
  const [prefermentStr, setPrefermentStr] = useState<string>(
    formatEditableNumber(DEFAULT_DDT_PREFERMENT_C, intlLocale)
  );
  const [frictionPreset, setFrictionPreset] =
    useState<DdtFrictionPresetId>("planetary");
  const [frictionStr, setFrictionStr] = useState<string>(
    formatEditableNumber(DEFAULT_DDT_FRICTION_C, intlLocale)
  );
  const [appliedFlash, setAppliedFlash] = useState(false);

  const parsedInputs = useMemo(() => {
    const targetDdtC = parseLocaleNumber(targetDdtStr);
    const ambientTempC = parseLocaleNumber(ambientStr);
    const flourTempC = parseLocaleNumber(flourStr);
    const frictionFactorC = parseLocaleNumber(frictionStr);
    const prefermentTempC = hasPreferment
      ? parseLocaleNumber(prefermentStr)
      : null;

    if (
      targetDdtC === null ||
      ambientTempC === null ||
      flourTempC === null ||
      frictionFactorC === null ||
      (hasPreferment && prefermentTempC === null)
    ) {
      return null;
    }

    return {
      targetDdtC,
      ambientTempC,
      flourTempC,
      frictionFactorC,
      hasPreferment,
      prefermentTempC,
    };
  }, [
    targetDdtStr,
    ambientStr,
    flourStr,
    frictionStr,
    hasPreferment,
    prefermentStr,
  ]);

  const result = useMemo(() => {
    if (!parsedInputs) return null;
    try {
      return computeDdtWaterTemp(parsedInputs);
    } catch {
      return null;
    }
  }, [parsedInputs]);

  const handleSelectPreset = (presetId: DdtFrictionPresetId) => {
    setFrictionPreset(presetId);
    const preset = DDT_FRICTION_PRESETS.find((p) => p.id === presetId);
    if (preset && preset.frictionFactorC !== null) {
      setFrictionStr(formatEditableNumber(preset.frictionFactorC, intlLocale));
    }
  };

  const handleFrictionInputChange = (next: string) => {
    setFrictionStr(next);
    const parsed = parseLocaleNumber(next);
    const matching = DDT_FRICTION_PRESETS.find(
      (p) => p.frictionFactorC !== null && p.frictionFactorC === parsed
    );
    setFrictionPreset(matching ? matching.id : "custom");
  };

  const handleApply = () => {
    if (!onApplyToBakeLog || !parsedInputs) return;
    onApplyToBakeLog({
      ambientTempC: parsedInputs.ambientTempC,
      doughTempC: parsedInputs.targetDdtC,
    });
    setAppliedFlash(true);
    window.setTimeout(() => setAppliedFlash(false), 2200);
  };

  const formatTempValue = (val: number) =>
    new Intl.NumberFormat(intlLocale, {
      minimumFractionDigits: Number.isInteger(val) ? 0 : 1,
      maximumFractionDigits: 1,
    }).format(val);

  const calculatorBody = !isPro ? (
    <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
      <div className="flex items-start gap-2.5">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-semibold text-amber-950">{t("proGateTitle")}</p>
          <p className="text-xs leading-relaxed text-amber-900/90">
            {t("proGateDesc")}
          </p>
        </div>
      </div>
      <Link
        href="/planos"
        className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 sm:min-h-0 sm:w-auto"
      >
        {t("proGateCta")}
      </Link>
    </div>
  ) : (
    <div className="space-y-4">
      {/* Preferment toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-stone-50/70 px-3 py-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-zinc-800">
            {t("prefermentToggleLabel")}
          </p>
          <p className="text-[11px] text-zinc-500">
            {autoDetectedPreferment
              ? t("prefermentAutoDetected")
              : t("prefermentFormulaHint")}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={hasPreferment}
          onClick={() => setHasPreferment((prev) => !prev)}
          className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors sm:min-h-0 ${
            hasPreferment
              ? "border-amber-600 bg-amber-600 text-white"
              : "border-stone-300 bg-white text-zinc-700 hover:bg-stone-50"
          }`}
        >
          <span>{hasPreferment ? t("factor4x") : t("factor3x")}</span>
        </button>
      </div>

      {/* Temperature Inputs Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TempInputField
          id="ddt-target"
          label={t("targetDdtLabel")}
          value={targetDdtStr}
          onChange={setTargetDdtStr}
          placeholder="25"
        />
        <TempInputField
          id="ddt-ambient"
          label={t("ambientTempLabel")}
          value={ambientStr}
          onChange={setAmbientStr}
          placeholder="22"
        />
        <TempInputField
          id="ddt-flour"
          label={t("flourTempLabel")}
          value={flourStr}
          onChange={setFlourStr}
          placeholder="21"
        />
        {hasPreferment && (
          <TempInputField
            id="ddt-preferment"
            label={t("prefermentTempLabel")}
            value={prefermentStr}
            onChange={setPrefermentStr}
            placeholder="22"
          />
        )}
      </div>

      {/* Friction Factor Presets + Input */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-zinc-700">
          {t("frictionPresetLabel")}
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {DDT_FRICTION_PRESETS.map((preset) => {
            const active = frictionPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center rounded-lg border px-2.5 py-2 text-center transition-colors sm:min-h-0 ${
                  active
                    ? "border-amber-600 bg-amber-50 text-amber-950"
                    : "border-stone-200 bg-white text-zinc-700 hover:bg-stone-50"
                }`}
              >
                <span className="text-xs font-semibold">
                  {t(`preset_${preset.id}`)}
                </span>
                {preset.frictionFactorC !== null && (
                  <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                    +{preset.frictionFactorC}°C
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <TempInputField
          id="ddt-friction"
          label={t("frictionFactorLabel")}
          value={frictionStr}
          onChange={handleFrictionInputChange}
          placeholder="8"
        />
      </div>

      {/* Result Banner */}
      {result ? (
        <div
          className={`rounded-xl border p-4 ${
            result.warning === "ice_recommended"
              ? "border-sky-300 bg-sky-50/80 text-sky-950"
              : result.warning === "too_hot_for_yeast"
                ? "border-rose-300 bg-rose-50/80 text-rose-950"
                : "border-emerald-300 bg-emerald-50/80 text-emerald-950"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
                {t("resultLabel")}
              </p>
              <p className="mt-0.5 font-mono text-3xl font-bold tabular-nums">
                {formatTempValue(result.waterTempC)}°C
              </p>
            </div>
            <span className="rounded-full border border-current/20 bg-white/70 px-2.5 py-1 font-mono text-[11px] font-semibold">
              {result.usesPreferment ? t("formula4Label") : t("formula3Label")}
            </span>
          </div>

          <div className="mt-2.5 flex items-start gap-2 text-xs leading-relaxed">
            {result.warning === "ice_recommended" ? (
              <>
                <Snowflake className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                <span>{t("warningIce")}</span>
              </>
            ) : result.warning === "too_hot_for_yeast" ? (
              <>
                <Flame className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                <span>{t("warningHot")}</span>
              </>
            ) : (
              <>
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>{t("warningNormal")}</span>
              </>
            )}
          </div>

          {onApplyToBakeLog && (
            <div className="mt-3 border-t border-current/15 pt-3">
              <button
                type="button"
                onClick={handleApply}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 sm:min-h-0 sm:w-auto"
              >
                {appliedFlash ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    {t("appliedToBakeLog")}
                  </>
                ) : (
                  <>
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    {t("applyToBakeLog")}
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
          <span>{t("invalidInputs")}</span>
        </div>
      )}
    </div>
  );

  if (mode === "modal") {
    if (!isOpen) return null;
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ddt-modal-title"
        className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/50 p-0 sm:items-center sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        <div className="max-h-[90vh] w-full overflow-y-auto rounded-t-2xl border border-stone-200 bg-white shadow-xl sm:max-w-lg sm:rounded-2xl">
          <div className="sticky top-0 flex items-center justify-between gap-2 border-b border-stone-200 bg-white px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2">
              <Thermometer className="h-4 w-4 shrink-0 text-amber-700" />
              <h2
                id="ddt-modal-title"
                className="truncate text-sm font-bold text-zinc-900"
              >
                {t("title")}
              </h2>
              <span className="shrink-0 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                {tCommon("pro")}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={tCommon("close")}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-stone-100 hover:text-zinc-900 sm:min-h-[36px] sm:min-w-[36px]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="p-4 sm:p-5">{calculatorBody}</div>
        </div>
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setPanelOpen((prev) => !prev)}
        aria-expanded={panelOpen}
        className="flex min-h-[44px] w-full items-center justify-between gap-2 bg-stone-50/80 px-4 py-3 text-left transition-colors hover:bg-stone-100/80"
      >
        <div className="flex min-w-0 items-center gap-2">
          <Thermometer className="h-4 w-4 shrink-0 text-amber-700" />
          <span className="truncate text-sm font-semibold text-zinc-900">
            {t("title")}
          </span>
          <span className="shrink-0 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
            {tCommon("pro")}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {isPro && result && !panelOpen && (
            <span className="hidden rounded-md border border-stone-200 bg-white px-2 py-0.5 font-mono text-xs font-semibold text-zinc-800 tabular-nums sm:inline-block">
              {t("waterShort")}: {formatTempValue(result.waterTempC)}°C
            </span>
          )}
          {panelOpen ? (
            <ChevronUp className="h-4 w-4 text-zinc-500" />
          ) : (
            <ChevronDown className="h-4 w-4 text-zinc-500" />
          )}
        </div>
      </button>

      {panelOpen && (
        <div className="border-t border-stone-200 p-4">{calculatorBody}</div>
      )}
    </section>
  );
}
