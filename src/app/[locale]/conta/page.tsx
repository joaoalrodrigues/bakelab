import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Database,
  Globe,
  Lock,
  Mail,
  Settings,
  ShieldCheck,
  User,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import {
  buildHreflangAlternates,
  buildLocalizedPath,
  type AppLocale,
} from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth";
import {
  FREE_MAX_PRIVATE_RECIPES,
  isDemoPlanSwitcherEnabled,
  isProPlan,
} from "@/lib/constants";
import { formatLongDate } from "@/lib/locale-format";
import { getPrivateAccountDetails } from "@/lib/profile-data";
import { CurrencySettingsForm } from "@/components/CurrencySettingsForm";
import { BakeryBrandingForm } from "@/components/BakeryBrandingForm";
import { ProExportMenu } from "@/components/ProExportMenu";
import { PlanSettingsForm } from "@/components/PlanSettingsForm";
import { SubscriptionPortalButton } from "@/components/SubscriptionPortalButton";
import { LanguagePreferencesForm } from "@/components/LanguagePreferencesForm";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "account" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: buildHreflangAlternates("/conta"),
  };
}

export default async function AccountSettingsPage({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}) {
  const [{ locale }, currentUser, t, tCommon, tBranding] = await Promise.all([
    params,
    getCurrentUser(),
    getTranslations("account"),
    getTranslations("common"),
    getTranslations("branding"),
  ]);

  if (!currentUser) {
    redirect(buildLocalizedPath(locale, "/login?next=/conta"));
  }

  const { status, account } = await getPrivateAccountDetails(currentUser.id);

  if (!status.ready) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-6 text-sm text-amber-950">
        <div className="flex items-start gap-3">
          <Database className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">{tCommon("dbNotConnectedTitle")}</p>
            <p className="mt-1">
              {status.reason === "schema"
                ? tCommon("dbSchemaMissing")
                : tCommon("dbConnectionFailed")}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!account) {
    redirect(buildLocalizedPath(locale, "/login?next=/conta"));
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
            <Settings className="h-3.5 w-3.5" />
            <span>{t("eyebrow")}</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            {t("title")}
          </h1>
          <p className="mt-1 text-sm text-zinc-600">{t("subtitle")}</p>
        </div>

        <Link
          href={{
            pathname: "/perfil/[username]",
            params: { username: account.username },
          }}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 shadow-sm transition-colors hover:bg-stone-50 sm:min-h-0 sm:text-sm"
        >
          <User className="h-4 w-4 text-amber-700" />
          {t("viewPublicProfile")}
        </Link>
      </div>

      {/* Private Account Details Card */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-700" />
            <h2 className="text-sm font-semibold text-zinc-900">
              {t("detailsTitle")}
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-zinc-600">
            <Lock className="h-3 w-3 text-zinc-500" />
            {t("onlyYou")}
          </span>
        </div>

        <dl className="divide-y divide-stone-100 px-5 text-sm">
          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {t("fieldName")}
            </dt>
            <dd className="font-medium text-zinc-900">{account.name}</dd>
          </div>

          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {t("fieldUsername")}
            </dt>
            <dd className="font-mono text-zinc-800">@{account.username}</dd>
          </div>

          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              <Mail className="h-3.5 w-3.5 text-amber-700" />
              {t("fieldEmail")}
            </dt>
            <dd className="flex flex-col items-start gap-1 sm:items-end">
              <span className="font-mono text-zinc-900">{account.email}</span>
              <span className="text-[11px] text-zinc-500">
                {t("fieldEmailHint")}
              </span>
            </dd>
          </div>

          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              <Calendar className="h-3.5 w-3.5 text-zinc-400" />
              {t("fieldCreatedAt")}
            </dt>
            <dd className="text-zinc-700">
              {formatLongDate(account.createdAt, locale, "UTC")}
            </dd>
          </div>
        </dl>
      </section>

      {/* Language & Discovery Preferences */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">
              {t("prefsTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">{t("prefsDesc")}</p>
          </div>
        </div>
        <div className="p-5">
          <LanguagePreferencesForm
            initialLocale={account.locale}
            initialOnlyMyLanguage={account.onlyMyLanguage}
          />
        </div>
      </section>

      {/* Plan Settings */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">
              {t("planTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {isDemoPlanSwitcherEnabled() ? t("planDescDemo") : t("planDesc")}
            </p>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
              account.plan === "PRO"
                ? "border-amber-300 bg-amber-100 text-amber-900"
                : "border-stone-200 bg-white text-zinc-700"
            }`}
          >
            {account.plan}
          </span>
        </div>

        <div className="p-5">
          {isDemoPlanSwitcherEnabled() ? (
            <div className="space-y-4">
              <PlanSettingsForm initialPlan={account.plan} />
              <div className="flex justify-end border-t border-stone-100 pt-3">
                <Link
                  href="/planos"
                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 hover:text-amber-800 hover:underline"
                >
                  {t("viewPlansPage")}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1 text-xs text-zinc-600">
                <p>
                  {account.plan === "PRO" ? t("planProInfo") : t("planFreeInfo")}
                </p>
                {account.subscriptionStatus === "trialing" &&
                  account.trialEndsAt && (
                    <p className="font-medium text-amber-800">
                      {t("subscriptionTrialEnds", {
                        date: formatLongDate(account.trialEndsAt, locale, "UTC"),
                      })}
                    </p>
                  )}
                {account.subscriptionStatus === "past_due" && (
                  <p className="font-medium text-rose-700">
                    {t("subscriptionPastDue")}
                  </p>
                )}
                {account.plan === "PRO" &&
                  account.cancelAtPeriodEnd &&
                  account.stripeCurrentPeriodEnd && (
                    <p className="font-medium text-amber-800">
                      {t("subscriptionCancelsAt", {
                        date: formatLongDate(
                          account.stripeCurrentPeriodEnd,
                          locale,
                          "UTC"
                        ),
                      })}
                    </p>
                  )}
                {account.plan === "PRO" &&
                  !account.cancelAtPeriodEnd &&
                  account.subscriptionStatus === "active" &&
                  account.stripeCurrentPeriodEnd && (
                    <p className="text-zinc-500">
                      {t("subscriptionRenewsAt", {
                        date: formatLongDate(
                          account.stripeCurrentPeriodEnd,
                          locale,
                          "UTC"
                        ),
                      })}
                    </p>
                  )}
                {account.plan === "PRO" && (
                  <Link
                    href="/insumos"
                    className="inline-flex shrink-0 items-center gap-1 pt-0.5 font-semibold text-amber-800 hover:underline"
                  >
                    {t("openIngredients")}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
              <SubscriptionPortalButton
                plan={account.plan}
                hasStripeCustomer={account.hasStripeCustomer}
              />
            </div>
          )}
        </div>
      </section>

      {/* Currency & Cost Preferences */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-900">
                {t("currencyTitle")}
              </h2>
              <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                {tCommon("pro")}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500">{t("currencyDesc")}</p>
          </div>
        </div>

        <div className="space-y-3 p-5">
          {account.plan !== "PRO" && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
              {t("currencyProNote")}
            </div>
          )}
          <CurrencySettingsForm initialCurrency={account.currency} />
        </div>
      </section>

      {/* Bakery Branding & Custom Print Sheet (PRO) */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-900">
                {tBranding("sectionTitle")}
              </h2>
              <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                {tCommon("pro")}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500">
              {tBranding("sectionDesc")}
            </p>
          </div>
        </div>

        <div className="p-5">
          <BakeryBrandingForm
            initialBakeryName={account.bakeryName}
            initialBakeryLogoUrl={account.bakeryLogoUrl}
            isPro={account.plan === "PRO"}
          />
        </div>
      </section>

      {/* Formula Privacy Overview */}
      <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">
              {t("privacyTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600">{t("privacyDesc")}</p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:underline"
          >
            {t("manageRecipes")}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div
            className={`rounded-xl border p-4 ${
              !isProPlan(account.plan) &&
              account.privateRecipesCount >= FREE_MAX_PRIVATE_RECIPES
                ? "border-amber-300 bg-amber-50/70"
                : "border-stone-200 bg-stone-50/70"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-zinc-700">
                  <Lock className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-zinc-900">
                    {tCommon("privatePlural")}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {t("privateRecipesDesc")}
                  </p>
                </div>
              </div>
              <span className="shrink-0 font-mono text-xl font-bold text-zinc-900 tabular-nums">
                {isProPlan(account.plan)
                  ? account.privateRecipesCount
                  : `${account.privateRecipesCount} / ${FREE_MAX_PRIVATE_RECIPES}`}
              </span>
            </div>
            {!isProPlan(account.plan) && (
              <div className="mt-3 space-y-1.5">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-200/90">
                  <div
                    className={`h-full rounded-full ${
                      account.privateRecipesCount >= FREE_MAX_PRIVATE_RECIPES
                        ? "bg-amber-600"
                        : "bg-zinc-700"
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (account.privateRecipesCount /
                            FREE_MAX_PRIVATE_RECIPES) *
                            100
                        )
                      )}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-zinc-600">
                  {account.privateRecipesCount >= FREE_MAX_PRIVATE_RECIPES
                    ? t("privateLimitReached", {
                        limit: FREE_MAX_PRIVATE_RECIPES,
                      })
                    : t("privateLimitHint", {
                        limit: FREE_MAX_PRIVATE_RECIPES,
                      })}
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-200 bg-white text-emerald-700">
                <Globe className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-semibold text-zinc-900">
                  {tCommon("publicPlural")}
                </p>
                <p className="text-[11px] text-zinc-500">
                  {t("publicRecipesDesc")}
                </p>
              </div>
            </div>
            <span className="font-mono text-xl font-bold text-emerald-900 tabular-nums">
              {account.publicRecipesCount}
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3 text-xs text-zinc-500">
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-amber-700" />
            {t("editAvatarHint")}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <ProExportMenu variant="backup" isPro={account.plan === "PRO"} />
            <Link
              href={{
                pathname: "/perfil/[username]",
                params: { username: account.username },
              }}
              className="font-medium text-zinc-700 hover:text-amber-800 hover:underline"
            >
              {t("editAvatarLink")}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
