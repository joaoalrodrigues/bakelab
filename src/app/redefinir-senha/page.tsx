import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { hashSessionToken } from "@/lib/password";
import { ResetPasswordForm } from "@/components/PasswordResetForms";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Redefinir senha",
  description: "Crie uma nova senha para sua conta no FornoLab.",
};

interface ResetPasswordPageProps {
  searchParams: Promise<{ token?: string }>;
}

export default async function ResetPasswordPage({
  searchParams,
}: ResetPasswordPageProps) {
  const { token: rawToken } = await searchParams;
  const cleanToken = rawToken?.trim() ?? "";

  let isTokenValid = false;
  let invalidReason: string | undefined;

  if (!cleanToken) {
    invalidReason =
      "Nenhum código de redefinição foi encontrado na URL. Abra o link recebido por e-mail ou solicite um novo.";
  } else {
    try {
      const tokenHash = hashSessionToken(cleanToken);
      const record = await prisma.passwordResetToken.findUnique({
        where: { tokenHash },
        select: {
          expiresAt: true,
          usedAt: true,
        },
      });

      if (!record) {
        invalidReason =
          "Este link de redefinição é inválido ou já foi substituído por um mais recente.";
      } else if (record.usedAt !== null) {
        invalidReason =
          "Este link de redefinição já foi utilizado. Caso precise trocar novamente, solicite um novo link.";
      } else if (record.expiresAt.getTime() <= Date.now()) {
        invalidReason =
          "Este link de redefinição expirou (validade de 1 hora). Solicite um novo link para continuar.";
      } else {
        isTokenValid = true;
      }
    } catch {
      invalidReason =
        "Não foi possível validar o link de redefinição agora. Tente novamente em instantes.";
    }
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-amber-300 shadow-sm">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-tight text-zinc-900">
            Criar nova senha
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Escolha uma senha forte para voltar a acessar seu caderno no
            FornoLab.
          </p>
        </div>

        <ResetPasswordForm
          token={cleanToken}
          isTokenValid={isTokenValid}
          invalidReason={invalidReason}
        />
      </div>
    </div>
  );
}
