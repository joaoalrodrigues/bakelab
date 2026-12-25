import Image from "next/image";
import NextLink from "next/link";
import {
  ArrowRight,
  BookOpen,
  Compass,
  Flame,
  History,
  Percent,
  Scale,
  User,
  UserRound,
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

  const features = [
    {
      key: "versions",
      icon: History,
      title: t("landingCard1Title"),
      description: t("landingCard1Desc"),
      span: "lg:col-span-2",
    },
    {
      key: "percentage",
      icon: Percent,
      title: t("landingCard2Title"),
      description: t("landingCard2Desc"),
      span: "lg:col-span-2",
    },
    {
      key: "diary",
      icon: Flame,
      title: t("landingCard3Title"),
      description: t("landingCard3Desc"),
      span: "lg:col-span-2",
    },
    {
      key: "community",
      icon: Compass,
      title: t("landingCard4Title"),
      description: t("landingCard4Desc"),
      span: "lg:col-span-3",
    },
    {
      key: "profile",
      icon: UserRound,
      title: t("landingCard5Title"),
      description: t("landingCard5Desc"),
      span: "sm:col-span-2 lg:col-span-3",
    },
  ];

  return (
    <div className="space-y-12 py-2 sm:space-y-14">
      {/* Hero + Inline Sign-Up Card */}
      <section className="grid items-center gap-8 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-8 lg:grid-cols-12 lg:gap-10 lg:p-10">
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
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-200/90 bg-amber-50/90 px-3 py-1 text-xs font-medium text-amber-900">
              <Wheat className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span>{t("landingBadge")}</span>
            </div>
          </div>

          <div className="space-y-3.5">
            <h1 className="text-3xl font-bold tracking-tight text-zinc-900 sm:text-4xl lg:text-[2.7rem] lg:leading-[1.12]">
              {t("landingTitle")}
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-zinc-600">
              {t("landingSubtitlePrefix")}{" "}
              <strong className="font-semibold text-zinc-900">
                {t("landingSubtitleHighlight")}
              </strong>
              {t("landingSubtitleSuffix")}
            </p>
          </div>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
            <Link
              href="/cadastro"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 sm:w-auto"
            >
              <span>{t("landingCtaStart")}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/explorar"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-5 py-2.5 text-sm font-medium text-zinc-800 shadow-sm transition-colors hover:border-amber-400/70 hover:bg-stone-50 sm:w-auto"
            >
              <Compass className="h-4 w-4 text-amber-700" />
              <span>{t("landingCtaExplore")}</span>
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-0.5 text-sm">
            <Link
              href="/login"
              className="font-medium text-zinc-600 transition-colors hover:text-zinc-900"
            >
              {t("landingCtaLogin")}
            </Link>
            <NextLink
              href="/pricing"
              className="text-xs text-zinc-500 underline-offset-4 transition-colors hover:text-amber-800 hover:underline"
            >
              {t("landingPricingLink")}
            </NextLink>
          </div>
        </div>

        {/* Right: Quick Registration Card */}
        <div
          id="cadastro"
          className="rounded-xl border border-stone-200 bg-stone-50/60 p-5 sm:p-6 lg:col-span-5"
        >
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

      {/* Features Grid */}
      <section className="space-y-5">
        <div className="max-w-2xl space-y-1.5">
          <p className="text-xs font-semibold tracking-wider text-amber-800 uppercase">
            {t("landingFeaturesEyebrow")}
          </p>
          <h2 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
            {t("landingFeaturesTitle")}
          </h2>
          <p className="text-sm leading-relaxed text-zinc-600">
            {t("landingFeaturesSubtitle")}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {features.map(({ key, icon: Icon, title, description, span }) => (
            <article
              key={key}
              className={`rounded-xl border border-stone-200 bg-white p-5 shadow-sm transition-colors hover:border-amber-400/70 ${span}`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-200/80 bg-amber-50 text-amber-700">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold tracking-tight text-zinc-900">
                {title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
                {description}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Community Recipes Showcase */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">
              {t("landingFeaturedTitle")}
            </h2>
            <p className="text-sm text-zinc-600">
              {t("landingFeaturedSubtitle")}
            </p>
          </div>
          <Link
            href="/explorar"
            className="inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-amber-800 hover:underline sm:min-h-0"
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
                  className="group flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-4 shadow-sm transition-all hover:border-amber-500/60"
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
                          <History className="h-3 w-3 text-amber-700" />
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

      {/* Final Conversion CTA */}
      <section className="rounded-2xl border border-stone-200 bg-white px-6 py-10 text-center shadow-sm sm:px-10 sm:py-12">
        <Image
          src="/images/icon.png"
          alt={tCommon("appName")}
          width={512}
          height={512}
          className="mx-auto h-12 w-12 object-contain"
        />
        <h2 className="mx-auto mt-4 max-w-xl text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
          {t("landingFinalTitle")}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-zinc-600 sm:text-base">
          {t("landingFinalSubtitle")}
        </p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row sm:items-center">
          <Link
            href="/cadastro"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 sm:w-auto"
          >
            <span>{t("landingFinalCta")}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/explorar"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-5 py-2.5 text-sm font-medium text-zinc-800 transition-colors hover:border-amber-400/70 hover:bg-stone-50 sm:w-auto"
          >
            <Compass className="h-4 w-4 text-amber-700" />
            <span>{t("landingCtaExplore")}</span>
          </Link>
        </div>
        <div className="mt-6">
          <NextLink
            href="/pricing"
            className="inline-flex min-h-[44px] items-center text-xs text-zinc-500 underline-offset-4 transition-colors hover:text-amber-800 hover:underline sm:min-h-0"
          >
            {t("landingPricingLink")}
          </NextLink>
        </div>
      </section>
    </div>
  );
}
