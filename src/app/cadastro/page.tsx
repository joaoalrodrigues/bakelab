import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Wheat } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { sanitizeNextPath } from "@/lib/password";
import { SignupForm } from "@/components/AuthForms";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Criar conta",
  description:
    "Crie sua conta gratuita no FornoLab para salvar fórmulas, versões e diários de fornada.",
};

interface SignupPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function SignupPage({ searchParams }: SignupPageProps) {
  const user = await getCurrentUser();
  const { next } = await searchParams;
  const safeNext = sanitizeNextPath(next);

  if (user) {
    redirect(safeNext);
  }

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-amber-300 shadow-sm">
            <Wheat className="h-5 w-5" />
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-tight text-zinc-900">
            Criar sua conta no FornoLab
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Comece a organizar suas receitas, porcentagens e revisões em segundos.
          </p>
        </div>

        <SignupForm nextPath={safeNext} />
      </div>
    </div>
  );
}
