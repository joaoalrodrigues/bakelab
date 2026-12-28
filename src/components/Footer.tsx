import Image from "next/image";
import { ArrowUpRight, Instagram } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { APP_NAME } from "@/lib/constants";

const INSTAGRAM_URL = "https://instagram.com/fornolab.app";

export async function Footer() {
  const t = await getTranslations("footer");
  const currentYear = new Date().getFullYear();

  return (
    <footer className="mt-12 border-t border-stone-200/90 bg-white print:hidden">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-12">
          {/* Brand */}
          <div className="space-y-3 sm:col-span-2 lg:col-span-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 transition-opacity hover:opacity-80"
            >
              <Image
                src="/images/icon.png"
                alt={APP_NAME}
                width={512}
                height={512}
                className="h-7 w-7 shrink-0 object-contain"
              />
              <span className="text-base font-bold tracking-tight text-zinc-900">
                {APP_NAME}
              </span>
            </Link>
            <p className="max-w-xs text-xs leading-relaxed text-zinc-500">
              {t("tagline")}
            </p>
          </div>

          {/* Product */}
          <div className="space-y-2.5 lg:col-span-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-900">
              {t("productTitle")}
            </h2>
            <ul className="space-y-1 text-sm text-zinc-600">
              <li>
                <Link
                  href="/explorar"
                  className="inline-flex min-h-[44px] items-center transition-colors hover:text-amber-800 sm:min-h-0 sm:py-1"
                >
                  {t("linkExplore")}
                </Link>
              </li>
              <li>
                <Link
                  href="/planos"
                  className="inline-flex min-h-[44px] items-center transition-colors hover:text-amber-800 sm:min-h-0 sm:py-1"
                >
                  {t("linkPricing")}
                </Link>
              </li>
              <li>
                <Link
                  href="/sobre"
                  className="inline-flex min-h-[44px] items-center transition-colors hover:text-amber-800 sm:min-h-0 sm:py-1"
                >
                  {t("linkAbout")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal */}
          <div className="space-y-2.5 lg:col-span-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-900">
              {t("legalTitle")}
            </h2>
            <ul className="space-y-1 text-sm text-zinc-600">
              <li>
                <Link
                  href="/termos"
                  className="inline-flex min-h-[44px] items-center transition-colors hover:text-amber-800 sm:min-h-0 sm:py-1"
                >
                  {t("linkTerms")}
                </Link>
              </li>
              <li>
                <Link
                  href="/privacidade"
                  className="inline-flex min-h-[44px] items-center transition-colors hover:text-amber-800 sm:min-h-0 sm:py-1"
                >
                  {t("linkPrivacy")}
                </Link>
              </li>
              <li>
                <Link
                  href="/reembolso"
                  className="inline-flex min-h-[44px] items-center transition-colors hover:text-amber-800 sm:min-h-0 sm:py-1"
                >
                  {t("linkRefund")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Support & Social */}
          <div className="space-y-2.5 lg:col-span-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-900">
              {t("supportTitle")}
            </h2>
            <ul className="space-y-1 text-sm text-zinc-600">
              <li>
                <Link
                  href="/contato"
                  className="inline-flex min-h-[44px] items-center transition-colors hover:text-amber-800 sm:min-h-0 sm:py-1"
                >
                  {t("linkContact")}
                </Link>
              </li>
              <li>
                <a
                  href={INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 transition-colors hover:text-amber-800 sm:min-h-0 sm:py-1"
                >
                  <Instagram className="h-4 w-4 shrink-0 text-amber-700" />
                  <span>{t("linkInstagram")}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-stone-100 pt-5 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
          <p>{t("copyright", { year: currentYear, appName: APP_NAME })}</p>
          <p>{t("madeForBakers")}</p>
        </div>
      </div>
    </footer>
  );
}
