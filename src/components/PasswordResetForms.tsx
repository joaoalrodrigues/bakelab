"use client";

import { useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import {
  requestPasswordResetAction,
  resetPasswordAction,
} from "@/app/auth-actions";
import {
  PASSWORD_MIN_LENGTH,
  validatePasswordStrength,
} from "@/lib/password-policy";

interface ForgotPasswordFormProps {
  isEmailConfigured: boolean;
}

export function ForgotPasswordForm({
  isEmailConfigured,
}: ForgotPasswordFormProps) {
  const t = useTranslations("auth");
  const locale = useLocale() as AppLocale;
  const [isPending, startTransition] = useTransition();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  if (!isEmailConfigured) {
    return (
      <div className="space-y-5">
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-left text-sm text-amber-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div className="space-y-1.5">
              <p className="font-semibold">{t("forgotUnavailableTitle")}</p>
              <p className="text-xs leading-relaxed text-amber-900/90">
                {t("forgotUnavailableBody")}
              </p>
            </div>
          </div>
        </div>

        <Link
          href="/login"
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800 transition-colors hover:bg-stone-50"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("forgotBackLogin")}
        </Link>
      </div>
    );
  }

  if (submittedMessage) {
    return (
      <div className="space-y-5">
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-left text-sm text-emerald-950"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div className="space-y-1.5">
              <p className="font-semibold">{t("forgotSentTitle")}</p>
              <p className="text-xs leading-relaxed text-emerald-900/90">
                {submittedMessage}
              </p>
              <p className="text-xs text-emerald-900/80">
                {t("forgotSpamNote")}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Link
            href="/login"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("forgotBackLogin")}
          </Link>
          <button
            type="button"
            onClick={() => {
              setSubmittedMessage(null);
              setError(null);
            }}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-stone-200 bg-white px-4 py-2 text-xs font-medium text-zinc-600 transition-colors hover:bg-stone-50 hover:text-zinc-900"
          >
            {t("forgotTryAnother")}
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await requestPasswordResetAction({ email, locale });
      if (!res.ok || !res.data) {
        setError(res.error ?? t("forgotErrorFallback"));
        return;
      }

      setSubmittedMessage(res.data.message);
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="forgot-email"
          className="block text-xs font-semibold text-zinc-700"
        >
          {t("forgotEmailLabel")}
        </label>
        <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
          <Mail className="ml-3 h-4 w-4 shrink-0 text-zinc-400" />
          <input
            id="forgot-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t("forgotEmailPlaceholder")}
            className="min-w-0 flex-1 bg-transparent py-2.5 pr-3 pl-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:py-2 sm:text-sm"
          />
        </div>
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
        type="submit"
        disabled={isPending}
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-50"
      >
        <span>{isPending ? t("forgotSubmitting") : t("forgotSubmit")}</span>
        <ArrowRight className="h-4 w-4" />
      </button>

      <p className="text-center text-xs text-zinc-500">
        {t("forgotRemembered")}{" "}
        <Link
          href="/login"
          className="font-semibold text-amber-800 hover:underline"
        >
          {t("forgotBackLogin")}
        </Link>
      </p>
    </form>
  );
}

interface ResetPasswordFormProps {
  token: string;
  isTokenValid: boolean;
  invalidReason?: string;
}

export function ResetPasswordForm({
  token,
  isTokenValid,
  invalidReason,
}: ResetPasswordFormProps) {
  const t = useTranslations("auth");
  const locale = useLocale() as AppLocale;
  const [isPending, startTransition] = useTransition();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isTokenValid) {
    return (
      <div className="space-y-5">
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-left text-sm text-rose-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div className="space-y-1">
              <p className="font-semibold">{t("resetInvalidHeading")}</p>
              <p className="text-xs leading-relaxed text-rose-900/90">
                {invalidReason ?? t("resetInvalidDefault")}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Link
            href="/esqueci-senha"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800"
          >
            {t("resetRequestNew")}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-stone-50"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("forgotBackLogin")}
          </Link>
        </div>
      </div>
    );
  }

  const passwordsMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const passwordError = validatePasswordStrength(password, locale);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    if (password !== confirmPassword) {
      setError(t("signupPasswordsMismatch"));
      return;
    }

    startTransition(async () => {
      const res = await resetPasswordAction({
        token,
        password,
        confirmPassword,
        locale,
      });

      if (!res.ok || !res.data) {
        setError(res.error ?? t("resetErrorFallback"));
        return;
      }

      window.location.assign(res.data.redirectTo);
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="reset-password"
          className="block text-xs font-semibold text-zinc-700"
        >
          {t("resetNewPasswordLabel")}
        </label>
        <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
          <Lock className="ml-3 h-4 w-4 shrink-0 text-zinc-400" />
          <input
            id="reset-password"
            type={showPassword ? "text" : "password"}
            required
            minLength={PASSWORD_MIN_LENGTH}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t("resetNewPasswordPlaceholder")}
            className="min-w-0 flex-1 bg-transparent py-2.5 pr-1 pl-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:py-2 sm:text-sm"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={
              showPassword ? t("togglePasswordHide") : t("togglePasswordShow")
            }
            title={
              showPassword ? t("togglePasswordHide") : t("togglePasswordShow")
            }
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-r-lg text-zinc-500 transition-colors hover:text-zinc-800 sm:min-h-0 sm:min-w-0 sm:px-3 sm:py-2"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
        <p className="mt-1 text-[11px] text-zinc-500">
          {t("signupPasswordHint", { min: PASSWORD_MIN_LENGTH })}
        </p>
      </div>

      <div>
        <label
          htmlFor="reset-confirm-password"
          className="block text-xs font-semibold text-zinc-700"
        >
          {t("resetConfirmPasswordLabel")}
        </label>
        <div
          className={`mt-1 flex items-center rounded-lg border bg-stone-50/50 focus-within:bg-white ${
            passwordsMismatch
              ? "border-rose-400 focus-within:border-rose-500"
              : "border-stone-200 focus-within:border-amber-600"
          }`}
        >
          <Lock className="ml-3 h-4 w-4 shrink-0 text-zinc-400" />
          <input
            id="reset-confirm-password"
            type={showConfirmPassword ? "text" : "password"}
            required
            minLength={PASSWORD_MIN_LENGTH}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder={t("resetConfirmPasswordPlaceholder")}
            aria-invalid={passwordsMismatch}
            className="min-w-0 flex-1 bg-transparent py-2.5 pr-1 pl-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:py-2 sm:text-sm"
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword((prev) => !prev)}
            aria-label={
              showConfirmPassword
                ? t("toggleConfirmPasswordHide")
                : t("toggleConfirmPasswordShow")
            }
            title={
              showConfirmPassword
                ? t("toggleConfirmPasswordHide")
                : t("toggleConfirmPasswordShow")
            }
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-r-lg text-zinc-500 transition-colors hover:text-zinc-800 sm:min-h-0 sm:min-w-0 sm:px-3 sm:py-2"
          >
            {showConfirmPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
        {passwordsMismatch && (
          <p className="mt-1 text-[11px] font-medium text-rose-700">
            {t("signupPasswordsMismatch")}
          </p>
        )}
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
        type="submit"
        disabled={isPending}
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-50"
      >
        <span>{isPending ? t("resetSubmitting") : t("resetSubmit")}</span>
        <ArrowRight className="h-4 w-4" />
      </button>

      <p className="text-center text-[11px] text-zinc-500">
        {t("resetSecurityNote")}
      </p>
    </form>
  );
}
