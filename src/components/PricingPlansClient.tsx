"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Coins,
  ExternalLink,
  Loader2,
  Lock,
  Sparkles,
  Thermometer,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { UserPlan } from "@/lib/constants";
import {
  formatPlanPrice,
  PRO_TRIAL_DAYS,
  type BillingCycle,
  type ResolvedProPricing,
} from "@/lib/pricing-plans";

interface PricingPlansClientProps {
  pricing: ResolvedProPricing;
  isAuthenticated: boolean;
  currentPlan: UserPlan | null;
  hasStripeCustomer: boolean;
  stripeConfiguredByCycle: Record<BillingCycle, boolean>;
  priceIdsByCycle: Record<BillingCycle, string | null>;
  checkoutState: "success" | "canceled" | null;
  justUpgraded?: boolean;
  freeMaxPrivateRecipes: number;
}

export function PricingPlansClient({
  pricing,
  isAuthenticated,
  currentPlan,
  hasStripeCustomer,
  stripeConfiguredByCycle,
  priceIdsByCycle,
  checkoutState,
  justUpgraded = false,
  freeMaxPrivateRecipes,
}: PricingPlansClientProps) {
  const router = useRouter();
  const t = useTranslations("pricing");
  const tHome = useTranslations("home");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;

  useEffect(() => {
    if (justUpgraded) {
      router.refresh();
    }
  }, [justUpgraded, router]);

  const [cycle, setCycle] = useState<BillingCycle>("yearly");
  const [isLoading, setIsLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { currency } = pricing;
  const isProUser = currentPlan === "PRO";
  const displayedAmount =
    cycle === "yearly" ? pricing.yearlyMonthlyEquivalent : pricing.monthlyAmount;
  const isCheckoutReady = stripeConfiguredByCycle[cycle];

  const freeFeatures = [
    tHome("landingFreeItem1"),
    tHome("landingFreeItem2"),
    tHome("landingFreeItem3"),
    tHome("landingFreeItem4"),
    tHome("landingFreeItem5"),
    tHome("landingFreeItem6"),
  ];

  const proPillars = [
    {
      key: "finance",
      icon: Coins,
      title: tHome("landingProPillarFinanceTitle"),
      items: [
        tHome("landingProPillarFinance1"),
        tHome("landingProPillarFinance2"),
        tHome("landingProPillarFinance3"),
      ],
    },
    {
      key: "production",
      icon: ClipboardList,
      title: tHome("landingProPillarProductionTitle"),
      items: [
        tHome("landingProPillarProduction1"),
        tHome("landingProPillarProduction2"),
      ],
    },
    {
      key: "lab",
      icon: Thermometer,
      title: tHome("landingProPillarLabTitle"),
      items: [
        tHome("landingProPillarLab1"),
        tHome("landingProPillarLab2"),
        tHome("landingProPillarLab3"),
      ],
    },
  ];

  const faqs = [
    {
      q: t("faq1Q"),
      a: t("faq1A", { days: PRO_TRIAL_DAYS }),
    },
    {
      q: t("faq2Q"),
      a: t("faq2A", { limit: freeMaxPrivateRecipes }),
    },
    {
      q: t("faq3Q"),
      a: t("faq3A", { savings: pricing.yearlySavingsPct }),
    },
    {
      q: t("faq4Q"),
      a: t("faq4A"),
    },
  ];

  async function handleStartCheckout() {
    setActionError(null);
    setIsLoading(true);
    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          priceId: priceIdsByCycle[cycle] ?? undefined,
          cycle,
          currency,
          locale,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!response.ok || !data.url) {
        setActionError(data.error ?? t("checkoutErrorFallback"));
        return;
      }
      window.location.assign(data.url);
    } catch {
      setActionError(t("checkoutErrorFallback"));
    } finally {
      setIsLoading(false);
    }
  }

  async function handleOpenPortal() {
    setActionError(null);
    setIsLoading(true);
    try {
      const response = await fetch("/api/stripe/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!response.ok || !data.url) {
        setActionError(data.error ?? t("portalErrorFallback"));
        return;
      }
      window.location.assign(data.url);
    } catch {
      setActionError(t("portalErrorFallback"));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-12 py-2 sm:space-y-14">
      {/* Checkout return banners */}
      {checkoutState === "success" && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 p-4 text-sm text-emerald-950 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div>
              <p className="font-semibold">{t("checkoutSuccessTitle")}</p>
              <p className="mt-0.5 text-xs text-emerald-900/90">
                {t("checkoutSuccessDesc")}
              </p>
            </div>
          </div>
          <Link
            href="/conta"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-900 sm:min-h-0"
          >
            {t("goToAccount")}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {checkoutState === "canceled" && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-950"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">{t("checkoutCanceledTitle")}</p>
            <p className="mt-0.5 text-xs text-amber-900/90">
              {t("checkoutCanceledDesc")}
            </p>
          </div>
        </div>
      )}

      {/* Header + Billing Cycle Toggle */}
      <section className="mx-auto max-w-2xl space-y-5 text-center">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/90 bg-amber-50/90 px-3 py-1 text-xs font-semibold text-amber-900">
          <Sparkles className="h-3.5 w-3.5 text-amber-700" />
          <span>{t("eyebrow", { days: PRO_TRIAL_DAYS })}</span>
        </div>

        <div className="space-y-2.5">
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 sm:text-4xl">
            {t("title")}
          </h1>
          <p className="text-sm leading-relaxed text-zinc-600 sm:text-base">
            {t("subtitle")}
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl border border-stone-200 bg-stone-100/90 p-1">
          <button
            type="button"
            onClick={() => {
              setCycle("monthly");
              setActionError(null);
            }}
            aria-pressed={cycle === "monthly"}
            className={`min-h-[44px] rounded-lg px-4 py-2 text-xs font-semibold transition-colors sm:min-h-0 sm:text-sm ${
              cycle === "monthly"
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            {t("cycleMonthly")}
          </button>
          <button
            type="button"
            onClick={() => {
              setCycle("yearly");
              setActionError(null);
            }}
            aria-pressed={cycle === "yearly"}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors sm:min-h-0 sm:text-sm ${
              cycle === "yearly"
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <span>{t("cycleYearly")}</span>
            {pricing.yearlySavingsPct > 0 && (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                {t("savePctBadge", { pct: pricing.yearlySavingsPct })}
              </span>
            )}
          </button>
        </div>
      </section>

      {/* 2 Plan Cards */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* FREE Card */}
        <article className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-7 lg:col-span-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-zinc-900">
                  {tHome("landingFreeTitle")}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {tHome("landingFreeTagline")}
                </p>
              </div>
              {currentPlan === "FREE" ? (
                <span className="rounded-full border border-stone-300 bg-stone-50 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700">
                  {t("currentPlanBadge")}
                </span>
              ) : (
                <span className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600">
                  {tHome("landingFreeBadge")}
                </span>
              )}
            </div>

            <div className="mt-5 flex items-baseline gap-1.5">
              <span className="font-mono text-4xl font-bold tracking-tight text-zinc-900 tabular-nums">
                {formatPlanPrice(0, currency, { showDecimals: false })}
              </span>
              <span className="text-sm text-zinc-500">{t("perMonth")}</span>
            </div>
            <p className="mt-1 text-xs text-zinc-500">{t("freeBillingNote")}</p>

            <ul className="mt-6 space-y-3 border-t border-stone-100 pt-5 text-sm leading-relaxed text-zinc-700">
              {freeFeatures.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-7 border-t border-stone-100 pt-5">
            {isAuthenticated ? (
              <Link
                href="/"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-900 transition-colors hover:bg-stone-50"
              >
                {currentPlan === "FREE" ? t("openMyNotebook") : t("backToNotebook")}
              </Link>
            ) : (
              <Link
                href="/cadastro"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-900 transition-colors hover:bg-stone-50"
              >
                <span>{t("startFreeCta")}</span>
                <ArrowRight className="h-4 w-4 text-zinc-500" />
              </Link>
            )}
          </div>
        </article>

        {/* PRO Card */}
        <article className="flex flex-col justify-between rounded-2xl border border-amber-300/90 bg-gradient-to-b from-amber-50/70 via-white to-white p-6 shadow-sm sm:p-7 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-zinc-900">
                    {tHome("landingProTitle")}
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-950">
                    <Sparkles className="h-3 w-3 text-amber-700" />
                    {tCommon("pro")}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-zinc-600">
                  {tHome("landingProTagline")}
                </p>
              </div>
              {isProUser ? (
                <span className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                  {t("currentPlanBadge")}
                </span>
              ) : (
                <span className="rounded-full border border-amber-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                  {t("trialBadge", { days: PRO_TRIAL_DAYS })}
                </span>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-baseline gap-2">
              <span className="font-mono text-4xl font-bold tracking-tight text-zinc-900 tabular-nums">
                {formatPlanPrice(displayedAmount, currency)}
              </span>
              <span className="text-sm text-zinc-600">{t("perMonth")}</span>
              {cycle === "yearly" && (
                <span className="rounded-md bg-amber-100/80 px-2 py-0.5 text-xs font-medium text-amber-900">
                  {t("billedYearly", {
                    total: formatPlanPrice(pricing.yearlyAmount, currency, {
                      showDecimals: false,
                    }),
                  })}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-zinc-600">
              {t("proBillingNote", { days: PRO_TRIAL_DAYS })}
            </p>

            <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-amber-900">
              {tHome("landingProEverythingFree")}
            </p>

            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {proPillars.map(({ key, icon: Icon, title, items }) => (
                <div
                  key={key}
                  className="rounded-xl border border-amber-200/70 bg-white/90 p-3.5"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-900">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                    <span>{title}</span>
                  </div>
                  <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-zinc-700">
                    {items.map((item) => (
                      <li key={item} className="flex items-start gap-1.5">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center gap-2 rounded-lg border border-stone-200/80 bg-white/80 px-3 py-2 text-xs text-zinc-600">
              <Lock className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span>{t("proExtraPrivateAndPrivacy")}</span>
            </div>
          </div>

          <div className="mt-7 space-y-2.5 border-t border-amber-200/70 pt-5">
            {actionError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{actionError}</span>
              </div>
            )}

            {isProUser ? (
              hasStripeCustomer ? (
                <button
                  type="button"
                  onClick={handleOpenPortal}
                  disabled={isLoading}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-60"
                >
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ExternalLink className="h-4 w-4" />
                  )}
                  <span>{t("manageSubscriptionCta")}</span>
                </button>
              ) : (
                <Link
                  href="/conta"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800"
                >
                  <span>{t("goToAccount")}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )
            ) : isAuthenticated ? (
              <button
                type="button"
                onClick={handleStartCheckout}
                disabled={isLoading}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-60"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4 text-amber-300" />
                )}
                <span>
                  {t("startTrialCta", { days: PRO_TRIAL_DAYS })}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <Link
                href={{ pathname: "/cadastro", query: { next: "/planos" } }}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                <span>{t("signupForTrialCta", { days: PRO_TRIAL_DAYS })}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}

            {!isProUser && !isCheckoutReady && (
              <p className="text-center text-[11px] text-amber-900/90">
                {t("stripeNotReadyHint")}
              </p>
            )}
          </div>
        </article>
      </section>

      {/* FAQ Section */}
      <section className="mx-auto max-w-3xl space-y-5">
        <div className="space-y-1 text-center">
          <h2 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
            {t("faqTitle")}
          </h2>
          <p className="text-sm text-zinc-600">{t("faqSubtitle")}</p>
        </div>

        <div className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
          {faqs.map((item) => (
            <details key={item.q} className="group">
              <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-zinc-900 transition-colors hover:bg-stone-50">
                <span>{item.q}</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-open:rotate-180" />
              </summary>
              <div className="px-5 pb-4 text-sm leading-relaxed text-zinc-600">
                {item.a}
              </div>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
