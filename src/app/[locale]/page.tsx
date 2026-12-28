import { BookOpen, Database, FileInput, Lock, Plus, Sparkles } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth";
import { FREE_MAX_PRIVATE_RECIPES, isProPlan } from "@/lib/constants";
import { getDashboardRecipes } from "@/lib/recipes-data";
import { RecipeDashboard } from "@/components/RecipeDashboard";
import { LandingPage } from "@/components/LandingPage";

export const dynamic = "force-dynamic";

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}) {
  const [{ locale }, user, tHome, tCommon] = await Promise.all([
    params,
    getCurrentUser(),
    getTranslations("home"),
    getTranslations("common"),
  ]);

  const { status, recipes } = user
    ? await getDashboardRecipes({
        authorId: user.id,
        currentUserId: user.id,
        includePrivate: true,
      })
    : await getDashboardRecipes({
        limit: 6,
        sortBy: "explore",
        preferredLocale: locale,
      });

  const dbBanner = !status.ready ? (
    <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-5 text-amber-950">
      <div className="flex items-start gap-3">
        <Database className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div className="space-y-2 text-sm">
          <h2 className="font-semibold">{tCommon("dbConnectCta")}</h2>
          <p className="text-amber-900/90">
            {status.reason === "schema"
              ? tCommon("dbSchemaMissing")
              : tCommon("dbConnectionFailed")}
          </p>
          <div className="rounded-lg border border-amber-200 bg-white/80 p-3 font-mono text-xs text-zinc-800">
            <div>{tCommon("dbStep1")}</div>
            <div>{tCommon("dbStep2")}</div>
            <div>{tCommon("dbStep3")}</div>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  if (!user) {
    return (
      <div className="space-y-6">
        {dbBanner}
        <LandingPage featuredRecipes={recipes} />
      </div>
    );
  }

  const isPro = isProPlan(user.plan);
  const privateRecipesCount = recipes.filter((r) => !r.isPublic).length;
  const isPrivateLimitReached =
    !isPro && privateRecipesCount >= FREE_MAX_PRIVATE_RECIPES;
  const privateUsagePct = Math.min(
    100,
    Math.round((privateRecipesCount / FREE_MAX_PRIVATE_RECIPES) * 100)
  );

  return (
    <div className="space-y-6">
      {/* Authenticated Dashboard Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
            <BookOpen className="h-3.5 w-3.5 shrink-0" />
            <span>
              {tHome("notebookOf")}{" "}
              <Link
                href={{
                  pathname: "/perfil/[username]",
                  params: { username: user.username },
                }}
                className="font-mono hover:underline"
              >
                @{user.username}
              </Link>
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            {tHome("title")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-600">
            {tHome("subtitle")}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-2.5">
          <Link
            href="/importar"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 shadow-sm transition-colors hover:bg-stone-50 sm:min-h-[38px] sm:flex-none sm:text-sm"
          >
            <FileInput className="h-4 w-4 shrink-0 text-amber-700" />
            <span>{tHome("importRecipe")}</span>
            {!isPro && (
              <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-900">
                {tCommon("pro")}
              </span>
            )}
          </Link>
          <Link
            href="/recipes/new"
            className="inline-flex min-h-[44px] flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 sm:min-h-[38px] sm:flex-none sm:text-sm"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>{tHome("newFormula")}</span>
          </Link>
        </div>
      </div>

      {!isPro && (
        <div
          className={`flex flex-col gap-2.5 rounded-xl border px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between ${
            isPrivateLimitReached
              ? "border-amber-300 bg-amber-50/80 text-amber-950"
              : "border-stone-200 bg-white text-zinc-700"
          }`}
        >
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
            <Lock
              className={`h-4 w-4 shrink-0 ${
                isPrivateLimitReached ? "text-amber-700" : "text-zinc-500"
              }`}
            />
            <span className="font-semibold tabular-nums">
              {tHome("privateQuotaLabel", {
                used: privateRecipesCount,
                limit: FREE_MAX_PRIVATE_RECIPES,
              })}
            </span>
            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-stone-200/90">
              <div
                className={`h-full rounded-full transition-all ${
                  isPrivateLimitReached ? "bg-amber-600" : "bg-zinc-700"
                }`}
                style={{ width: `${privateUsagePct}%` }}
              />
            </div>
            <span className="text-[11px] opacity-85">
              {isPrivateLimitReached
                ? tHome("privateQuotaLimitReached")
                : tHome("privateQuotaPublicUnlimited")}
            </span>
          </div>
          <Link
            href="/planos"
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 self-start font-semibold text-amber-900 hover:underline sm:min-h-0 sm:self-auto"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-700" />
            <span>{tHome("privateQuotaUpgrade")}</span>
          </Link>
        </div>
      )}

      {dbBanner}

      <RecipeDashboard recipes={recipes} currentUserId={user.id} />
    </div>
  );
}
