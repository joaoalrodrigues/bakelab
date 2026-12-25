"use client";

import { Suspense, useState } from "react";
import Image from "next/image";
import { BookOpen, Compass, Plus, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { AuthUser } from "@/lib/auth";
import { NavbarSearch } from "@/components/NavbarSearch";
import { NavbarUserMenu } from "@/components/NavbarUserMenu";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

interface NavbarProps {
  user: AuthUser | null;
}

export function Navbar({ user }: NavbarProps) {
  const t = useTranslations("nav");
  const tCommon = useTranslations("common");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200/90 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85 print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-1.5 gap-y-2 px-2.5 py-1.5 sm:gap-3 sm:px-6 sm:py-2.5 lg:px-8">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 transition-opacity hover:opacity-80 sm:gap-2.5"
          >
            <Image
              src="/images/icon.png"
              alt={tCommon("appName")}
              width={512}
              height={512}
              priority
              className="h-8 w-8 shrink-0 object-contain sm:hidden"
            />
            <Image
              src="/images/logo-light.png"
              alt={tCommon("appName")}
              width={856}
              height={256}
              priority
              className="hidden h-8 w-auto shrink-0 object-contain mix-blend-multiply sm:block"
            />
            <span className="hidden items-center gap-1 rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-zinc-600 lg:inline-flex">
              <BookOpen className="h-3 w-3 text-amber-700" />
              {tCommon("taglineBadge")}
            </span>
          </Link>
        </div>

        {/* Global Search Bar (always visible on sm+, toggleable on mobile to save vertical space) */}
        <div
          className={`${
            mobileSearchOpen ? "block" : "hidden"
          } order-3 w-full pb-1 sm:order-2 sm:block sm:w-auto sm:max-w-sm sm:flex-1 sm:pb-0`}
        >
          <Suspense
            fallback={
              <div className="h-8 w-full rounded-lg border border-stone-200 bg-stone-50" />
            }
          >
            <NavbarSearch />
          </Suspense>
        </div>

        <nav className="order-2 flex shrink-0 items-center gap-1 sm:order-3 sm:gap-2">
          <LanguageSwitcher compact />
          <LanguageSwitcher />

          <button
            type="button"
            onClick={() => setMobileSearchOpen((prev) => !prev)}
            aria-expanded={mobileSearchOpen}
            aria-label={mobileSearchOpen ? t("closeSearch") : t("openSearch")}
            title={mobileSearchOpen ? t("closeSearch") : t("openSearch")}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-stone-100 hover:text-zinc-900 sm:hidden"
          >
            {mobileSearchOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Search className="h-4 w-4" />
            )}
          </button>

          <Link
            href="/explorar"
            aria-label={t("explore")}
            title={t("explore")}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-xs font-medium text-zinc-600 transition-colors hover:bg-stone-100 hover:text-zinc-900 sm:px-2.5 sm:py-1.5 sm:text-sm"
          >
            <Compass className="h-4 w-4 text-amber-700" />
            <span className="hidden min-[440px]:inline">{t("explore")}</span>
          </Link>

          {user ? (
            <>
              <Link
                href="/recipes/new"
                aria-label={t("newFormula")}
                title={t("newFormula")}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-zinc-900 px-2 py-1 text-xs font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-sm"
              >
                <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span className="hidden sm:inline">{t("newFormula")}</span>
                <span className="hidden min-[380px]:inline sm:hidden">
                  {t("newShort")}
                </span>
              </Link>
              <NavbarUserMenu user={user} />
            </>
          ) : (
            <>
              <Link
                href="/planos"
                className="hidden shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium text-zinc-600 transition-colors hover:bg-stone-100 hover:text-zinc-900 sm:inline-flex"
              >
                {t("plans")}
              </Link>
              <Link
                href="/login"
                className="shrink-0 whitespace-nowrap rounded-lg border border-stone-200 bg-white px-2 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-stone-100 sm:px-3 sm:py-1.5 sm:text-sm"
              >
                {t("login")}
              </Link>
              <Link
                href="/cadastro"
                className="inline-flex shrink-0 items-center whitespace-nowrap rounded-lg bg-zinc-900 px-2 py-1 text-xs font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 sm:px-3 sm:py-1.5 sm:text-sm"
              >
                {t("signup")}
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
