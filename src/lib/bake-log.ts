import { BAKE_OUTCOMES, type BakeOutcome } from "./constants";
import { validateImageInput } from "./media";

export interface BakeLogEntry {
  id: string;
  authorId: string | null;
  authorName: string | null;
  authorUsername: string | null;
  versionId: string | null;
  versionNumber: number;
  outcome: string;
  ovenTempC: number | null;
  bakeTimeMinutes: number | null;
  fermentationTime: string | null;
  ambientTempC: number | null;
  doughTempC: number | null;
  scaleUsed: string | null;
  photoUrl: string | null;
  notes: string;
  bakedAt: string;
}

export interface RecipeCommentEntry {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatarUrl: string | null;
  body: string;
  createdAt: string;
}

export interface AddBakeLogPayload {
  versionId?: string | null;
  versionNumber: number;
  outcome: string;
  ovenTempC?: number | string | null;
  bakeTimeMinutes?: number | string | null;
  fermentationTime?: string | null;
  ambientTempC?: number | string | null;
  doughTempC?: number | string | null;
  scaleUsed?: string | null;
  photoUrl?: string | null;
  notes?: string | null;
}

export interface NormalizedBakeLogData {
  versionId: string | null;
  versionNumber: number;
  outcome: BakeOutcome;
  ovenTempC: number | null;
  bakeTimeMinutes: number | null;
  fermentationTime: string | null;
  ambientTempC: number | null;
  doughTempC: number | null;
  scaleUsed: string | null;
  photoUrl: string | null;
  notes: string;
}

export const BAKE_PHOTO_MAX_DATA_URL_LENGTH = 700_000;
export const BAKE_PHOTO_MAX_URL_LENGTH = 1000;
export const BAKE_NOTES_MAX_LENGTH = 2000;
export const BAKE_FERMENTATION_MAX_LENGTH = 80;
export const BAKE_SCALE_MAX_LENGTH = 40;
export const COMMENT_MAX_LENGTH = 2000;

export const SCALE_PRESETS = ["0.5x", "1x", "1.5x", "2x", "3x"] as const;

const VALID_OUTCOMES = new Set<string>(BAKE_OUTCOMES.map((item) => item.value));

export function canWriteBakeLog(
  recipe: { authorId: string | null },
  userId?: string | null
): boolean {
  return Boolean(userId && recipe.authorId && recipe.authorId === userId);
}

export function canDeleteBakeLog(
  log: { authorId: string | null; recipeAuthorId: string | null },
  userId?: string | null
): boolean {
  if (!userId) return false;
  return Boolean(
    (log.recipeAuthorId && log.recipeAuthorId === userId) ||
      (log.authorId && log.authorId === userId)
  );
}

export function canWriteRecipeComment(
  recipe: { isPublic: boolean; authorId: string | null },
  userId?: string | null
): boolean {
  if (!userId) return false;
  return Boolean(
    recipe.isPublic || (recipe.authorId && recipe.authorId === userId)
  );
}

export function canDeleteRecipeComment(
  comment: { authorId: string; recipeAuthorId: string | null },
  userId?: string | null
): boolean {
  if (!userId) return false;
  return Boolean(
    comment.authorId === userId ||
      (comment.recipeAuthorId && comment.recipeAuthorId === userId)
  );
}

function parseOptionalNumber(
  raw: number | string | null | undefined,
  fieldLabel: string,
  min: number,
  max: number,
  integerOnly = false
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: null };
  }

  if (typeof raw === "string") {
    const trimmed = raw.trim().replace(",", ".");
    if (!trimmed) {
      return { ok: true, value: null };
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      return { ok: false, error: `${fieldLabel} inválido.` };
    }
    return validateNumberRange(parsed, fieldLabel, min, max, integerOnly);
  }

  if (!Number.isFinite(raw)) {
    return { ok: false, error: `${fieldLabel} inválido.` };
  }
  return validateNumberRange(raw, fieldLabel, min, max, integerOnly);
}

function validateNumberRange(
  value: number,
  fieldLabel: string,
  min: number,
  max: number,
  integerOnly: boolean
): { ok: true; value: number } | { ok: false; error: string } {
  if (value < min || value > max) {
    return {
      ok: false,
      error: `${fieldLabel} deve estar entre ${min} e ${max}.`,
    };
  }
  if (integerOnly && !Number.isInteger(value)) {
    return {
      ok: false,
      error: `${fieldLabel} deve ser um número inteiro.`,
    };
  }
  return { ok: true, value: Math.round(value * 10) / 10 };
}

export function normalizeScaleInput(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? "").trim().replace(/\s+/g, " ");
  if (!trimmed) return null;

  const numericMatch = /^(\d+(?:[.,]\d+)?)$/.exec(trimmed);
  if (numericMatch) {
    const normalizedNum = numericMatch[1].replace(",", ".");
    return `${normalizedNum}x`;
  }
  return trimmed;
}

export function validateBakeLogPayload(
  payload: AddBakeLogPayload
): { ok: true; data: NormalizedBakeLogData } | { ok: false; error: string } {
  if (
    !Number.isInteger(payload.versionNumber) ||
    payload.versionNumber < 1
  ) {
    return { ok: false, error: "Selecione uma versão válida da fórmula." };
  }

  const outcome = (payload.outcome ?? "").trim();
  if (!VALID_OUTCOMES.has(outcome)) {
    return {
      ok: false,
      error: "Selecione como foi o resultado da fornada.",
    };
  }

  const ovenTemp = parseOptionalNumber(
    payload.ovenTempC,
    "Temperatura do forno",
    40,
    550
  );
  if (!ovenTemp.ok) return ovenTemp;

  const bakeTime = parseOptionalNumber(
    payload.bakeTimeMinutes,
    "Tempo de forno",
    1,
    1440,
    true
  );
  if (!bakeTime.ok) return bakeTime;

  const ambientTemp = parseOptionalNumber(
    payload.ambientTempC,
    "Temperatura ambiente",
    -10,
    55
  );
  if (!ambientTemp.ok) return ambientTemp;

  const doughTemp = parseOptionalNumber(
    payload.doughTempC,
    "Temperatura da massa",
    -5,
    60
  );
  if (!doughTemp.ok) return doughTemp;

  const cleanFermentation =
    (payload.fermentationTime ?? "").trim().replace(/\s+/g, " ") || null;
  if (
    cleanFermentation &&
    cleanFermentation.length > BAKE_FERMENTATION_MAX_LENGTH
  ) {
    return {
      ok: false,
      error: `Tempo de fermentação deve ter no máximo ${BAKE_FERMENTATION_MAX_LENGTH} caracteres.`,
    };
  }

  const cleanScale = normalizeScaleInput(payload.scaleUsed);
  if (cleanScale && cleanScale.length > BAKE_SCALE_MAX_LENGTH) {
    return {
      ok: false,
      error: `Escala usada deve ter no máximo ${BAKE_SCALE_MAX_LENGTH} caracteres.`,
    };
  }

  const photoCheck = validateImageInput(payload.photoUrl, {
    maxDataUrlLength: BAKE_PHOTO_MAX_DATA_URL_LENGTH,
    maxHttpUrlLength: BAKE_PHOTO_MAX_URL_LENGTH,
    label: "da foto",
  });
  if (!photoCheck.valid) {
    return { ok: false, error: photoCheck.error ?? "Foto inválida." };
  }

  const cleanNotes = (payload.notes ?? "").trim();
  if (cleanNotes.length > BAKE_NOTES_MAX_LENGTH) {
    return {
      ok: false,
      error: `As observações devem ter no máximo ${BAKE_NOTES_MAX_LENGTH} caracteres.`,
    };
  }

  const hasAnyContent =
    cleanNotes.length >= 2 ||
    ovenTemp.value !== null ||
    bakeTime.value !== null ||
    cleanFermentation !== null ||
    ambientTemp.value !== null ||
    doughTemp.value !== null ||
    cleanScale !== null ||
    photoCheck.value !== null;

  if (!hasAnyContent) {
    return {
      ok: false,
      error:
        "Preencha uma observação ou ao menos um dado técnico/foto da fornada.",
    };
  }

  return {
    ok: true,
    data: {
      versionId: payload.versionId?.trim() || null,
      versionNumber: payload.versionNumber,
      outcome: outcome as BakeOutcome,
      ovenTempC: ovenTemp.value,
      bakeTimeMinutes: bakeTime.value,
      fermentationTime: cleanFermentation,
      ambientTempC: ambientTemp.value,
      doughTempC: doughTemp.value,
      scaleUsed: cleanScale,
      photoUrl: photoCheck.value,
      notes: cleanNotes,
    },
  };
}

export function validateRecipeCommentBody(
  rawBody: string | null | undefined
): { ok: true; body: string } | { ok: false; error: string } {
  const cleanBody = (rawBody ?? "").trim();
  if (cleanBody.length < 2) {
    return {
      ok: false,
      error: "Escreva um comentário com pelo menos 2 caracteres.",
    };
  }
  if (cleanBody.length > COMMENT_MAX_LENGTH) {
    return {
      ok: false,
      error: `O comentário deve ter no máximo ${COMMENT_MAX_LENGTH} caracteres.`,
    };
  }
  return { ok: true, body: cleanBody };
}

export function formatTempC(value: number): string {
  const formatted = Number.isInteger(value)
    ? String(value)
    : value.toFixed(1).replace(".", ",");
  return `${formatted}°C`;
}

export function formatBakeMinutes(minutes: number): string {
  return `${minutes} min`;
}
