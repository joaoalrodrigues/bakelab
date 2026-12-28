import type { Metadata } from "next";
import {
  ArrowLeft,
  ArrowUpRight,
  Instagram,
  Mail,
  Sparkles,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buildHreflangAlternates, type AppLocale } from "@/i18n/routing";

const SUPPORT_EMAIL = "contato@fornolab.app";
const INSTAGRAM_URL = "https://instagram.com/fornolab.app";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "infoPages" });
  return {
    title: t("contactMetaTitle"),
    description: t("contactMetaDescription"),
    alternates: buildHreflangAlternates("/contato"),
  };
}

export default async function ContatoPage() {
  const t = await getTranslations("infoPages");

  return (
    <div className="mx-auto max-w-3xl py-4 sm:py-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex items-center gap-2.5 border-b border-stone-200 pb-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-800">
            <Mail className="h-4 w-4" />
          </span>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
              {t("contactTitle")}
            </h1>
            <p className="text-xs text-zinc-500">{t("contactSubtitle")}</p>
          </div>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-zinc-600">
          {t("contactIntro")}
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="group flex flex-col justify-between rounded-xl border border-stone-200 bg-stone-50/70 p-5 transition-colors hover:border-amber-400/70 hover:bg-amber-50/30"
          >
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-200 bg-white text-amber-700">
                <Mail className="h-5 w-5" />
              </div>
              <h2 className="mt-3 text-sm font-semibold text-zinc-900">
                {t("contactEmailTitle")}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                {t("contactEmailDesc")}
              </p>
            </div>
            <p className="mt-4 break-all font-mono text-xs font-semibold text-amber-800 group-hover:underline">
              {SUPPORT_EMAIL}
            </p>
          </a>

          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex flex-col justify-between rounded-xl border border-stone-200 bg-stone-50/70 p-5 transition-colors hover:border-amber-400/70 hover:bg-amber-50/30"
          >
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-200 bg-white text-amber-700">
                <Instagram className="h-5 w-5" />
              </div>
              <h2 className="mt-3 text-sm font-semibold text-zinc-900">
                {t("contactInstagramTitle")}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                {t("contactInstagramDesc")}
              </p>
            </div>
            <p className="mt-4 inline-flex items-center gap-1 font-mono text-xs font-semibold text-amber-800 group-hover:underline">
              <span>@fornolab.app</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </p>
          </a>
        </div>

        <section className="mt-6 rounded-xl border border-amber-200/80 bg-amber-50/60 p-4 text-sm text-amber-950">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold text-zinc-900">
                {t("contactProTitle")}
              </h2>
              <p className="text-xs leading-relaxed text-zinc-700">
                {t("contactProBody")}{" "}
                <Link
                  href="/reembolso"
                  className="font-medium text-amber-800 underline hover:text-amber-900"
                >
                  {t("contactRefundLink")}
                </Link>{" "}
                {t("contactProOr")}{" "}
                <Link
                  href="/planos"
                  className="font-medium text-amber-800 underline hover:text-amber-900"
                >
                  {t("contactPlansLink")}
                </Link>
                .
              </p>
            </div>
          </div>
        </section>

        <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-stone-200 pt-5">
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
