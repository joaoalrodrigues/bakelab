import type { Metadata } from "next";
import { ArrowLeft, Mail, RotateCcw, Sparkles } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buildHreflangAlternates, type AppLocale } from "@/i18n/routing";
import { PRO_TRIAL_DAYS } from "@/lib/pricing-plans";

const SUPPORT_EMAIL = "contato@fornolab.app";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "infoPages" });
  return {
    title: t("refundMetaTitle"),
    description: t("refundMetaDescription"),
    alternates: buildHreflangAlternates("/reembolso"),
  };
}

export default async function ReembolsoPage() {
  const t = await getTranslations("infoPages");

  return (
    <div className="mx-auto max-w-3xl py-4 sm:py-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-800">
              <RotateCcw className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
                {t("refundTitle")}
              </h1>
              <p className="text-xs text-zinc-500">{t("refundSubtitle")}</p>
            </div>
          </div>

          <Link
            href="/planos"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-700" />
            {t("refundViewPlans")}
          </Link>
        </div>

        <div className="mt-6 space-y-5 text-sm leading-relaxed text-zinc-700">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
            {t("refundNotice", { days: PRO_TRIAL_DAYS })}
          </div>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              {t("refundS1Title", { days: PRO_TRIAL_DAYS })}
            </h2>
            <p>{t("refundS1Body", { days: PRO_TRIAL_DAYS })}</p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              {t("refundS2Title")}
            </h2>
            <p>
              {t("refundS2BodyPrefix")}{" "}
              <Link
                href="/conta"
                className="font-medium text-amber-800 underline hover:text-amber-900"
              >
                {t("refundS2AccountLink")}
              </Link>
              {t("refundS2BodySuffix")}
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              {t("refundS3Title")}
            </h2>
            <p>{t("refundS3Body")}</p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              {t("refundS4Title")}
            </h2>
            <p>
              {t("refundS4BodyPrefix")}{" "}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="inline-flex items-center gap-1 font-medium text-amber-800 underline hover:text-amber-900"
              >
                <Mail className="h-3.5 w-3.5" />
                {SUPPORT_EMAIL}
              </a>
              {t("refundS4BodySuffix")}
            </p>
          </section>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-stone-200 pt-5">
          <Link
            href="/contato"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            <Mail className="h-4 w-4" />
            {t("refundContactCta")}
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("homePage")}
          </Link>
        </div>
      </div>
    </div>
  );
}
