import type { Metadata } from "next";
import { MailCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { hashSessionToken } from "@/lib/password";
import { buildHreflangAlternates, type AppLocale } from "@/i18n/routing";
import { ConfirmSignupCard } from "@/components/ConfirmSignupCard";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return {
    title: t("confirmMetaTitle"),
    description: t("confirmMetaDescription"),
    alternates: buildHreflangAlternates("/confirmar-cadastro"),
  };
}

interface ConfirmSignupPageProps {
  searchParams: Promise<{ token?: string }>;
}

export default async function ConfirmSignupPage({
  searchParams,
}: ConfirmSignupPageProps) {
  const [{ token: rawToken }, t] = await Promise.all([
    searchParams,
    getTranslations("auth"),
  ]);
  const cleanToken = rawToken?.trim() ?? "";

  let isValid = false;
  let invalidReason: string | undefined;
  let pendingAccount:
    | { name: string; username: string; email: string }
    | undefined;

  if (!cleanToken) {
    invalidReason = t("confirmMissingToken");
  } else {
    try {
      const tokenHash = hashSessionToken(cleanToken);
      const record = await prisma.pendingSignup.findUnique({
        where: { tokenHash },
        select: {
          name: true,
          username: true,
          email: true,
          expiresAt: true,
        },
      });

      if (!record) {
        invalidReason = t("confirmInvalidUsed");
      } else if (record.expiresAt.getTime() <= Date.now()) {
        invalidReason = t("confirmInvalidExpired");
      } else {
        isValid = true;
        pendingAccount = {
          name: record.name,
          username: record.username,
          email: record.email,
        };
      }
    } catch {
      invalidReason = t("confirmValidateError");
    }
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-amber-300 shadow-sm">
            <MailCheck className="h-5 w-5" />
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-tight text-zinc-900">
            {t("confirmTitle")}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">{t("confirmSubtitle")}</p>
        </div>

        <ConfirmSignupCard
          token={cleanToken}
          isValid={isValid}
          invalidReason={invalidReason}
          pendingAccount={pendingAccount}
        />
      </div>
    </div>
  );
}
