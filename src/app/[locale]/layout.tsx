import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import "../globals.css";
import { getCurrentUser } from "@/lib/auth";
import { APP_NAME } from "@/lib/constants";
import { Navbar } from "@/components/Navbar";
import {
  buildHreflangAlternates,
  LOCALE_META,
  routing,
  type AppLocale,
} from "@/i18n/routing";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const safeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  const t = await getTranslations({ locale: safeLocale, namespace: "metadata" });
  const defaultTitle = `${APP_NAME} — ${t("tagline")}`;
  const defaultDescription = t("defaultDescription");

  return {
    applicationName: APP_NAME,
    title: {
      default: defaultTitle,
      template: `%s · ${APP_NAME}`,
    },
    description: defaultDescription,
    alternates: buildHreflangAlternates("/"),
    openGraph: {
      type: "website",
      locale: LOCALE_META[safeLocale].ogLocale,
      siteName: APP_NAME,
      title: defaultTitle,
      description: defaultDescription,
    },
    twitter: {
      card: "summary",
      title: defaultTitle,
      description: defaultDescription,
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const [user, messages] = await Promise.all([
    getCurrentUser(),
    getMessages(),
  ]);

  return (
    <html lang={LOCALE_META[locale].htmlLang}>
      <body className="min-h-screen font-sans antialiased selection:bg-amber-200/70 selection:text-zinc-900 print:bg-white">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Navbar user={user} />
          <main className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8 print:max-w-none print:p-0">
            {children}
          </main>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
