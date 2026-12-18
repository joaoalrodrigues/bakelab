import type { Metadata } from "next";
import { MailCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { hashSessionToken } from "@/lib/password";
import { ConfirmSignupCard } from "@/components/ConfirmSignupCard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Confirmar cadastro",
  description:
    "Confirme seu e-mail para ativar sua conta no FornoLab.",
};

interface ConfirmSignupPageProps {
  searchParams: Promise<{ token?: string }>;
}

export default async function ConfirmSignupPage({
  searchParams,
}: ConfirmSignupPageProps) {
  const { token: rawToken } = await searchParams;
  const cleanToken = rawToken?.trim() ?? "";

  let isValid = false;
  let invalidReason: string | undefined;
  let pendingAccount:
    | { name: string; username: string; email: string }
    | undefined;

  if (!cleanToken) {
    invalidReason =
      "Nenhum código de confirmação foi encontrado na URL. Abra o link recebido no seu e-mail ou faça um novo cadastro.";
  } else {
    try {
      const tokenHash = hashSessionToken(cleanToken);
      const record = await prisma.pendingSignup.findUnique({
        where: { tokenHash },
        select: {
          name: true,
          username: true,
          email: true,
          expiresAt: true,
        },
      });

      if (!record) {
        invalidReason =
          "Este link de confirmação é inválido, já foi utilizado ou foi substituído por um cadastro mais recente.";
      } else if (record.expiresAt.getTime() <= Date.now()) {
        invalidReason =
          "Este link de confirmação expirou (validade de 24 horas). Preencha o cadastro novamente para receber um novo link.";
      } else {
        isValid = true;
        pendingAccount = {
          name: record.name,
          username: record.username,
          email: record.email,
        };
      }
    } catch {
      invalidReason =
        "Não foi possível validar o link de confirmação agora. Tente novamente em instantes.";
    }
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-amber-300 shadow-sm">
            <MailCheck className="h-5 w-5" />
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-tight text-zinc-900">
            Confirmar cadastro
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Ative sua conta confirmando que este e-mail pertence a você.
          </p>
        </div>

        <ConfirmSignupCard
          token={cleanToken}
          isValid={isValid}
          invalidReason={invalidReason}
          pendingAccount={pendingAccount}
        />
      </div>
    </div>
  );
}
