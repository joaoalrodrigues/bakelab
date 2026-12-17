import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, FileText, Shield } from "lucide-react";

export const metadata: Metadata = {
  title: "Termos de Uso · FornoLab",
  description: "Termos de uso provisórios da plataforma FornoLab.",
};

export default function TermosPage() {
  return (
    <div className="mx-auto max-w-3xl py-4 sm:py-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-800">
              <FileText className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
                Termos de Uso
              </h1>
              <p className="text-xs text-zinc-500">
                Versão provisória · sujeita a atualização antes do lançamento
                definitivo
              </p>
            </div>
          </div>

          <Link
            href="/privacidade"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100"
          >
            <Shield className="h-3.5 w-3.5 text-amber-700" />
            Política de Privacidade
          </Link>
        </div>

        <div className="mt-6 space-y-5 text-sm leading-relaxed text-zinc-700">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
            Este documento é uma versão provisória criada para dar transparência
            durante a fase de testes do FornoLab.
          </div>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              1. Uso da plataforma
            </h2>
            <p>
              O FornoLab é um caderno digital para registrar, versionar e
              escalar fórmulas de panificação e confeitaria, além de manter
              diários de fornada e compartilhar receitas com a comunidade.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              2. Sua conta e responsabilidade
            </h2>
            <p>
              Você é responsável por manter a confidencialidade da sua senha e
              pelas fórmulas, comentários e anotações publicados sob o seu{" "}
              <span className="font-mono">@usuario</span>.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              3. Conteúdo público e privado
            </h2>
            <p>
              Novas fórmulas são criadas como privadas por padrão. Ao tornar uma
              fórmula pública, você autoriza que outros usuários visualizem,
              curtam e façam cópias (<em>forks</em>) mantendo o crédito de
              origem. Você continua titular do conteúdo que cria e pode tornar
              fórmulas privadas ou excluí-las quando desejar.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              4. Conduta na comunidade
            </h2>
            <p>
              Não publique conteúdo ilícito, ofensivo, spam ou material que
              viole direitos de terceiros. Contas que violem estas regras podem
              ter o conteúdo removido ou o acesso suspenso.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              5. Disponibilidade e alterações
            </h2>
            <p>
              A plataforma está em evolução contínua e pode passar por ajustes
              técnicos ou atualizações destes termos. Sempre que houver mudanças
              relevantes, esta página será atualizada.
            </p>
          </section>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-stone-200 pt-5">
          <Link
            href="/cadastro"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar ao cadastro
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-50"
          >
            Página inicial
          </Link>
        </div>
      </div>
    </div>
  );
}
