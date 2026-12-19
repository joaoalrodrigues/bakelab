import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { hashSessionToken } from "@/lib/password";
import { buildHreflangAlternates, type AppLocale } from "@/i18n/routing";
import { ResetPasswordForm } from "@/components/PasswordResetForms";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return {
    title: t("resetMetaTitle"),
    description: t("resetMetaDescription"),
    alternates: buildHreflangAlternates("/redefinir-senha"),
  };
}

interface ResetPasswordPageProps {
  searchParams: Promise<{ token?: string }>;
}

export default async function ResetPasswordPage({
  searchParams,
}: ResetPasswordPageProps) {
  const [{ token: rawToken }, t] = await Promise.all([
    searchParams,
    getTranslations("auth"),
  ]);
  const cleanToken = rawToken?.trim() ?? "";

  let isTokenValid = false;
  let invalidReason: string | undefined;

  if (!cleanToken) {
    invalidReason = t("resetInvalidMissing");
  } else {
    try {
      const tokenHash = hashSessionToken(cleanToken);
      const record = await prisma.passwordResetToken.findUnique({
        where: { tokenHash },
        select: {
          expiresAt: true,
          usedAt: true,
        },
      });

      if (!record) {
        invalidReason = t("resetInvalidReplaced");
      } else if (record.usedAt !== null) {
        invalidReason = t("resetInvalidUsed");
      } else if (record.expiresAt.getTime() <= Date.now()) {
        invalidReason = t("resetInvalidExpired");
      } else {
        isTokenValid = true;
      }
    } catch {
      invalidReason = t("resetValidateError");
    }
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-amber-300 shadow-sm">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-tight text-zinc-900">
            {t("resetTitle")}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">{t("resetSubtitle")}</p>
        </div>

        <ResetPasswordForm
          token={cleanToken}
          isTokenValid={isTokenValid}
          invalidReason={invalidReason}
        />
      </div>
    </div>
  );
}
