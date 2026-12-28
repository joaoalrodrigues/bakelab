import type { Metadata } from "next";
import Image from "next/image";
import {
  ArrowRight,
  Compass,
  Flame,
  History,
  Percent,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buildHreflangAlternates, type AppLocale } from "@/i18n/routing";
import { APP_NAME } from "@/lib/constants";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "infoPages" });
  return {
    title: t("aboutMetaTitle"),
    description: t("aboutMetaDescription"),
    alternates: buildHreflangAlternates("/sobre"),
  };
}

export default async function SobrePage() {
  const t = await getTranslations("infoPages");

  const pillars = [
    {
      icon: History,
      title: t("aboutPillar1Title"),
      description: t("aboutPillar1Desc"),
    },
    {
      icon: Percent,
      title: t("aboutPillar2Title"),
      description: t("aboutPillar2Desc"),
    },
    {
      icon: Flame,
      title: t("aboutPillar3Title"),
      description: t("aboutPillar3Desc"),
    },
    {
      icon: Compass,
      title: t("aboutPillar4Title"),
      description: t("aboutPillar4Desc"),
    },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4 sm:py-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="space-y-4 border-b border-stone-200 pb-6">
          <Image
            src="/images/logo-light.png"
            alt={APP_NAME}
            width={856}
            height={256}
            className="h-9 w-auto object-contain mix-blend-multiply sm:h-10"
          />
          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              {t("aboutTitle")}
            </h1>
            <p className="text-sm leading-relaxed text-zinc-600 sm:text-base">
              {t("aboutLead")}
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-5 text-sm leading-relaxed text-zinc-700">
          <p>{t("aboutBody1")}</p>
          <p>{t("aboutBody2")}</p>

          <div className="grid gap-3.5 pt-2 sm:grid-cols-2">
            {pillars.map(({ icon: Icon, title, description }) => (
              <div
                key={title}
                className="rounded-xl border border-stone-200/90 bg-stone-50/70 p-4"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                  <Icon className="h-4 w-4 shrink-0 text-amber-700" />
                  <span>{title}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-3 border-t border-stone-200 pt-5 sm:flex-row sm:flex-wrap sm:items-center">
          <Link
            href="/cadastro"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800"
          >
            <span>{t("aboutCtaStart")}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/explorar"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-stone-50"
          >
            <Compass className="h-4 w-4 text-amber-700" />
            <span>{t("aboutCtaExplore")}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
