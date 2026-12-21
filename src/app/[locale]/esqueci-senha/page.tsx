import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { isPasswordResetEmailConfigured } from "@/lib/email";
import { buildHreflangAlternates, type AppLocale } from "@/i18n/routing";
import { ForgotPasswordForm } from "@/components/PasswordResetForms";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return {
    title: t("forgotMetaTitle"),
    description: t("forgotMetaDescription"),
    alternates: buildHreflangAlternates("/esqueci-senha"),
  };
}

export default async function ForgotPasswordPage() {
  const t = await getTranslations("auth");
  const isEmailConfigured = isPasswordResetEmailConfigured();

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-amber-300 shadow-sm">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-tight text-zinc-900">
            {t("forgotTitle")}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">{t("forgotSubtitle")}</p>
        </div>

        <ForgotPasswordForm isEmailConfigured={isEmailConfigured} />
      </div>
    </div>
  );
}
