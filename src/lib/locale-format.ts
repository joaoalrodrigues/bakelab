import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import { getCurrencyMeta } from "./constants";

/**
 * Returns the decimal separator character (`","` for pt, `"."` for en) for a
 * given app or Intl locale.
 */
export function getDecimalSeparator(locale?: string | null): "," | "." {
  const intl = getIntlLocale(locale);
  const parts = new Intl.NumberFormat(intl).formatToParts(1.1);
  const dec = parts.find((p) => p.type === "decimal")?.value;
  return dec === "," ? "," : ".";
}

/**
 * Returns the group (thousands) separator character for a given locale.
 */
export function getGroupSeparator(locale?: string | null): string {
  const intl = getIntlLocale(locale);
  const parts = new Intl.NumberFormat(intl).formatToParts(1000);
  return parts.find((p) => p.type === "group")?.value ?? (intl.startsWith("pt") ? "." : ",");
}

/**
 * Parses a user-entered numeric string respecting the active locale's decimal
 * and grouping conventions:
 * - In `pt` (`pt-BR`): `"68,5"` -> `68.5`, `"1.250,5"` -> `1250.5`, `"68.5"` -> `68.5`
 * - In `en` (`en-US`): `"68.5"` -> `68.5`, `"1,250.5"` -> `1250.5`, `"1,250"` -> `1250`
 *
 * Returns `null` when empty or not a valid finite number.
 */
export function parseLocaleNumber(
  raw: string | number | null | undefined,
  locale?: string | null
): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }

  let trimmed = raw.trim().replace(/\s+/g, "");
  if (!trimmed) return null;

  const isPt = getDecimalSeparator(locale) === ",";
  const hasComma = trimmed.includes(",");
  const hasDot = trimmed.includes(".");

  if (hasComma && hasDot) {
    // Both separators present: the last one is the decimal separator
    const lastComma = trimmed.lastIndexOf(",");
    const lastDot = trimmed.lastIndexOf(".");
    if (lastComma > lastDot) {
      trimmed = trimmed.replace(/\./g, "").replace(",", ".");
    } else {
      trimmed = trimmed.replace(/,/g, "");
    }
  } else if (hasComma) {
    if (isPt) {
      // In pt-BR, comma is always decimal (unless multiple commas -> invalid)
      const commaCount = (trimmed.match(/,/g) ?? []).length;
      if (commaCount > 1) return null;
      trimmed = trimmed.replace(",", ".");
    } else {
      // In en, comma is thousands separator if formatted like 1,250 or 1,250,000
      if (/^-?\d{1,3}(,\d{3})+$/.test(trimmed)) {
        trimmed = trimmed.replace(/,/g, "");
      } else {
        // Reject ambiguous comma in en? Wait: gracefully allow single comma decimal only if clearly decimal (1 or 2 digits)
        const singleDecimalMatch = /^-?\d+,\d{1,2}$/.test(trimmed);
        if (singleDecimalMatch) {
          trimmed = trimmed.replace(",", ".");
        } else {
          return null;
        }
      }
    }
  } else if (hasDot) {
    if (isPt) {
      // In pt-BR, dot formatted like 1.250 or 1.250.000 is thousands separator;
      // otherwise tolerate dot decimal (e.g. from pasted data or legacy DB string)
      if (/^-?\d{1,3}(\.\d{3})+$/.test(trimmed)) {
        trimmed = trimmed.replace(/\./g, "");
      } else {
        const dotCount = (trimmed.match(/\./g) ?? []).length;
        if (dotCount > 1) return null;
      }
    } else {
      const dotCount = (trimmed.match(/\./g) ?? []).length;
      if (dotCount > 1) return null;
    }
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Formats a stored numeric value as an editable input string using the active
 * locale's decimal separator (without grouping separators so editing is clean).
 */
export function formatEditableNumber(
  value: number | null | undefined,
  locale?: string | null,
  maximumFractionDigits = 2
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  const intl = getIntlLocale(locale);
  return new Intl.NumberFormat(intl, {
    useGrouping: false,
    minimumFractionDigits: 0,
    maximumFractionDigits,
  }).format(value);
}

/**
 * Centralized locale-aware number formatter using `Intl.NumberFormat`.
 */
export function formatLocalizedNumber(
  value: number,
  locale?: string | null,
  options?: {
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
    useGrouping?: boolean;
  }
): string {
  if (!Number.isFinite(value)) return "0";
  const normalized = Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value;
  const intl = getIntlLocale(locale);
  return new Intl.NumberFormat(intl, {
    minimumFractionDigits: options?.minimumFractionDigits ?? 0,
    maximumFractionDigits: options?.maximumFractionDigits ?? 1,
    useGrouping: options?.useGrouping ?? true,
  }).format(normalized);
}

function normalizeCurrencySpacing(formatted: string, code: string): string {
  // Replace non-breaking/narrow spaces with a single regular space so monospace
  // font metrics don't render overly wide gaps (e.g. "R$  0,00").
  const normalized = formatted.replace(/[\u00A0\u202F]+/g, " ").trim();
  // Ensure ISO code prefixes like "SEK42.50" always include a space ("SEK 42.50").
  const prefixRe = new RegExp(`^(${code})(?=\\d)`);
  const withPrefixSpace = normalized.replace(prefixRe, "$1 ");
  // Ensure negative/positive ISO code patterns like "-SEK42.50" also include a space.
  const signedPrefixRe = new RegExp(`^([+-])(${code})(?=\\d)`);
  return withPrefixSpace.replace(signedPrefixRe, "$1$2 ");
}

/**
 * Formats currency using the **route locale** without converting the amount.
 * Single centralized formatter shared across formulas, pricing plans, and UI.
 */
export function formatLocalizedCurrency(
  amount: number | null | undefined,
  currency?: string | null,
  locale?: string | null,
  options?: {
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
  }
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return "—";
  }
  const normalizedAmount =
    Object.is(amount, -0) || Math.abs(amount) < 1e-12 ? 0 : amount;
  const meta = getCurrencyMeta(currency);
  const intl = getIntlLocale(locale);
  const minFrac = options?.minimumFractionDigits ?? 2;
  const maxFrac = options?.maximumFractionDigits ?? 2;
  const formatted = new Intl.NumberFormat(intl, {
    style: "currency",
    currency: meta.code,
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac,
  }).format(normalizedAmount);
  return normalizeCurrencySpacing(formatted, meta.code);
}

/**
 * Formats temperature in Celsius according to the active locale (e.g. `24,5°C`
 * in pt, `24.5°C` in en).
 */
export function formatLocalizedTempC(
  value: number,
  locale?: string | null
): string {
  const formatted = formatLocalizedNumber(value, locale, {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 1,
    maximumFractionDigits: 1,
    useGrouping: false,
  });
  return `${formatted}°C`;
}

export function formatShortDate(
  date: Date | string,
  locale?: string | null,
  timeZone?: string
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const intl = getIntlLocale(locale);
  return new Intl.DateTimeFormat(intl, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(timeZone ? { timeZone } : {}),
  }).format(d);
}

export function formatShortMonthDate(
  date: Date | string,
  locale?: string | null,
  timeZone?: string
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const intl = getIntlLocale(locale);
  return new Intl.DateTimeFormat(intl, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(timeZone ? { timeZone } : {}),
  }).format(d);
}

export function formatLongDate(
  date: Date | string,
  locale?: string | null,
  timeZone?: string
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const intl = getIntlLocale(locale);
  return new Intl.DateTimeFormat(intl, {
    day: "2-digit",
    month: "long",
    year: "numeric",
    ...(timeZone ? { timeZone } : {}),
  }).format(d);
}

export function formatDateTime(
  date: Date | string,
  locale?: string | null,
  timeZone?: string
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const intl = getIntlLocale(locale);
  return new Intl.DateTimeFormat(intl, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    ...(timeZone ? { timeZone } : {}),
  }).format(d);
}

export function formatMonthShort(
  date: Date | string,
  locale?: string | null,
  timeZone = "UTC"
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const intl = getIntlLocale(locale);
  return new Intl.DateTimeFormat(intl, {
    month: "short",
    timeZone,
  })
    .format(d)
    .replace(/\.$/, "");
}

export function formatUnitLabel(
  units: number,
  locale: AppLocale | string
): string {
  const isPt = getIntlLocale(locale).startsWith("pt");
  const isSingular = Math.abs(units - 1) < 0.001;
  if (isPt) {
    return isSingular ? "unidade" : "unidades";
  }
  return isSingular ? "unit" : "units";
}

export function formatPerUnitSuffix(locale?: string | null): string {
  const isPt = getIntlLocale(locale).startsWith("pt");
  return isPt ? "/un" : "/ea";
}

export function compareLocaleStrings(
  a: string,
  b: string,
  locale?: string | null
): number {
  return a.localeCompare(b, getIntlLocale(locale));
}
