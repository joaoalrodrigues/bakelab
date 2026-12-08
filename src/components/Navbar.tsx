import { Suspense } from "react";
import Link from "next/link";
import { BookOpen, Compass, LogOut, Plus, User, Wheat } from "lucide-react";
import type { AuthUser } from "@/lib/auth";
import { logoutAction } from "@/app/auth-actions";
import { NavbarSearch } from "@/components/NavbarSearch";

interface NavbarProps {
  user: AuthUser | null;
}

export function Navbar({ user }: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-stone-200/90 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-zinc-900 transition-opacity hover:opacity-80"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-amber-300 shadow-sm">
              <Wheat className="h-4 w-4" />
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-base font-semibold tracking-tight">
                FornoLab
              </span>
              <span className="hidden items-center gap-1 rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-zinc-600 md:inline-flex">
                <BookOpen className="h-3 w-3 text-amber-700" />
                caderno de fórmulas
              </span>
            </div>
          </Link>
        </div>

        {/* Global Search Bar (always available for visitors & logged-in users) */}
        <div className="order-3 w-full sm:order-2 sm:w-auto sm:flex-1 sm:max-w-sm">
          <Suspense
            fallback={
              <div className="h-8 w-full rounded-lg border border-stone-200 bg-stone-50" />
            }
          >
            <NavbarSearch />
          </Suspense>
        </div>

        <nav className="order-2 flex items-center gap-2 sm:order-3">
          <Link
            href="/explorar"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-stone-100 hover:text-zinc-900 sm:text-sm"
          >
            <Compass className="h-4 w-4 text-amber-700" />
            <span>Explorar</span>
          </Link>

          {user ? (
            <>
              <Link
                href="/"
                className="hidden rounded-lg px-2.5 py-1.5 text-sm font-medium text-zinc-600 transition-colors hover:bg-stone-100 hover:text-zinc-900 md:inline-block"
              >
                Minhas Receitas
              </Link>
              <Link
                href="/recipes/new"
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 sm:text-sm"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Nova Fórmula</span>
                <span className="sm:hidden">Nova</span>
              </Link>
              <div className="hidden items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-zinc-700 lg:inline-flex">
                <User className="h-3.5 w-3.5 text-amber-700" />
                <span className="font-mono">@{user.username}</span>
              </div>
              <form action={logoutAction}>
                <button
                  type="submit"
                  title="Sair da conta"
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-stone-100 hover:text-zinc-900"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sair</span>
                </button>
              </form>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-stone-100 sm:text-sm"
              >
                Entrar
              </Link>
              <Link
                href="/cadastro"
                className="inline-flex items-center rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 sm:text-sm"
              >
                Criar conta
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
