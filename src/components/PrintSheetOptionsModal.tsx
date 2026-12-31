"use client";

import {
  Building2,
  Coins,
  FileText,
  Lock,
  Printer,
  QrCode,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export type PrintSheetLayout = "production" | "management_costs";

export interface PrintSheetConfig {
  layout: PrintSheetLayout;
  hidePlatformBrand: boolean;
  showQrCode: boolean;
}

export const DEFAULT_PRINT_SHEET_CONFIG: PrintSheetConfig = {
  layout: "production",
  hidePlatformBrand: false,
  showQrCode: true,
};

export interface PrintSheetOptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isPro: boolean;
  /** Whether the user can display cost/economics data on this recipe. */
  canShowCosts?: boolean;
  bakeryBranding?: {
    bakeryName?: string | null;
    bakeryLogoUrl?: string | null;
  } | null;
  value: PrintSheetConfig;
  onChange: (next: PrintSheetConfig) => void;
  onConfirmPrint: (config: PrintSheetConfig) => void;
}

export function PrintSheetOptionsModal({
  isOpen,
  onClose,
  isPro,
  canShowCosts = false,
  bakeryBranding,
  value,
  onChange,
  onConfirmPrint,
}: PrintSheetOptionsModalProps) {
  const t = useTranslations("branding");
  const tCommon = useTranslations("common");

  if (!isOpen) return null;

  const hasBakeryBranding = Boolean(
    bakeryBranding?.bakeryName?.trim() || bakeryBranding?.bakeryLogoUrl?.trim()
  );

  const effectiveConfig: PrintSheetConfig = isPro
    ? {
        layout:
          value.layout === "management_costs" && canShowCosts
            ? "management_costs"
            : "production",
        hidePlatformBrand: value.hidePlatformBrand,
        showQrCode: value.showQrCode,
      }
    : {
        layout: "production",
        hidePlatformBrand: false,
        showQrCode: false,
      };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-options-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/50 p-0 print:hidden sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full overflow-y-auto overflow-x-hidden rounded-t-2xl border border-stone-200 bg-white shadow-xl sm:max-w-md sm:rounded-2xl">
        {/* Header */}
        <div className="sticky top-0 flex items-center justify-between gap-2 border-b border-stone-200 bg-white px-3.5 py-3 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Printer className="h-4 w-4 shrink-0 text-amber-700" />
            <h2
              id="print-options-modal-title"
              className="min-w-0 break-words text-sm font-bold leading-snug text-zinc-900"
            >
              {t("printModalTitle")}
            </h2>
            {isPro && (
              <span className="shrink-0 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                {tCommon("pro")}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tCommon("close")}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-stone-100 hover:text-zinc-900 sm:min-h-[36px] sm:min-w-[36px]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-3.5 sm:p-5">
          {!isPro && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div className="space-y-1">
                <p>{t("printModalProNote")}</p>
                <Link
                  href="/planos"
                  onClick={onClose}
                  className="inline-block font-semibold text-amber-800 underline"
                >
                  {t("seeProPlansLink")}
                </Link>
              </div>
            </div>
          )}

          {/* Layout Choice */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {t("printLayoutLabel")}
            </legend>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() =>
                  onChange({ ...value, layout: "production" })
                }
                className={`flex min-h-[44px] items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                  effectiveConfig.layout === "production"
                    ? "border-amber-600 bg-amber-50/60"
                    : "border-stone-200 bg-white hover:bg-stone-50"
                }`}
              >
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-zinc-900">
                    {t("layoutProductionTitle")}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {t("layoutProductionDesc")}
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={!isPro || !canShowCosts}
                onClick={() =>
                  onChange({ ...value, layout: "management_costs" })
                }
                className={`flex min-h-[44px] items-start gap-3 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                  effectiveConfig.layout === "management_costs"
                    ? "border-amber-600 bg-amber-50/60"
                    : "border-stone-200 bg-white hover:bg-stone-50"
                }`}
              >
                <Coins className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-semibold text-zinc-900">
                      {t("layoutManagementTitle")}
                    </p>
                    {!isPro && <Lock className="h-3.5 w-3.5 text-amber-700" />}
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {canShowCosts
                      ? t("layoutManagementDesc")
                      : t("layoutManagementNoCosts")}
                  </p>
                </div>
              </button>
            </div>
          </fieldset>

          {/* Toggle: Custom Bakery Branding / Hide Platform Brand */}
          <div className="space-y-2.5 border-t border-stone-100 pt-3">
            <label
              className={`flex min-h-[44px] cursor-pointer items-start justify-between gap-3 rounded-xl border border-stone-200 p-3 ${
                !isPro ? "cursor-not-allowed opacity-60" : "hover:bg-stone-50"
              }`}
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold leading-snug text-zinc-900">
                    {t("hidePlatformBrandLabel")}
                  </p>
                  <p className="mt-0.5 break-words text-xs text-zinc-500">
                    {hasBakeryBranding
                      ? t("hidePlatformBrandActive", {
                          name:
                            bakeryBranding?.bakeryName?.trim() ||
                            t("previewDefaultBakery"),
                        })
                      : t("hidePlatformBrandDesc")}
                  </p>
                  {isPro && !hasBakeryBranding && (
                    <Link
                      href="/conta"
                      onClick={onClose}
                      className="mt-1 inline-block text-xs font-semibold text-amber-800 hover:underline"
                    >
                      {t("configureBrandingLink")}
                    </Link>
                  )}
                </div>
              </div>
              <input
                type="checkbox"
                disabled={!isPro}
                checked={effectiveConfig.hidePlatformBrand}
                onChange={(e) =>
                  onChange({
                    ...value,
                    hidePlatformBrand: e.target.checked,
                  })
                }
                className="mt-1 h-5 w-5 shrink-0 rounded border-stone-300 text-amber-700 focus:ring-amber-600"
              />
            </label>

            {/* Toggle: QR Code */}
            <label
              className={`flex min-h-[44px] cursor-pointer items-start justify-between gap-3 rounded-xl border border-stone-200 p-3 ${
                !isPro ? "cursor-not-allowed opacity-60" : "hover:bg-stone-50"
              }`}
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold leading-snug text-zinc-900">
                    {t("showQrCodeLabel")}
                  </p>
                  <p className="mt-0.5 break-words text-xs text-zinc-500">
                    {t("showQrCodeDesc")}
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                disabled={!isPro}
                checked={effectiveConfig.showQrCode}
                onChange={(e) =>
                  onChange({
                    ...value,
                    showQrCode: e.target.checked,
                  })
                }
                className="mt-1 h-5 w-5 shrink-0 rounded border-stone-300 text-amber-700 focus:ring-amber-600"
              />
            </label>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col-reverse gap-2 border-t border-stone-200 bg-stone-50/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-stone-50 sm:min-h-0"
          >
            {tCommon("cancel")}
          </button>
          <button
            type="button"
            onClick={() => onConfirmPrint(effectiveConfig)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 sm:min-h-0"
          >
            <Printer className="h-4 w-4" />
            {t("printNow")}
          </button>
        </div>
      </div>
    </div>
  );
}
