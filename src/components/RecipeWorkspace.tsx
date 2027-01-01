"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Coins,
  FileInput,
  GitCommitHorizontal,
  GitFork,
  Globe,
  History,
  Link2,
  Lock,
  Pencil,
  Printer,
  RotateCcw,
  Tag,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { buildLocalizedPath, type AppLocale } from "@/i18n/routing";
import { formatShortDate } from "@/lib/locale-format";
import { normalizeCategoryKey } from "@/lib/categories";
import type { AuthUser } from "@/lib/auth";
import { canUseCostFeatures, canUseProFeatures } from "@/lib/constants";
import { computeFormulaSummary } from "@/lib/formula";
import { computeRecipeEconomics } from "@/lib/pricing";
import type { RecipeDetailData } from "@/lib/recipes-data";
import {
  deleteRecipeAction,
  updateRecipeVisibilityAction,
} from "@/app/actions";
import { FormulaBenchView } from "@/components/FormulaBenchView";
import { FormulaPrintSheet } from "@/components/FormulaPrintSheet";
import { VersionHistoryDiff } from "@/components/VersionHistoryDiff";
import { BakeLogSection } from "@/components/BakeLogSection";
import { RecipeCommentsSection } from "@/components/RecipeCommentsSection";
import { RecipeMetadataForm } from "@/components/RecipeMetadataForm";
import { RecipePriceEditorForm } from "@/components/RecipePriceEditorForm";
import { RecipeYieldEditorForm } from "@/components/RecipeYieldEditorForm";
import { RecipeEconomicsPanel } from "@/components/RecipeEconomicsPanel";
import { DdtCalculator } from "@/components/DdtCalculator";
import {
  DEFAULT_PRINT_SHEET_CONFIG,
  PrintSheetOptionsModal,
  type PrintSheetConfig,
} from "@/components/PrintSheetOptionsModal";
import { ProExportMenu } from "@/components/ProExportMenu";

interface RecipeWorkspaceProps {
  recipe: RecipeDetailData;
  currentUser: AuthUser | null;
  initialVersionNumber?: number;
  initialTab?: WorkspaceTab;
  bakeryBranding?: {
    bakeryName?: string | null;
    bakeryLogoUrl?: string | null;
  } | null;
}

type WorkspaceTab = "formula" | "history";

export function RecipeWorkspace({
  recipe,
  currentUser,
  initialVersionNumber,
  initialTab = "formula",
  bakeryBranding = null,
}: RecipeWorkspaceProps) {
  const isAuthenticated = Boolean(currentUser);
  const isOwner = Boolean(
    currentUser && recipe.authorId && recipe.authorId === currentUser.id
  );
  const isPro = canUseProFeatures(currentUser?.plan);
  const canUseCosts = isOwner && canUseCostFeatures(currentUser?.plan);
  const router = useRouter();
  const searchParams = useSearchParams();
  const locale = useLocale() as AppLocale;
  const t = useTranslations("recipe");
  const tCommon = useTranslations("common");
  const tCat = useTranslations("categories");
  const tExplore = useTranslations("explore");

  const resolvedVersionFromUrl = useMemo(() => {
    if (!isAuthenticated) return recipe.currentVersionNumber;
    const rawV = searchParams.get("v");
    if (rawV !== null) {
      const parsed = Number.parseInt(rawV, 10);
      if (
        Number.isFinite(parsed) &&
        recipe.versions.some((v) => v.versionNumber === parsed)
      ) {
        return parsed;
      }
    }
    if (
      typeof initialVersionNumber === "number" &&
      recipe.versions.some((v) => v.versionNumber === initialVersionNumber)
    ) {
      return initialVersionNumber;
    }
    return recipe.currentVersionNumber;
  }, [
    isAuthenticated,
    searchParams,
    recipe.versions,
    recipe.currentVersionNumber,
    initialVersionNumber,
  ]);

  const resolvedTabFromUrl: WorkspaceTab = useMemo(() => {
    if (!isAuthenticated) return "formula";
    return searchParams.get("aba") === "historico" ? "history" : "formula";
  }, [isAuthenticated, searchParams]);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>(
    isAuthenticated ? initialTab : "formula"
  );
  const [selectedVersionNumber, setSelectedVersionNumber] = useState<number>(
    resolvedVersionFromUrl
  );
  const [scaleFactor, setScaleFactor] = useState<number>(1);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isEditingMetadata, setIsEditingMetadata] = useState(false);
  const [isEditingPrices, setIsEditingPrices] = useState(false);
  const [isEditingYield, setIsEditingYield] = useState(false);
  const [isPublic, setIsPublic] = useState(recipe.isPublic);
  const [confirmMakePublic, setConfirmMakePublic] = useState(false);
  const [visibilityError, setVisibilityError] = useState<string | null>(null);
  const [isUpdatingVisibility, startVisibilityUpdate] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, startDelete] = useTransition();
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printNotice, setPrintNotice] = useState<string | null>(null);
  const [printConfig, setPrintConfig] = useState<PrintSheetConfig>(
    DEFAULT_PRINT_SHEET_CONFIG
  );

  useEffect(() => {
    setIsPublic(recipe.isPublic);
  }, [recipe.isPublic]);

  useEffect(() => {
    setSelectedVersionNumber(resolvedVersionFromUrl);
    setScaleFactor(1);
  }, [resolvedVersionFromUrl]);

  useEffect(() => {
    setActiveTab(resolvedTabFromUrl);
  }, [resolvedTabFromUrl]);

  const navigateToVersion = (
    versionNumber: number,
    tab: WorkspaceTab = "formula"
  ) => {
    setSelectedVersionNumber(versionNumber);
    setScaleFactor(1);
    setActiveTab(tab);
    const query: Record<string, string> = {};
    if (versionNumber !== recipe.currentVersionNumber) {
      query.v = String(versionNumber);
    }
    if (tab === "history") {
      query.aba = "historico";
    }
    router.push(
      {
        pathname: "/recipes/[id]",
        params: { id: recipe.id },
        query,
      },
      { scroll: false }
    );
  };

  const handleTabChange = (nextTab: WorkspaceTab) => {
    setActiveTab(nextTab);
    const query: Record<string, string> = {};
    if (selectedVersionNumber !== recipe.currentVersionNumber) {
      query.v = String(selectedVersionNumber);
    }
    if (nextTab === "history") {
      query.aba = "historico";
    }
    router.push(
      {
        pathname: "/recipes/[id]",
        params: { id: recipe.id },
        query,
      },
      { scroll: false }
    );
  };

  const activeVersion = useMemo(
    () =>
      recipe.versions.find((v) => v.versionNumber === selectedVersionNumber) ??
      recipe.versions[0],
    [recipe.versions, selectedVersionNumber]
  );

  const latestVersion = recipe.versions[0] ?? activeVersion;

  const isHistoricalView =
    activeVersion && activeVersion.versionNumber !== recipe.currentVersionNumber;

  const handleSelectVersionFromHistory = (versionNumber: number) => {
    navigateToVersion(versionNumber, "formula");
  };

  const handleCopyVersionLink = async () => {
    if (!activeVersion || typeof window === "undefined") return;
    const path = buildLocalizedPath(
      locale,
      `/recipes/${recipe.id}?v=${activeVersion.versionNumber}`
    );
    const shareUrl = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Fallback: no-op if clipboard is blocked
    }
  };

  const activeFormulaSummary = useMemo(() => {
    if (!activeVersion) return null;
    return computeFormulaSummary(activeVersion.ingredients, 1, {
      percentageBaseMode: activeVersion.percentageBaseMode,
      showHydration: activeVersion.showHydration,
      prefermentGroups: activeVersion.prefermentGroups,
    });
  }, [activeVersion]);

  const computedEconomics = useMemo(() => {
    if (!canUseCosts || !activeFormulaSummary || !activeVersion) return null;
    const summary = computeRecipeEconomics({
      ingredientCostPerBatch: activeFormulaSummary.totalCost,
      yieldUnits: activeVersion.yieldUnits ?? null,
      packagingCostPerBatch: recipe.economics?.packagingCostPerBatch ?? null,
      laborCostPerBatch: recipe.economics?.laborCostPerBatch ?? null,
      overheadPct: recipe.economics?.overheadPct ?? null,
      targetMarginPct: recipe.economics?.targetMarginPct ?? null,
      salePricePerUnit: recipe.economics?.salePricePerUnit ?? null,
    });
    return {
      totalCostPerBatch: summary.totalBatchCost,
      costPerUnit: summary.unitCost,
      salePricePerUnit:
        recipe.economics?.salePricePerUnit ?? summary.suggestedSalePricePerUnit,
      marginPct: summary.realMarginPct ?? recipe.economics?.targetMarginPct ?? null,
    };
  }, [canUseCosts, activeFormulaSummary, activeVersion, recipe.economics]);

  const handlePrint = () => {
    setPrintNotice(null);
    setPrintModalOpen(true);
  };

  const handleConfirmPrint = (config: PrintSheetConfig) => {
    setPrintConfig(config);
    setPrintModalOpen(false);
    setPrintNotice(t("printTriggeredNotice"));
    window.requestAnimationFrame(() => {
      try {
        if (typeof window.print === "function") {
          window.print();
        } else {
          setPrintNotice(t("printFallbackHint"));
        }
      } catch {
        setPrintNotice(t("printFallbackHint"));
      }
    });
  };

  const handleUpdateVisibility = (nextPublic: boolean) => {
    setVisibilityError(null);
    startVisibilityUpdate(async () => {
      const res = await updateRecipeVisibilityAction(recipe.id, nextPublic);
      if (!res.ok || !res.data) {
        setVisibilityError(res.error ?? t("visibilityError"));
        return;
      }
      setIsPublic(res.data.isPublic);
      setConfirmMakePublic(false);
      router.refresh();
    });
  };

  const handleDeleteRecipe = () => {
    startDelete(async () => {
      const res = await deleteRecipeAction(recipe.id);
      if (res.ok) {
        router.push("/");
        router.refresh();
      }
    });
  };

  if (!activeVersion) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-6 text-sm text-zinc-600">
        {t("noVersionsYet")}
      </div>
    );
  }

  const catKey = normalizeCategoryKey(recipe.category);
  const categoryLabel = catKey ? tCat(catKey) : recipe.category;

  const printButton = isAuthenticated ? (
    <button
      type="button"
      onClick={handlePrint}
      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-sm transition-colors hover:bg-stone-100 hover:text-zinc-900 sm:min-h-0"
    >
      <Printer className="h-3.5 w-3.5 text-amber-700" />
      {t("printPdfButton")}
    </button>
  ) : null;

  return (
    <>
      <div className={isAuthenticated ? "space-y-6 print:hidden" : "space-y-6"}>
        {printNotice && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-950 shadow-sm print:hidden"
          >
            <div className="flex min-w-0 items-start gap-2">
              <Printer className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <p className="leading-relaxed">{printNotice}</p>
            </div>
            <button
              type="button"
              onClick={() => setPrintNotice(null)}
              aria-label={tCommon("close")}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-amber-800 hover:bg-amber-100 sm:min-h-[28px] sm:min-w-[28px]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Header / Breadcrumb */}
        <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href={isOwner ? "/" : "/explorar"}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {isOwner ? t("backToMyRecipes") : t("backToExplore")}
            </Link>

            {isOwner ? (
              <div className="flex flex-wrap items-center gap-2">
                {isPublic ? (
                  <button
                    type="button"
                    disabled={isUpdatingVisibility}
                    onClick={() => handleUpdateVisibility(false)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100 disabled:opacity-60 sm:min-h-0"
                  >
                    <Lock className="h-3.5 w-3.5 text-zinc-600" />
                    {isUpdatingVisibility
                      ? t("updatingStatus")
                      : t("makePrivate")}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isUpdatingVisibility}
                    onClick={() => {
                      setVisibilityError(null);
                      setConfirmMakePublic((prev) => !prev);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 sm:min-h-0"
                  >
                    <Globe className="h-3.5 w-3.5 text-emerald-700" />
                    {t("makePublic")}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsEditingMetadata((prev) => !prev);
                    setIsEditingPrices(false);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100 sm:min-h-0"
                >
                  <Tag className="h-3.5 w-3.5 text-amber-700" />
                  {t("renameCategoryButton")}
                </button>

                {canUseCosts && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingPrices((prev) => !prev);
                      setIsEditingMetadata(false);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100 sm:min-h-0"
                  >
                    <Coins className="h-3.5 w-3.5 text-amber-700" />
                    {t("updatePricesButton")}
                  </button>
                )}

                <Link
                  href={{
                    pathname: "/recipes/[id]/edit",
                    params: { id: recipe.id },
                    ...(isHistoricalView
                      ? { query: { fromVersion: String(activeVersion.versionNumber) } }
                      : {}),
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 sm:min-h-0"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {t("editNewVersionButton", {
                    version: recipe.currentVersionNumber + 1,
                  })}
                </Link>

                {printButton}

                <ProExportMenu
                  variant="recipe"
                  isPro={isPro}
                  recipeId={recipe.id}
                  versionNumber={activeVersion.versionNumber}
                  scaleFactor={scaleFactor}
                />

                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 sm:min-h-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {tCommon("delete")}
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1">
                    <span className="text-xs font-medium text-rose-800">
                      {t("confirmDeleteShort")}
                    </span>
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={handleDeleteRecipe}
                      className="rounded bg-rose-600 px-2 py-0.5 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      {isDeleting ? "..." : tCommon("yes")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded px-2 py-0.5 text-xs text-zinc-600 hover:bg-white"
                    >
                      {tCommon("no")}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs text-zinc-600">
                  <User className="h-3.5 w-3.5 text-amber-700" />
                  <span>
                    {t("readOnlyBadge", {
                      author: recipe.authorUsername
                        ? `@${recipe.authorUsername}`
                        : t("printCommunityAuthor"),
                    })}
                  </span>
                </div>

                {printButton}

                {isAuthenticated && (
                  <Link
                    href={{
                      pathname: "/recipes/new",
                      query: {
                        forkFrom: recipe.id,
                        ...(isHistoricalView
                          ? { version: String(activeVersion.versionNumber) }
                          : {}),
                      },
                    }}
                    title={tExplore("cardForkTooltip")}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 sm:min-h-0"
                  >
                    <GitFork className="h-3.5 w-3.5 text-amber-300" />
                    <span>{t("fork")}</span>
                    {recipe.forksCount > 0 && (
                      <span className="rounded-full bg-white/15 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
                        {recipe.forksCount}
                      </span>
                    )}
                  </Link>
                )}
              </div>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-xs font-medium text-zinc-700">
                {categoryLabel}
              </span>
              <span
                title={
                  recipe.contentLocale === "en"
                    ? tExplore("cardLangTooltipEn")
                    : tExplore("cardLangTooltipPt")
                }
                className="rounded-md border border-stone-200 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-500 uppercase"
              >
                {recipe.contentLocale === "en"
                  ? tExplore("cardLangEn")
                  : tExplore("cardLangPt")}
              </span>
              {isOwner && (
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-xs font-medium ${
                    isPublic
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-stone-300 bg-stone-100 text-zinc-700"
                  }`}
                >
                  {isPublic ? (
                    <>
                      <Globe className="h-3 w-3 text-emerald-700" />
                      {tCommon("public")}
                    </>
                  ) : (
                    <>
                      <Lock className="h-3 w-3 text-zinc-600" />
                      {tCommon("private")}
                    </>
                  )}
                </span>
              )}
              {isAuthenticated && recipe.versions.length > 1 ? (
                <label className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-xs font-semibold text-amber-900">
                  <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                  <span className="sr-only">{t("selectVersionSr")}</span>
                  <select
                    aria-label={t("selectVersionAria")}
                    value={activeVersion.versionNumber}
                    onChange={(e) =>
                      navigateToVersion(Number(e.target.value), activeTab)
                    }
                    className="cursor-pointer bg-transparent pr-1 font-mono text-xs font-semibold text-amber-900 focus:outline-none"
                  >
                    {recipe.versions.map((ver) => (
                      <option key={ver.id} value={ver.versionNumber}>
                        v{ver.versionNumber}
                        {ver.versionNumber === recipe.currentVersionNumber
                          ? t("currentParen")
                          : ""}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-amber-900">
                  <GitCommitHorizontal className="h-3.5 w-3.5 text-amber-700" />
                  v{activeVersion.versionNumber}
                </span>
              )}
              {isAuthenticated && (
                <button
                  type="button"
                  onClick={handleCopyVersionLink}
                  title={t("copyLinkTitle", {
                    version: activeVersion.versionNumber,
                  })}
                  className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-600 transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      <span className="text-emerald-700">{t("linkCopied")}</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3 w-3 text-zinc-400" />
                      <span>Link v{activeVersion.versionNumber}</span>
                    </>
                  )}
                </button>
              )}
              {!isHistoricalView && (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  {t("currentVersionBadge")}
                </span>
              )}
              {recipe.forksCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 font-mono text-xs font-medium text-zinc-700 tabular-nums">
                  <GitFork className="h-3.5 w-3.5 text-amber-700" />
                  {tCommon("forksCount", { count: recipe.forksCount })}
                </span>
              )}
              {recipe.authorUsername && (
                <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                  {t("byAuthor")}{" "}
                  <Link
                    href={{
                      pathname: "/perfil/[username]",
                      params: { username: recipe.authorUsername },
                    }}
                    className="font-mono font-medium text-zinc-700 transition-colors hover:text-amber-800 hover:underline"
                  >
                    @{recipe.authorUsername}
                  </Link>
                </span>
              )}
            </div>

            <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              {recipe.title}
            </h1>

            {recipe.forkedFrom && (
              <div className="mt-2 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50/80 px-2.5 py-1 text-xs text-zinc-600">
                <GitFork className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>{t("forkedFrom")}</span>
                {recipe.forkedFrom.isAccessible ? (
                  <Link
                    href={{
                      pathname: "/recipes/[id]",
                      params: { id: recipe.forkedFrom.id },
                    }}
                    className="font-semibold text-zinc-900 underline decoration-amber-400/80 underline-offset-2 hover:text-amber-800"
                  >
                    {recipe.forkedFrom.title}
                  </Link>
                ) : (
                  <span className="font-medium text-zinc-700">
                    {t("privateOrigin")}
                  </span>
                )}
                {recipe.forkedFrom.authorUsername && (
                  <>
                    <span>{t("byAuthor")}</span>
                    <Link
                      href={{
                        pathname: "/perfil/[username]",
                        params: { username: recipe.forkedFrom.authorUsername },
                      }}
                      className="font-mono font-medium text-zinc-800 hover:text-amber-800 hover:underline"
                    >
                      @{recipe.forkedFrom.authorUsername}
                    </Link>
                  </>
                )}
              </div>
            )}

            {recipe.importSource && (
              <div className="mt-2 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1 text-xs text-amber-950">
                <FileInput className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>
                  {recipe.importSource === "url"
                    ? t("importedFromUrl")
                    : recipe.importSource === "backup"
                      ? t("importedFromBackup")
                      : t("importedFromText")}
                </span>
                {recipe.importSourceAuthor && (
                  <span className="font-medium">
                    · {recipe.importSourceAuthor}
                  </span>
                )}
                {recipe.importSourceUrl && (
                  <a
                    href={recipe.importSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium underline decoration-amber-400 underline-offset-2 hover:text-amber-800"
                  >
                    {t("importedSourceLink")}
                  </a>
                )}
                {recipe.importedAt && (
                  <span className="text-amber-900/80">
                    · {formatShortDate(recipe.importedAt, locale)}
                  </span>
                )}
              </div>
            )}

            <p className="mt-1.5 text-sm text-zinc-600">
              <span className="font-mono text-xs font-semibold text-zinc-500">
                {t("revisionPrefix", { version: activeVersion.versionNumber })}
              </span>{" "}
              {activeVersion.commitMessage}
            </p>
          </div>

          {isOwner && confirmMakePublic && !isPublic && (
            <div className="rounded-lg border border-amber-300 bg-amber-50/90 p-3.5 text-xs text-amber-950">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2">
                  <Globe className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div>
                    <p className="font-semibold">
                      {t("makePublicConfirmTitle")}
                    </p>
                    <p className="mt-0.5 text-amber-900/90">
                      {t("makePublicConfirmDesc")}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={isUpdatingVisibility}
                    onClick={() => setConfirmMakePublic(false)}
                    className="min-h-[44px] rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-0"
                  >
                    {tCommon("cancel")}
                  </button>
                  <button
                    type="button"
                    disabled={isUpdatingVisibility}
                    onClick={() => handleUpdateVisibility(true)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 sm:min-h-0"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    {isUpdatingVisibility
                      ? t("publishing")
                      : t("makePublicConfirmCta")}
                  </button>
                </div>
              </div>
            </div>
          )}

          {visibilityError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
              {visibilityError}
            </div>
          )}

          {isEditingMetadata && isOwner && (
            <RecipeMetadataForm
              recipeId={recipe.id}
              initialTitle={recipe.title}
              initialCategory={recipe.category}
              initialContentLocale={recipe.contentLocale}
              onClose={() => setIsEditingMetadata(false)}
            />
          )}

          {isEditingPrices && isOwner && canUseCosts && latestVersion && (
            <RecipePriceEditorForm
              key={latestVersion.id}
              recipeId={recipe.id}
              versionNumber={latestVersion.versionNumber}
              ingredients={latestVersion.ingredients}
              currency={recipe.authorCurrency}
              userPlan={currentUser?.plan ?? "FREE"}
              onClose={() => setIsEditingPrices(false)}
            />
          )}

          {/* Historical Snapshot Banner */}
          {isHistoricalView && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
              <span>
                {t("historicalBanner", {
                  active: activeVersion.versionNumber,
                  current: recipe.currentVersionNumber,
                })}
              </span>
              <button
                type="button"
                onClick={() =>
                  navigateToVersion(recipe.currentVersionNumber, "formula")
                }
                className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 font-medium text-amber-900 hover:bg-amber-100"
              >
                <RotateCcw className="h-3 w-3" />
                {t("backToLatestVersion", {
                  version: recipe.currentVersionNumber,
                })}
              </button>
            </div>
          )}

          {/* GitHub-style Tabs (authenticated users only) */}
          {isAuthenticated && (
            <div className="flex flex-wrap items-center gap-1 border-t border-stone-100 pt-3">
              <button
                type="button"
                onClick={() => handleTabChange("formula")}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors sm:min-h-0 ${
                  activeTab === "formula"
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:bg-stone-100 hover:text-zinc-900"
                }`}
              >
                <BookOpen className="h-4 w-4" />
                {t("tabFormulaAndMethod")}
              </button>
              <button
                type="button"
                onClick={() => handleTabChange("history")}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors sm:min-h-0 ${
                  activeTab === "history"
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:bg-stone-100 hover:text-zinc-900"
                }`}
              >
                <History className="h-4 w-4" />
                {t("tabHistory")}
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-xs ${
                    activeTab === "history"
                      ? "bg-white/20 text-white"
                      : "bg-stone-200 text-zinc-700"
                  }`}
                >
                  {recipe.versions.length}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Tab Content */}
        {!isAuthenticated || activeTab === "formula" ? (
          <div className="space-y-6">
            {isOwner && !isHistoricalView && isEditingYield && activeFormulaSummary && (
              <RecipeYieldEditorForm
                key={`yield-${activeVersion.id}`}
                recipeId={recipe.id}
                versionNumber={activeVersion.versionNumber}
                isCurrentVersion={!isHistoricalView}
                totalWeightGrams={activeFormulaSummary.totalWeightGrams}
                initialYieldUnits={activeVersion.yieldUnits ?? null}
                initialYieldUnitWeightGrams={
                  activeVersion.yieldUnitWeightGrams ?? null
                }
                initialYieldPanSize={activeVersion.yieldPanSize ?? null}
                onClose={() => setIsEditingYield(false)}
              />
            )}

            <FormulaBenchView
              key={activeVersion.id}
              recipeId={recipe.id}
              version={activeVersion}
              currency={recipe.authorCurrency}
              showCosts={canUseCosts}
              canScale={isAuthenticated}
              scaleFactor={isAuthenticated ? scaleFactor : 1}
              onScaleFactorChange={isAuthenticated ? setScaleFactor : undefined}
              canEditYield={isOwner && !isHistoricalView}
              onEditYield={
                isOwner && !isHistoricalView
                  ? () => {
                      setIsEditingYield((prev) => !prev);
                    }
                  : undefined
              }
            />

            {canUseCosts && activeFormulaSummary && (
              <RecipeEconomicsPanel
                recipeId={recipe.id}
                ingredientCostPerBatch={activeFormulaSummary.totalCost}
                yieldUnits={activeVersion.yieldUnits ?? null}
                scaleFactor={scaleFactor}
                currency={recipe.authorCurrency}
                onEditYield={
                  isOwner && !isHistoricalView
                    ? () => setIsEditingYield(true)
                    : undefined
                }
                initialEconomics={
                  recipe.economics ?? {
                    packagingCostPerBatch: null,
                    laborCostPerBatch: null,
                    overheadPct: null,
                    targetMarginPct: null,
                    salePricePerUnit: null,
                  }
                }
              />
            )}

            {isAuthenticated && (
              <DdtCalculator isPro={isPro} version={activeVersion} />
            )}
          </div>
        ) : (
          <VersionHistoryDiff
            recipeId={recipe.id}
            versions={recipe.versions}
            activeViewVersionNumber={activeVersion.versionNumber}
            currency={recipe.authorCurrency}
            showCosts={canUseCosts}
            isOwner={isOwner}
            onSelectVersionToView={handleSelectVersionFromHistory}
          />
        )}

        <BakeLogSection
          recipeId={recipe.id}
          recipeAuthorId={recipe.authorId}
          recipeAuthorUsername={recipe.authorUsername}
          activeVersionNumber={activeVersion.versionNumber}
          currentVersionNumber={recipe.currentVersionNumber}
          currentUser={currentUser}
          isRecipeOwner={isOwner}
          versions={recipe.versions.map((v) => ({
            id: v.id,
            versionNumber: v.versionNumber,
            commitMessage: v.commitMessage,
          }))}
          logs={recipe.bakeLogs}
        />

        <RecipeCommentsSection
          recipeId={recipe.id}
          recipeAuthorId={recipe.authorId}
          isPublic={isPublic}
          currentUser={currentUser}
          isRecipeOwner={isOwner}
          comments={recipe.comments}
        />
      </div>

      {isAuthenticated && (
        <PrintSheetOptionsModal
          isOpen={printModalOpen}
          onClose={() => setPrintModalOpen(false)}
          isPro={isPro}
          canShowCosts={canUseCosts}
          bakeryBranding={bakeryBranding}
          value={printConfig}
          onChange={setPrintConfig}
          onConfirmPrint={handleConfirmPrint}
        />
      )}

      {isAuthenticated && (
        <FormulaPrintSheet
          recipe={{
            id: recipe.id,
            title: recipe.title,
            category: recipe.category,
            authorName: recipe.authorName,
            authorUsername: recipe.authorUsername,
            bakeLogs: recipe.bakeLogs,
          }}
          version={activeVersion}
          scaleFactor={scaleFactor}
          currency={recipe.authorCurrency}
          showCosts={
            isPro
              ? canUseCosts && printConfig.layout === "management_costs"
              : canUseCosts
          }
          branding={isPro ? bakeryBranding : null}
          hidePlatformBrand={isPro && printConfig.hidePlatformBrand}
          showQrCode={isPro && printConfig.showQrCode}
          economics={
            canUseCosts && printConfig.layout === "management_costs"
              ? computedEconomics
              : null
          }
        />
      )}
    </>
  );
}
