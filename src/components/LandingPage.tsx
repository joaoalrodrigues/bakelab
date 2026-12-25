import Image from "next/image";
import {
  ArrowRight,
  BookOpen,
  Compass,
  Flame,
  GitCommitHorizontal,
  History,
  Percent,
  Scale,
  User,
  Wheat,
} from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import { normalizeCategoryKey } from "@/lib/categories";
import { formatGrams } from "@/lib/formula";
import type { DashboardRecipeItem } from "@/lib/recipes-data";
import { SignupForm } from "@/components/AuthForms";

interface LandingPageProps {
  featuredRecipes: DashboardRecipeItem[];
}

export async function LandingPage({ featuredRecipes }: LandingPageProps) {
  const [locale, t, tCat, tCommon] = await Promise.all([
    getLocale(),
    getTranslations("home"),
    getTranslations("categories"),
    getTranslations("common"),
  ]);
  const intlLocale = getIntlLocale(locale as AppLocale);

  return (
    <div className="space-y-10 py-2">
      {/* GitHub-inspired Hero + Inline Sign-Up CTA */}
      <section className="grid items-center gap-8 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8 lg:grid-cols-12 lg:gap-10 lg:p-10">
        {/* Left: Value Proposition */}
        <div className="space-y-6 lg:col-span-7">
          <div className="space-y-4">
            <Image
              src="/images/logo-light.png"
              alt={tCommon("appName")}
              width={856}
              height={256}
              priority
              className="h-10 w-auto object-contain mix-blend-multiply sm:h-11"
            />
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900">
              <Wheat className="h-3.5 w-3.5 text-amber-700" />
              <span>{t("landingBadge")}</span>
            </div>
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl font-bold tracking-tight text-zinc-900 sm:text-4xl lg:text-[2.6rem] lg:leading-[1.12]">
              {t("landingTitle")}
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-zinc-600">
              {t("landingSubtitlePrefix")}{" "}
              <strong className="font-semibold text-zinc-800">
                {t("landingSubtitleHighlight")}
              </strong>
              {t("landingSubtitleSuffix")}
            </p>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="rounded-xl border border-stone-200/80 bg-stone-50/70 p-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                <Percent className="h-4 w-4 text-amber-700" />
                {t("landingCard1Title")}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                {t("landingCard1Desc")}
              </p>
            </div>

            <div className="rounded-xl border border-stone-200/80 bg-stone-50/70 p-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                <Scale className="h-4 w-4 text-amber-700" />
                {t("landingCard2Title")}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                {t("landingCard2Desc")}
              </p>
            </div>

            <div className="rounded-xl border border-stone-200/80 bg-stone-50/70 p-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                <History className="h-4 w-4 text-amber-700" />
                {t("landingCard3Title")}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                {t("landingCard3Desc")}
              </p>
            </div>

            <div className="rounded-xl border border-stone-200/80 bg-stone-50/70 p-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                <Flame className="h-4 w-4 text-amber-700" />
                {t("landingCard4Title")}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                {t("landingCard4Desc")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/explorar"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 shadow-sm transition-colors hover:bg-stone-50 sm:min-h-0"
            >
              <Compass className="h-4 w-4 text-amber-700" />
              {t("landingCtaExplore")}
              <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
            </Link>
            <Link
              href="/login"
              className="text-sm font-medium text-zinc-600 hover:text-zinc-900"
            >
              {t("landingCtaLogin")}
            </Link>
          </div>
        </div>

        {/* Right: Quick Registration Card */}
        <div className="rounded-xl border border-stone-200 bg-stone-50/50 p-5 sm:p-6 lg:col-span-5">
          <div className="mb-4">
            <h2 className="text-lg font-bold tracking-tight text-zinc-900">
              {t("landingSignupTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {t("landingSignupSubtitle")}
            </p>
          </div>
          <SignupForm compact />
        </div>
      </section>

      {/* Community Recipes Showcase */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-zinc-900">
              {t("landingFeaturedTitle")}
            </h2>
            <p className="text-sm text-zinc-600">
              {t("landingFeaturedSubtitle")}
            </p>
          </div>
          <Link
            href="/explorar"
            className="inline-flex items-center gap-1 text-sm font-semibold text-amber-800 hover:underline"
          >
            {t("landingViewAll")}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {featuredRecipes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 bg-white/70 p-8 text-center text-sm text-zinc-500">
            {t("landingFeaturedEmpty")}
          </div>
        ) : (
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {featuredRecipes.map((recipe) => {
              const catKey = normalizeCategoryKey(recipe.category);
              const categoryLabel = catKey ? tCat(catKey) : recipe.category;
              return (
                <article
                  key={recipe.id}
                  className="group flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-4 shadow-sm transition-all hover:border-amber-600/50"
                >
                  <div>
                    <Link
                      href={{
                        pathname: "/recipes/[id]",
                        params: { id: recipe.id },
                      }}
                      className="block"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                          {categoryLabel}
                        </span>
                        <span
                          title={t("landingVersionTooltip", {
                            version: recipe.currentVersionNumber,
                          })}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900"
                        >
                          <GitCommitHorizontal className="h-3 w-3 text-amber-700" />
                          <span>
                            {t("landingVersionBadge")}{" "}
                            <span className="font-mono">
                              v{recipe.currentVersionNumber}
                            </span>
                          </span>
                        </span>
                      </div>

                      <h3 className="mt-2.5 text-base font-semibold tracking-tight text-zinc-900 group-hover:text-amber-800">
                        {recipe.title}
                      </h3>
                    </Link>

                    {recipe.authorUsername && (
                      <Link
                        href={{
                          pathname: "/perfil/[username]",
                          params: { username: recipe.authorUsername },
                        }}
                        className="mt-1 inline-flex items-center gap-1 font-mono text-xs text-zinc-500 transition-colors hover:text-amber-800 hover:underline"
                      >
                        <User className="h-3 w-3 text-zinc-400" />
                        <span>@{recipe.authorUsername}</span>
                      </Link>
                    )}

                    {recipe.latestCommitMessage && (
                      <Link
                        href={{
                          pathname: "/recipes/[id]",
                          params: { id: recipe.id },
                        }}
                        className="block"
                      >
                        <p className="mt-2 line-clamp-2 text-xs text-zinc-600">
                          {recipe.latestCommitMessage}
                        </p>
                      </Link>
                    )}
                  </div>

                  <Link
                    href={{
                      pathname: "/recipes/[id]",
                      params: { id: recipe.id },
                    }}
                    className="mt-4 flex items-center justify-between border-t border-stone-100 pt-2.5 text-xs text-zinc-500 tabular-nums hover:text-zinc-700"
                  >
                    <span className="inline-flex items-center gap-1 font-medium text-zinc-700">
                      <Scale className="h-3.5 w-3.5 text-zinc-400" />
                      {formatGrams(recipe.totalWeightGrams, {
                        locale: intlLocale,
                      })}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5 text-zinc-400" />
                      {t("landingItemsCount", { count: recipe.ingredientCount })}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Flame className="h-3.5 w-3.5 text-zinc-400" />
                      {tCommon("bakesCount", { count: recipe.bakeLogsCount })}
                    </span>
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
