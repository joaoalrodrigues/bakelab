import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
import { isPasswordResetEmailConfigured } from "@/lib/email";
import { ForgotPasswordForm } from "@/components/PasswordResetForms";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Esqueci minha senha",
  description:
    "Solicite um link por e-mail para redefinir a senha da sua conta no FornoLab.",
};

export default function ForgotPasswordPage() {
  const isEmailConfigured = isPasswordResetEmailConfigured();

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-amber-300 shadow-sm">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-tight text-zinc-900">
            Esqueci minha senha
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Informe seu e-mail cadastrado para receber um link de redefinição.
          </p>
        </div>

        <ForgotPasswordForm isEmailConfigured={isEmailConfigured} />
      </div>
    </div>
  );
}
