"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ClipboardList,
  FileInput,
  LogOut,
  Package,
  Settings,
  User,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { AuthUser } from "@/lib/auth";
import { logoutAction } from "@/app/auth-actions";

interface NavbarUserMenuProps {
  user: AuthUser;
}

export function NavbarUserMenu({ user }: NavbarUserMenuProps) {
  const t = useTranslations("nav");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const handleLogout = async () => {
    await logoutAction(locale);
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t("menuAria")}
        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-1.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-stone-300 hover:bg-stone-100 hover:text-zinc-900 sm:gap-1.5 sm:px-2.5 sm:py-1.5 sm:text-sm"
      >
        <User className="h-3.5 w-3.5 shrink-0 text-amber-700" />
        <span className="hidden max-w-[60px] truncate font-mono text-xs min-[360px]:inline sm:max-w-[120px]">
          @{user.username}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-zinc-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t("menuAria")}
          className="absolute right-0 z-40 mt-1.5 w-64 max-w-[calc(100vw-1rem)] rounded-xl border border-stone-200 bg-white py-1.5 shadow-lg"
        >
          <Link
            href={{ pathname: "/perfil/[username]", params: { username: user.username } }}
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block border-b border-stone-100 px-3.5 py-2 transition-colors hover:bg-stone-50"
          >
            <p className="truncate text-xs font-semibold text-zinc-900">
              {user.name}
            </p>
            <p className="truncate font-mono text-[11px] text-zinc-500 hover:text-amber-800">
              @{user.username}
            </p>
          </Link>

          <div className="py-1">
            <Link
              href={{ pathname: "/perfil/[username]", params: { username: user.username } }}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex min-h-[44px] items-center gap-2.5 whitespace-nowrap px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-stone-50 hover:text-zinc-900 sm:min-h-0 sm:text-sm"
            >
              <User className="h-4 w-4 shrink-0 text-amber-700" />
              <span className="truncate">{t("myProfile")}</span>
            </Link>

            <Link
              href="/"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex min-h-[44px] items-center gap-2.5 whitespace-nowrap px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-stone-50 hover:text-zinc-900 sm:min-h-0 sm:text-sm"
            >
              <BookOpen className="h-4 w-4 shrink-0 text-amber-700" />
              <span className="truncate">{t("myNotebook")}</span>
            </Link>
          </div>

          <div className="my-1 border-t border-stone-100" />

          <div className="py-1">
            <Link
              href="/importar"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex min-h-[44px] items-center justify-between gap-2 whitespace-nowrap px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-stone-50 hover:text-zinc-900 sm:min-h-0 sm:text-sm"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <FileInput className="h-4 w-4 shrink-0 text-amber-700" />
                <span className="truncate">{t("importRecipe")}</span>
              </span>
              <span className="shrink-0 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                {tCommon("pro")}
              </span>
            </Link>

            <Link
              href="/insumos"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex min-h-[44px] items-center justify-between gap-2 whitespace-nowrap px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-stone-50 hover:text-zinc-900 sm:min-h-0 sm:text-sm"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Package className="h-4 w-4 shrink-0 text-amber-700" />
                <span className="truncate">{t("myIngredients")}</span>
              </span>
              <span className="shrink-0 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                {tCommon("pro")}
              </span>
            </Link>

            <Link
              href="/planejador"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex min-h-[44px] items-center justify-between gap-2 whitespace-nowrap px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-stone-50 hover:text-zinc-900 sm:min-h-0 sm:text-sm"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <ClipboardList className="h-4 w-4 shrink-0 text-amber-700" />
                <span className="truncate">{t("planner")}</span>
              </span>
              <span className="shrink-0 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                {tCommon("pro")}
              </span>
            </Link>
          </div>

          <div className="my-1 border-t border-stone-100" />

          <div className="py-1">
            <Link
              href="/conta"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex min-h-[44px] items-center gap-2.5 whitespace-nowrap px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-stone-50 hover:text-zinc-900 sm:min-h-0 sm:text-sm"
            >
              <Settings className="h-4 w-4 shrink-0 text-amber-700" />
              <span className="truncate">{t("accountSettings")}</span>
            </Link>
          </div>

          <div className="my-1 border-t border-stone-100" />

          <form action={handleLogout}>
            <button
              type="submit"
              role="menuitem"
              className="flex min-h-[44px] w-full items-center gap-2.5 whitespace-nowrap px-3.5 py-2 text-left text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 sm:min-h-0 sm:text-sm"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span className="truncate">{t("logout")}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
