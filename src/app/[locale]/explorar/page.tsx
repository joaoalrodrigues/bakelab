import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  ArrowUpRight,
  Calendar,
  Compass,
  Database,
  Flame,
  GitFork,
  Globe,
  Heart,
  MessageSquare,
  Plus,
  SlidersHorizontal,
  TrendingUp,
  User,
  Users,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import {
  buildHreflangAlternates,
  buildLocalizedPath,
  type AppLocale,
} from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth";
import { getDashboardRecipes, getTrendingRecipes } from "@/lib/recipes-data";
import { searchUsersByHandle } from "@/lib/profile-data";
import {
  DEFAULT_TRENDING_PERIOD,
  DEFAULT_TRENDING_SORT,
  normalizeTrendingPeriod,
  normalizeTrendingSort,
  TRENDING_PERIODS,
  TRENDING_SORTS,
  type TrendingPeriod,
  type TrendingSort,
} from "@/lib/trending";
import { RecipeDashboard } from "@/components/RecipeDashboard";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "explore" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: buildHreflangAlternates("/explorar"),
  };
}

type ExplorarTab = "geral" | "seguindo" | "em-alta";

interface ExplorarPageProps {
  params: Promise<{ locale: AppLocale }>;
  searchParams: Promise<{
    q?: string;
    categoria?: string;
    aba?: string;
    langOnly?: string;
    periodo?: string;
    ordem?: string;
  }>;
}

function buildExploreQuery(
  tab: ExplorarTab,
  query: string,
  category: string,
  langOnly: boolean,
  period: TrendingPeriod = DEFAULT_TRENDING_PERIOD,
  sort: TrendingSort = DEFAULT_TRENDING_SORT
): Record<string, string> {
  const params: Record<string, string> = {};
  if (tab !== "geral") {
    params.aba = tab;
  }
  if (tab === "em-alta") {
    if (period !== DEFAULT_TRENDING_PERIOD) {
      params.periodo = period;
    }
    if (sort !== DEFAULT_TRENDING_SORT) {
      params.ordem = sort;
    }
  }
  if (query && tab === "geral") {
    params.q = query;
  }
  if (category && category !== "all" && category !== "Todas") {
    params.categoria = category;
  }
  if (langOnly) {
    params.langOnly = "1";
  }
  return params;
}

export default async function ExplorarPage({
  params,
  searchParams,
}: ExplorarPageProps) {
  const [
    { locale },
    { q, categoria, aba, langOnly, periodo, ordem },
    user,
    t,
    tCommon,
  ] = await Promise.all([
    params,
    searchParams,
    getCurrentUser(),
    getTranslations("explore"),
    getTranslations("common"),
  ]);

  const query = q?.trim() ?? "";
  const category = categoria?.trim() ?? "all";
  const hasQuery = query.length > 0;
  const isHandleSearch = query.startsWith("@");
  const trendingPeriod = normalizeTrendingPeriod(periodo);
  const trendingSort = normalizeTrendingSort(ordem);

  // Filter is OFF by default; respects explicit URL override or saved account preference
  const onlyMyLanguage =
    langOnly === "1"
      ? true
      : langOnly === "0"
        ? false
        : Boolean(user?.onlyMyLanguage);

  const requestedTab: ExplorarTab =
    aba === "em-alta"
      ? "em-alta"
      : aba === "seguindo" && user
        ? "seguindo"
        : "geral";

  const activeTab: ExplorarTab = hasQuery ? "geral" : requestedTab;

  const [{ status, recipes }, matchedUsers] = await Promise.all([
    activeTab === "geral"
      ? getDashboardRecipes({
          currentUserId: user?.id ?? null,
          query: hasQuery ? query : undefined,
          sortBy: "explore",
          preferredLocale: locale,
          onlyMyLanguage,
          ...(hasQuery ? {} : { limit: 120 }),
        })
      : activeTab === "seguindo"
        ? getDashboardRecipes({
            currentUserId: user?.id ?? null,
            onlyFollowed: true,
            followedByUserId: user?.id ?? null,
            sortBy: "explore",
            preferredLocale: locale,
            onlyMyLanguage,
          })
        : getTrendingRecipes({
            currentUserId: user?.id ?? null,
            preferredLocale: locale,
            onlyMyLanguage,
            period: trendingPeriod,
            sort: trendingSort,
            limit: 100,
          }),
    isHandleSearch ? searchUsersByHandle(query, 8) : Promise.resolve([]),
  ]);

  if (isHandleSearch) {
    const cleanHandle = query.replace(/^@+/, "").trim().toLowerCase();
    if (cleanHandle && !/\s/.test(cleanHandle)) {
      const exactUser = matchedUsers.find(
        (u) => u.username.toLowerCase() === cleanHandle
      );
      if (exactUser) {
        redirect(
          buildLocalizedPath(
            locale,
            `/perfil/${encodeURIComponent(exactUser.username)}`
          )
        );
      }
    }
  }

  const geralQuery = buildExploreQuery("geral", query, category, onlyMyLanguage);
  const seguindoQuery = buildExploreQuery(
    "seguindo",
    query,
    category,
    onlyMyLanguage
  );
  const emAltaQuery = buildExploreQuery(
    "em-alta",
    query,
    category,
    onlyMyLanguage,
    trendingPeriod,
    trendingSort
  );
  const toggleLangQuery = buildExploreQuery(
    activeTab,
    query,
    category,
    !onlyMyLanguage,
    trendingPeriod,
    trendingSort
  );

  const trendingPeriodLabel: Record<TrendingPeriod, string> = {
    "7d": t("trendingPeriod7d"),
    "30d": t("trendingPeriod30d"),
    all: t("trendingPeriodAll"),
  };

  const trendingBadgeLabel: Record<TrendingPeriod, string> = {
    "7d": t("tabTrendingBadge7d"),
    "30d": t("tabTrendingBadge30d"),
    all: t("tabTrendingBadgeAll"),
  };

  const trendingSortLabel: Record<TrendingSort, string> = {
    trending: t("trendingSortComposite"),
    likes: t("trendingSortLikes"),
    forks: t("trendingSortForks"),
    bakes: t("trendingSortBakes"),
    comments: t("trendingSortComments"),
  };

  const emptyTitle = query
    ? t("emptySearchTitle", { query })
    : activeTab === "seguindo"
      ? user
        ? t("emptyFollowingLoggedInTitle")
        : t("emptyFollowingGuestTitle")
      : activeTab === "em-alta"
        ? t("emptyTrendingTitle")
        : t("emptyDefaultTitle");

  const emptyDescription = query
    ? t("emptySearchDesc")
    : activeTab === "seguindo"
      ? user
        ? t("emptyFollowingLoggedInDesc")
        : t("emptyFollowingGuestDesc")
      : activeTab === "em-alta"
        ? t("emptyTrendingDesc")
        : t("emptyDefaultDesc");

  const emptyAction =
    query || category ? (
      <Link
        href={{
          pathname: "/explorar",
          query: buildExploreQuery(
            activeTab,
            "",
            "",
            onlyMyLanguage,
            trendingPeriod,
            trendingSort
          ),
        }}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-0"
      >
        {t("clearSearchButton")}
      </Link>
    ) : activeTab === "seguindo" && !query ? (
      <>
        {!user && (
          <Link
            href={{ pathname: "/login", query: { next: "/explorar" } }}
            className="inline-flex min-h-[44px] items-center rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 sm:min-h-0"
          >
            {t("emptyLoginCta")}
          </Link>
        )}
        <Link
          href={{ pathname: "/explorar", query: geralQuery }}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-0"
        >
          <Globe className="h-4 w-4 text-amber-700" />
          {t("emptyViewAll")}
        </Link>
        <Link
          href={{ pathname: "/explorar", query: emAltaQuery }}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-0"
        >
          <TrendingUp className="h-4 w-4 text-amber-700" />
          {t("emptyViewTrending")}
        </Link>
      </>
    ) : activeTab === "em-alta" && !query ? (
      <>
        {trendingPeriod === "7d" && (
          <Link
            href={{
              pathname: "/explorar",
              query: buildExploreQuery(
                "em-alta",
                "",
                category,
                onlyMyLanguage,
                "30d",
                trendingSort
              ),
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 sm:min-h-0"
          >
            <Calendar className="h-4 w-4 text-amber-300" />
            {t("emptyTrendingTry30d")}
          </Link>
        )}
        {trendingPeriod !== "all" && (
          <Link
            href={{
              pathname: "/explorar",
              query: buildExploreQuery(
                "em-alta",
                "",
                category,
                onlyMyLanguage,
                "all",
                trendingSort
              ),
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-0"
          >
            <TrendingUp className="h-4 w-4 text-amber-700" />
            {t("emptyTrendingTryAll")}
          </Link>
        )}
        {trendingSort !== "trending" && (
          <Link
            href={{
              pathname: "/explorar",
              query: buildExploreQuery(
                "em-alta",
                "",
                category,
                onlyMyLanguage,
                trendingPeriod,
                "trending"
              ),
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-0"
          >
            <SlidersHorizontal className="h-4 w-4 text-amber-700" />
            {t("emptyTrendingTryComposite")}
          </Link>
        )}
        <Link
          href={{ pathname: "/explorar", query: geralQuery }}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50 sm:min-h-0"
        >
          <Globe className="h-4 w-4 text-amber-700" />
          {t("emptyViewAll")}
        </Link>
      </>
    ) : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
            <Compass className="h-3.5 w-3.5" />
            <span>{t("eyebrow")}</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            {query ? t("titleResults", { query }) : t("title")}
          </h1>
          <p className="mt-1 text-sm text-zinc-600">{t("subtitle")}</p>
        </div>

        {user ? (
          <Link
            href="/recipes/new"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 sm:min-h-0"
          >
            <Plus className="h-4 w-4" />
            {t("newFormula")}
          </Link>
        ) : (
          <Link
            href="/cadastro"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 sm:min-h-0"
          >
            {t("signupToPublish")}
          </Link>
        )}
      </div>

      {/* Feed Tabs + Optional Language-Only Toggle (off by default) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3">
        <div
          role="tablist"
          aria-label={t("tabsAria")}
          className="flex flex-wrap items-center gap-2"
        >
          <Link
            href={{ pathname: "/explorar", query: geralQuery }}
            role="tab"
            aria-selected={activeTab === "geral"}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors sm:min-h-0 ${
              activeTab === "geral"
                ? "bg-zinc-900 text-white shadow-sm"
                : "border border-stone-200 bg-white text-zinc-700 hover:bg-stone-50 hover:text-zinc-900"
            }`}
          >
            <Globe className="h-4 w-4" />
            <span>{t("tabAll")}</span>
          </Link>

          {user && (
            <Link
              href={{ pathname: "/explorar", query: seguindoQuery }}
              role="tab"
              aria-selected={activeTab === "seguindo"}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors sm:min-h-0 ${
                activeTab === "seguindo"
                  ? "bg-zinc-900 text-white shadow-sm"
                  : "border border-stone-200 bg-white text-zinc-700 hover:bg-stone-50 hover:text-zinc-900"
              }`}
            >
              <Users className="h-4 w-4" />
              <span>{t("tabFollowing")}</span>
            </Link>
          )}

          <Link
            href={{ pathname: "/explorar", query: emAltaQuery }}
            role="tab"
            aria-selected={activeTab === "em-alta"}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors sm:min-h-0 ${
              activeTab === "em-alta"
                ? "bg-zinc-900 text-white shadow-sm"
                : "border border-stone-200 bg-white text-zinc-700 hover:bg-stone-50 hover:text-zinc-900"
            }`}
          >
            <TrendingUp className="h-4 w-4" />
            <span>{t("tabTrending")}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                activeTab === "em-alta"
                  ? "bg-white/20 text-white"
                  : "bg-amber-50 text-amber-800"
              }`}
            >
              {activeTab === "em-alta"
                ? trendingBadgeLabel[trendingPeriod]
                : t("tabTrendingBadge")}
            </span>
          </Link>
        </div>

        <Link
          href={{
            pathname: "/explorar",
            query: {
              ...toggleLangQuery,
              langOnly: onlyMyLanguage ? "0" : "1",
            },
          }}
          aria-pressed={onlyMyLanguage}
          title={
            onlyMyLanguage ? t("onlyMyLanguageHint") : t("prioritizingLanguage")
          }
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-0 ${
            onlyMyLanguage
              ? "border-amber-400 bg-amber-50 text-amber-950"
              : "border-stone-200 bg-white text-zinc-600 hover:bg-stone-50 hover:text-zinc-900"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              onlyMyLanguage ? "bg-amber-600" : "bg-stone-300"
            }`}
          />
          <span>{t("onlyMyLanguage")}</span>
        </Link>
      </div>

      {/* Trending Period & Ranking Criterion Controls (mobile-first, zero horizontal scroll) */}
      {activeTab === "em-alta" && (
        <section
          aria-label={t("trendingControlsAria")}
          className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 sm:p-4"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Period Filter */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 pr-1 text-xs font-semibold text-zinc-600">
                <Calendar className="h-3.5 w-3.5 text-amber-700" />
                {t("trendingPeriodLabel")}:
              </span>
              {TRENDING_PERIODS.map((periodOption) => {
                const isSelected = trendingPeriod === periodOption;
                return (
                  <Link
                    key={periodOption}
                    href={{
                      pathname: "/explorar",
                      query: buildExploreQuery(
                        "em-alta",
                        "",
                        category,
                        onlyMyLanguage,
                        periodOption,
                        trendingSort
                      ),
                    }}
                    aria-current={isSelected ? "page" : undefined}
                    className={`inline-flex min-h-[44px] items-center rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-0 ${
                      isSelected
                        ? "border-zinc-900 bg-zinc-900 text-white shadow-sm"
                        : "border-stone-200 bg-white text-zinc-700 hover:border-stone-300 hover:bg-stone-100"
                    }`}
                  >
                    {trendingPeriodLabel[periodOption]}
                  </Link>
                );
              })}
            </div>

            {/* Sort / Criterion Filter */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 pr-1 text-xs font-semibold text-zinc-600">
                <SlidersHorizontal className="h-3.5 w-3.5 text-amber-700" />
                {t("trendingSortLabel")}:
              </span>
              {TRENDING_SORTS.map((sortOption) => {
                const isSelected = trendingSort === sortOption;
                const Icon =
                  sortOption === "likes"
                    ? Heart
                    : sortOption === "forks"
                      ? GitFork
                      : sortOption === "bakes"
                        ? Flame
                        : sortOption === "comments"
                          ? MessageSquare
                          : TrendingUp;
                return (
                  <Link
                    key={sortOption}
                    href={{
                      pathname: "/explorar",
                      query: buildExploreQuery(
                        "em-alta",
                        "",
                        category,
                        onlyMyLanguage,
                        trendingPeriod,
                        sortOption
                      ),
                    }}
                    aria-current={isSelected ? "page" : undefined}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-0 ${
                      isSelected
                        ? "border-amber-500 bg-amber-50 text-amber-950 ring-1 ring-amber-500/20"
                        : "border-stone-200 bg-white text-zinc-700 hover:border-stone-300 hover:bg-stone-100"
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isSelected ? "text-amber-700" : "text-zinc-400"
                      }`}
                    />
                    <span>{trendingSortLabel[sortOption]}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          <p className="text-xs leading-relaxed text-zinc-500">
            {trendingSort === "trending"
              ? t("trendingExplainComposite")
              : t("trendingExplainSpecific", {
                  criterion: trendingSortLabel[trendingSort],
                })}
          </p>
        </section>
      )}

      {!status.ready && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-5 text-amber-950">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div className="text-sm">
              <p className="font-semibold">{tCommon("dbNotConnectedTitle")}</p>
              <p className="mt-1">
                {status.reason === "schema"
                  ? tCommon("dbSchemaMissing")
                  : tCommon("dbConnectionFailed")}
              </p>
            </div>
          </div>
        </div>
      )}

      {matchedUsers.length > 0 && (
        <section
          aria-label={t("matchedProfilesAria")}
          className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm"
        >
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
            <Users className="h-3.5 w-3.5 text-amber-700" />
            <span>{t("matchedProfilesTitle")}</span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {matchedUsers.map((profile) => (
              <Link
                key={profile.id}
                href={{
                  pathname: "/perfil/[username]",
                  params: { username: profile.username },
                }}
                className="group flex items-center justify-between gap-3 rounded-lg border border-stone-200 bg-stone-50/60 px-3 py-2.5 transition-colors hover:border-amber-400 hover:bg-amber-50/40"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {profile.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={profile.avatarUrl}
                      alt={profile.name}
                      className="h-9 w-9 shrink-0 rounded-full border border-stone-200 object-cover"
                    />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-stone-200 bg-white text-amber-700">
                      <User className="h-4 w-4" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-zinc-900 group-hover:text-amber-800">
                      {profile.name}
                    </p>
                    <p className="truncate font-mono text-xs text-zinc-500">
                      @{profile.username}
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-400 transition-colors group-hover:text-amber-700" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <RecipeDashboard
        recipes={recipes}
        currentUserId={user?.id ?? null}
        showAuthor
        showForkButton
        initialCategory={category}
        initialSearchQuery={query}
        pageSize={10}
        syncSearchToUrl
        showCreateCta={Boolean(user)}
        emptyTitle={emptyTitle}
        emptyDescription={emptyDescription}
        emptyAction={emptyAction}
      />
    </div>
  );
}
