import type { Metadata } from "next";
import { ArrowLeft, FileText, Shield } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buildHreflangAlternates, type AppLocale } from "@/i18n/routing";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "legal" });
  return {
    title: t("termsMetaTitle"),
    description: t("termsMetaDescription"),
    alternates: buildHreflangAlternates("/termos"),
  };
}

export default async function TermosPage() {
  const t = await getTranslations("legal");

  return (
    <div className="mx-auto max-w-3xl py-4 sm:py-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-800">
              <FileText className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
                {t("termsTitle")}
              </h1>
              <p className="text-xs text-zinc-500">{t("termsSubtitle")}</p>
            </div>
          </div>

          <Link
            href="/privacidade"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100"
          >
            <Shield className="h-3.5 w-3.5 text-amber-700" />
            {t("privacyTitle")}
          </Link>
        </div>

        <div className="mt-6 space-y-5 text-sm leading-relaxed text-zinc-700">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
            {t("termsNotice")}
          </div>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              {t("termsS1Title")}
            </h2>
            <p>{t("termsS1Body")}</p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              {t("termsS2Title")}
            </h2>
            <p>{t("termsS2Body")}</p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              {t("termsS3Title")}
            </h2>
            <p>{t("termsS3Body")}</p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              {t("termsS4Title")}
            </h2>
            <p>{t("termsS4Body")}</p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              {t("termsS5Title")}
            </h2>
            <p>{t("termsS5Body")}</p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              {t("termsS6Title")}
            </h2>
            <p>
              {t("termsS6BodyPrefix")}{" "}
              <Link
                href="/reembolso"
                className="font-medium text-amber-800 underline hover:text-amber-900"
              >
                {t("termsS6Link")}
              </Link>
              {t("termsS6BodySuffix")}
            </p>
          </section>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-stone-200 pt-5">
          <Link
            href="/cadastro"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("backToSignup")}
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50"
          >
            {t("homePage")}
          </Link>
        </div>
      </div>
    </div>
  );
}
