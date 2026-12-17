import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckCircle2, Wheat } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { sanitizeNextPath } from "@/lib/password";
import { LoginForm } from "@/components/AuthForms";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Entrar",
  description: "Acesse sua conta no FornoLab para gerenciar fórmulas e fornadas.",
};

interface LoginPageProps {
  searchParams: Promise<{ next?: string; redefinida?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const user = await getCurrentUser();
  const { next, redefinida } = await searchParams;
  const safeNext = sanitizeNextPath(next);
  const passwordResetSuccess = redefinida === "1";

  if (user) {
    redirect(safeNext);
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-amber-300 shadow-sm">
            <Wheat className="h-5 w-5" />
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-tight text-zinc-900">
            Entrar no FornoLab
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Acesse seu caderno de fórmulas e diário de fornadas.
          </p>
        </div>

        {passwordResetSuccess && (
          <div
            role="status"
            className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-900"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              Senha redefinida com sucesso! Entre com sua nova senha.
            </span>
          </div>
        )}

        <LoginForm nextPath={safeNext} />
      </div>
    </div>
  );
}
