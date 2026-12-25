import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth";
import { APP_NAME } from "@/lib/constants";
import { sanitizeNextPath } from "@/lib/password";
import {
  buildHreflangAlternates,
  buildLocalizedPath,
  type AppLocale,
} from "@/i18n/routing";
import { LoginForm } from "@/components/AuthForms";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return {
    title: t("loginMetaTitle"),
    description: t("loginMetaDescription"),
    alternates: buildHreflangAlternates("/login"),
  };
}

interface LoginPageProps {
  params: Promise<{ locale: AppLocale }>;
  searchParams: Promise<{ next?: string; redefinida?: string }>;
}

export default async function LoginPage({
  params,
  searchParams,
}: LoginPageProps) {
  const [{ locale }, user, { next, redefinida }, t] = await Promise.all([
    params,
    getCurrentUser(),
    searchParams,
    getTranslations("auth"),
  ]);
  const safeNext = sanitizeNextPath(next);
  const passwordResetSuccess = redefinida === "1";

  if (user) {
    redirect(buildLocalizedPath(locale, safeNext));
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <Image
            src="/images/logo-light.png"
            alt={APP_NAME}
            width={856}
            height={256}
            priority
            className="mx-auto h-10 w-auto object-contain mix-blend-multiply"
          />
          <h1 className="mt-4 text-xl font-bold tracking-tight text-zinc-900">
            {t("loginTitle")}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">{t("loginSubtitle")}</p>
        </div>

        {passwordResetSuccess && (
          <div
            role="status"
            className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-900"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>{t("loginResetSuccess")}</span>
          </div>
        )}

        <LoginForm nextPath={safeNext} />
      </div>
    </div>
  );
}
