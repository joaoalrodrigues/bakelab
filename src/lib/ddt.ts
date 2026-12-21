export type DdtFrictionPresetId = "hand" | "planetary" | "spiral" | "custom";

export interface DdtFrictionPreset {
  id: DdtFrictionPresetId;
  frictionFactorC: number | null;
}

export const DDT_FRICTION_PRESETS: readonly DdtFrictionPreset[] = [
  { id: "hand", frictionFactorC: 2 },
  { id: "planetary", frictionFactorC: 8 },
  { id: "spiral", frictionFactorC: 12 },
  { id: "custom", frictionFactorC: null },
] as const;

export const DEFAULT_DDT_TARGET_C = 25;
export const DEFAULT_DDT_AMBIENT_C = 22;
export const DEFAULT_DDT_FLOUR_C = 21;
export const DEFAULT_DDT_PREFERMENT_C = 22;
export const DEFAULT_DDT_FRICTION_C = 8;

export const DDT_ICE_WARNING_THRESHOLD_C = 4;
export const DDT_HOT_YEAST_WARNING_THRESHOLD_C = 45;

export type DdtWarningLevel =
  | "ice_recommended"
  | "too_hot_for_yeast"
  | "normal";

export interface DdtCalculationInput {
  targetDdtC: number;
  ambientTempC: number;
  flourTempC: number;
  frictionFactorC: number;
  hasPreferment?: boolean;
  prefermentTempC?: number | null;
}

export interface DdtCalculationResult {
  waterTempC: number;
  rawWaterTempC: number;
  multiplier: 3 | 4;
  usesPreferment: boolean;
  warning: DdtWarningLevel;
}

function roundOneDecimal(value: number): number {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function classifyDdtWaterTempWarning(
  waterTempC: number
): DdtWarningLevel {
  if (waterTempC < DDT_ICE_WARNING_THRESHOLD_C) {
    return "ice_recommended";
  }
  if (waterTempC > DDT_HOT_YEAST_WARNING_THRESHOLD_C) {
    return "too_hot_for_yeast";
  }
  return "normal";
}

/**
 * Computes the target water temperature (°C) to achieve the Desired Dough Temperature (DDT).
 *
 * - With preferment:    4 * DDT - ambient - flour - preferment - friction
 * - Without preferment: 3 * DDT - ambient - flour - friction
 */
export function computeDdtWaterTemp(
  input: DdtCalculationInput
): DdtCalculationResult {
  const {
    targetDdtC,
    ambientTempC,
    flourTempC,
    frictionFactorC,
    hasPreferment = false,
    prefermentTempC,
  } = input;

  if (
    !Number.isFinite(targetDdtC) ||
    !Number.isFinite(ambientTempC) ||
    !Number.isFinite(flourTempC) ||
    !Number.isFinite(frictionFactorC)
  ) {
    throw new RangeError("All DDT temperature inputs must be finite numbers.");
  }

  const usesPreferment =
    Boolean(hasPreferment) &&
    typeof prefermentTempC === "number" &&
    Number.isFinite(prefermentTempC);

  const multiplier: 3 | 4 = usesPreferment ? 4 : 3;
  const rawWaterTempC = usesPreferment
    ? 4 * targetDdtC -
      ambientTempC -
      flourTempC -
      (prefermentTempC as number) -
      frictionFactorC
    : 3 * targetDdtC - ambientTempC - flourTempC - frictionFactorC;

  const waterTempC = roundOneDecimal(rawWaterTempC);
  const warning = classifyDdtWaterTempWarning(waterTempC);

  return {
    waterTempC,
    rawWaterTempC,
    multiplier,
    usesPreferment,
    warning,
  };
}

export interface PrefermentDetectableVersion {
  prefermentGroups?: readonly string[] | null;
  ingredients?: ReadonlyArray<{
    ingredientType?: string | null;
    groupName?: string | null;
    name?: string | null;
  }> | null;
}

const PREFERMENT_KEYWORDS = [
  "levain",
  "poolish",
  "biga",
  "esponja",
  "sponge",
  "fermento natural",
  "pré-fermento",
  "pre-fermento",
  "preferment",
  "starter",
  "sourdough",
  "masa madre",
];

/**
 * Auto-detects whether a recipe version uses a preferment (levain, poolish, biga, etc.)
 * based on explicit prefermentGroups, ingredientType === "preferment", or group/ingredient names.
 */
export function detectFormulaHasPreferment(
  version?: PrefermentDetectableVersion | null
): boolean {
  if (!version) return false;
  if (version.prefermentGroups && version.prefermentGroups.length > 0) {
    return true;
  }
  const ingredients = version.ingredients ?? [];
  for (const ing of ingredients) {
    if (ing.ingredientType?.trim().toLowerCase() === "preferment") {
      return true;
    }
    const groupLower = ing.groupName?.trim().toLowerCase() ?? "";
    const nameLower = ing.name?.trim().toLowerCase() ?? "";
    if (
      PREFERMENT_KEYWORDS.some(
        (kw) => groupLower.includes(kw) || nameLower.includes(kw)
      )
    ) {
      return true;
    }
  }
  return false;
}
