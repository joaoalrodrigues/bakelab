"use client";

import { useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  MailCheck,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { confirmSignupAction } from "@/app/auth-actions";

interface ConfirmSignupCardProps {
  token: string;
  isValid: boolean;
  invalidReason?: string;
  pendingAccount?: {
    name: string;
    username: string;
    email: string;
  };
}

export function ConfirmSignupCard({
  token,
  isValid,
  invalidReason,
  pendingAccount,
}: ConfirmSignupCardProps) {
  const t = useTranslations("auth");
  const locale = useLocale() as AppLocale;
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!isValid || !pendingAccount) {
    return (
      <div className="space-y-5">
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-left text-sm text-rose-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div className="space-y-1">
              <p className="font-semibold">{t("confirmInvalidHeading")}</p>
              <p className="text-xs leading-relaxed text-rose-900/90">
                {invalidReason ?? t("confirmInvalidDefault")}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Link
            href="/cadastro"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800"
          >
            {t("confirmBackSignup")}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-stone-50"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("confirmGoLogin")}
          </Link>
        </div>
      </div>
    );
  }

  const handleConfirm = () => {
    setError(null);
    startTransition(async () => {
      const res = await confirmSignupAction(token, locale);
      if (!res.ok || !res.data) {
        setError(res.error ?? t("confirmErrorFallback"));
        return;
      }

      window.location.assign(res.data.redirectTo);
    });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-stone-200 bg-stone-50/80 p-4 text-left text-xs text-zinc-700">
        <div className="flex items-center gap-2 font-semibold text-zinc-900">
          <MailCheck className="h-4 w-4 text-amber-700" />
          <span>{t("confirmAccountCardTitle")}</span>
        </div>
        <dl className="mt-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-zinc-500">{t("confirmFieldName")}</dt>
            <dd className="font-medium text-zinc-900">{pendingAccount.name}</dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-zinc-500">{t("confirmFieldUsername")}</dt>
            <dd className="font-mono font-medium text-zinc-900">
              @{pendingAccount.username}
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-zinc-500">{t("confirmFieldEmail")}</dt>
            <dd className="font-mono text-zinc-800">{pendingAccount.email}</dd>
          </div>
        </dl>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
        >
          {error}
        </div>
      )}

      <button
        type="button"
        disabled={isPending}
        onClick={handleConfirm}
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-50"
      >
        <CheckCircle2 className="h-4 w-4 text-amber-300" />
        <span>{isPending ? t("confirmLoading") : t("confirmAction")}</span>
      </button>

      <p className="text-center text-[11px] text-zinc-500">
        {t("confirmActivateNote")}
      </p>
    </div>
  );
}
