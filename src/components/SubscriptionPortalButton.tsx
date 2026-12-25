"use client";

import { useState } from "react";
import { AlertCircle, ArrowRight, ExternalLink, Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { UserPlan } from "@/lib/constants";

interface SubscriptionPortalButtonProps {
  plan: UserPlan;
  hasStripeCustomer: boolean;
}

export function SubscriptionPortalButton({
  plan,
  hasStripeCustomer,
}: SubscriptionPortalButtonProps) {
  const t = useTranslations("account");
  const locale = useLocale() as AppLocale;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleOpenPortal() {
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/stripe/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!response.ok || !data.url) {
        setError(data.error ?? t("portalOpenError"));
        return;
      }
      window.location.assign(data.url);
    } catch {
      setError(t("portalOpenError"));
    } finally {
      setLoading(false);
    }
  }

  if (plan === "PRO" && hasStripeCustomer) {
    return (
      <div className="flex flex-col items-start gap-2 sm:items-end">
        <button
          type="button"
          onClick={handleOpenPortal}
          disabled={loading}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 shadow-sm transition-colors hover:bg-stone-50 disabled:opacity-60 sm:min-h-0"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ExternalLink className="h-3.5 w-3.5 text-amber-700" />
          )}
          <span>{t("manageSubscription")}</span>
        </button>
        {error && (
          <p className="inline-flex items-center gap-1 text-[11px] text-rose-700">
            <AlertCircle className="h-3 w-3 shrink-0" />
            <span>{error}</span>
          </p>
        )}
      </div>
    );
  }

  if (plan === "FREE") {
    return (
      <Link
        href="/planos"
        className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 sm:min-h-0"
      >
        <span>{t("upgradeToPro")}</span>
        <ArrowRight className="h-3.5 w-3.5 text-amber-300" />
      </Link>
    );
  }

  return null;
}
