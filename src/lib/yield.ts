import { parseLocaleNumber } from "./locale-format";

export const YIELD_UNITS_MAX = 100_000;
export const YIELD_UNIT_WEIGHT_MAX_GRAMS = 100_000;
export const YIELD_PAN_SIZE_MAX_LENGTH = 80;

export interface UpdateRecipeYieldPayload {
  versionNumber?: number | null;
  yieldUnits?: number | string | null;
  yieldUnitWeightGrams?: number | string | null;
  yieldPanSize?: string | null;
}

export interface NormalizedRecipeYieldData {
  yieldUnits: number | null;
  yieldUnitWeightGrams: number | null;
  yieldPanSize: string | null;
}

function parseRawOptionalNumber(
  raw: number | string | null | undefined,
  locale: "pt" | "en"
): { ok: true; value: number | null } | { ok: false } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: null };
  }
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return { ok: false };
    return { ok: true, value: raw };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  const parsed = parseLocaleNumber(trimmed, locale === "en" ? "en-US" : "pt-BR");
  if (parsed === null || !Number.isFinite(parsed)) {
    return { ok: false };
  }
  return { ok: true, value: parsed };
}

export function validateRecipeYieldPayload(
  payload: UpdateRecipeYieldPayload,
  locale: "pt" | "en" = "pt"
):
  | { ok: true; data: NormalizedRecipeYieldData }
  | { ok: false; error: string } {
  const isEn = locale === "en";

  const unitsParsed = parseRawOptionalNumber(payload.yieldUnits, locale);
  if (!unitsParsed.ok) {
    return {
      ok: false,
      error: isEn
        ? "Enter a valid number of units."
        : "Informe uma quantidade de unidades válida.",
    };
  }

  let yieldUnits: number | null = null;
  if (unitsParsed.value !== null) {
    if (
      !Number.isInteger(unitsParsed.value) ||
      unitsParsed.value < 1 ||
      unitsParsed.value > YIELD_UNITS_MAX
    ) {
      return {
        ok: false,
        error: isEn
          ? `Units must be a whole number between 1 and ${YIELD_UNITS_MAX}.`
          : `As unidades devem ser um número inteiro entre 1 e ${YIELD_UNITS_MAX}.`,
      };
    }
    yieldUnits = unitsParsed.value;
  }

  const weightParsed = parseRawOptionalNumber(
    payload.yieldUnitWeightGrams,
    locale
  );
  if (!weightParsed.ok) {
    return {
      ok: false,
      error: isEn
        ? "Enter a valid weight per unit (g)."
        : "Informe um peso por unidade (g) válido.",
    };
  }

  let yieldUnitWeightGrams: number | null = null;
  if (weightParsed.value !== null) {
    if (
      weightParsed.value <= 0 ||
      weightParsed.value > YIELD_UNIT_WEIGHT_MAX_GRAMS
    ) {
      return {
        ok: false,
        error: isEn
          ? `Weight per unit must be greater than 0 g and at most ${YIELD_UNIT_WEIGHT_MAX_GRAMS} g.`
          : `O peso por unidade deve ser maior que 0 g e no máximo ${YIELD_UNIT_WEIGHT_MAX_GRAMS} g.`,
      };
    }
    yieldUnitWeightGrams = Math.round(weightParsed.value * 100) / 100;
  }

  const rawPan = typeof payload.yieldPanSize === "string" ? payload.yieldPanSize : "";
  const cleanPan = rawPan.trim().replace(/\s+/g, " ") || null;
  if (cleanPan && cleanPan.length > YIELD_PAN_SIZE_MAX_LENGTH) {
    return {
      ok: false,
      error: isEn
        ? `Pan size must be at most ${YIELD_PAN_SIZE_MAX_LENGTH} characters.`
        : `A forma/tamanho deve ter no máximo ${YIELD_PAN_SIZE_MAX_LENGTH} caracteres.`,
    };
  }

  return {
    ok: true,
    data: {
      yieldUnits,
      yieldUnitWeightGrams,
      yieldPanSize: cleanPan,
    },
  };
}
