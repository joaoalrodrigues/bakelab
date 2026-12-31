"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  ChevronDown,
  Download,
  FileJson,
  FileSpreadsheet,
  Lock,
  Sparkles,
} from "lucide-react";
import type { AppLocale } from "@/i18n/routing";

export type ProExportVariant = "recipe" | "catalog" | "backup";

export interface ProExportMenuProps {
  variant: ProExportVariant;
  isPro: boolean;
  recipeId?: string;
  versionNumber?: number;
  scaleFactor?: number;
  className?: string;
}

export function ProExportMenu({
  variant,
  isPro,
  recipeId,
  versionNumber,
  scaleFactor = 1,
  className = "",
}: ProExportMenuProps) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("export");
  const [open, setOpen] = useState(false);
  const [menuAlign, setMenuAlign] = useState<"left" | "right">("right");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const updateAlignment = () => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const estimatedMenuWidth = Math.min(224, window.innerWidth - 32);
      const roomOnLeft = rect.right - estimatedMenuWidth;
      const roomOnRight = window.innerWidth - (rect.left + estimatedMenuWidth);
      if (roomOnLeft < 12 && roomOnRight >= 12) {
        setMenuAlign("left");
      } else if (roomOnRight < 12 && roomOnLeft >= 12) {
        setMenuAlign("right");
      } else {
        setMenuAlign(rect.left < window.innerWidth / 2 ? "left" : "right");
      }
    };

    updateAlignment();
    window.addEventListener("resize", updateAlignment);

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("resize", updateAlignment);
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (!isPro) {
    return (
      <Link
        href="/planos"
        title={t("proRequiredHint")}
        className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100 sm:min-h-0 sm:py-1.5 ${className}`}
      >
        <Lock className="h-3.5 w-3.5 shrink-0 text-amber-700" />
        <span>
          {variant === "backup" ? t("backupButton") : t("buttonLabel")}
        </span>
        <span className="inline-flex items-center gap-0.5 rounded bg-amber-700 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
          <Sparkles className="h-2.5 w-2.5" />
          PRO
        </span>
      </Link>
    );
  }

  if (variant === "backup") {
    return (
      <a
        href="/api/export/backup?format=json"
        download
        className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 shadow-xs transition-colors hover:bg-stone-50 sm:min-h-0 sm:py-1.5 ${className}`}
      >
        <Download className="h-3.5 w-3.5 shrink-0 text-amber-700" />
        <span>{t("downloadBackupJson")}</span>
      </a>
    );
  }

  const buildUrl = (format: "csv" | "json"): string => {
    const params = new URLSearchParams({
      format,
      locale,
    });

    if (variant === "recipe" && recipeId) {
      if (Number.isFinite(scaleFactor) && scaleFactor > 0) {
        params.set("scale", String(scaleFactor));
      }
      if (versionNumber !== undefined && Number.isInteger(versionNumber)) {
        params.set("v", String(versionNumber));
      }
      return `/api/export/recipe/${encodeURIComponent(recipeId)}?${params.toString()}`;
    }

    return `/api/export/catalog?${params.toString()}`;
  };

  const csvUrl = buildUrl("csv");
  const jsonUrl = buildUrl("json");

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-zinc-800 shadow-xs transition-colors hover:bg-stone-50 sm:min-h-0 sm:py-1.5"
      >
        <Download className="h-3.5 w-3.5 shrink-0 text-amber-700" />
        <span>{t("buttonLabel")}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t("menuAria")}
          className={`absolute z-40 mt-1.5 w-56 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-stone-200 bg-white p-1.5 shadow-lg ${
            menuAlign === "left" ? "left-0" : "right-0"
          }`}
        >
          <a
            role="menuitem"
            href={csvUrl}
            download
            onClick={() => setOpen(false)}
            className="flex min-h-[44px] items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-stone-100"
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-700" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zinc-900">
                {t("csvTitle")}
              </p>
              <p className="truncate text-[11px] text-zinc-500">
                {t("csvDesc")}
              </p>
            </div>
          </a>

          <a
            role="menuitem"
            href={jsonUrl}
            download
            onClick={() => setOpen(false)}
            className="mt-0.5 flex min-h-[44px] items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-stone-100"
          >
            <FileJson className="h-4 w-4 shrink-0 text-amber-700" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zinc-900">
                {t("jsonTitle")}
              </p>
              <p className="truncate text-[11px] text-zinc-500">
                {t("jsonDesc")}
              </p>
            </div>
          </a>
        </div>
      )}
    </div>
  );
}
