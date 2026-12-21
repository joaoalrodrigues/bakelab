import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Wheat } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth";
import { sanitizeNextPath } from "@/lib/password";
import {
  buildHreflangAlternates,
  buildLocalizedPath,
  type AppLocale,
} from "@/i18n/routing";
import { SignupForm } from "@/components/AuthForms";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return {
    title: t("signupMetaTitle"),
    description: t("signupMetaDescription"),
    alternates: buildHreflangAlternates("/cadastro"),
  };
}

interface SignupPageProps {
  params: Promise<{ locale: AppLocale }>;
  searchParams: Promise<{ next?: string }>;
}

export default async function SignupPage({
  params,
  searchParams,
}: SignupPageProps) {
  const [{ locale }, user, { next }, t] = await Promise.all([
    params,
    getCurrentUser(),
    searchParams,
    getTranslations("auth"),
  ]);
  const safeNext = sanitizeNextPath(next);

  if (user) {
    redirect(buildLocalizedPath(locale, safeNext));
  }

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-amber-300 shadow-sm">
            <Wheat className="h-5 w-5" />
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-tight text-zinc-900">
            {t("signupTitle")}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">{t("signupSubtitle")}</p>
        </div>

        <SignupForm nextPath={safeNext} />
      </div>
    </div>
  );
}
