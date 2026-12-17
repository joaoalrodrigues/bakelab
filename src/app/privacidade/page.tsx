import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, FileText, Shield } from "lucide-react";

export const metadata: Metadata = {
  title: "Política de Privacidade · FornoLab",
  description: "Política de privacidade provisória da plataforma FornoLab.",
};

export default function PrivacidadePage() {
  return (
    <div className="mx-auto max-w-3xl py-4 sm:py-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-800">
              <Shield className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
                Política de Privacidade
              </h1>
              <p className="text-xs text-zinc-500">
                Versão provisória · transparência sobre seus dados no FornoLab
              </p>
            </div>
          </div>

          <Link
            href="/termos"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100"
          >
            <FileText className="h-3.5 w-3.5 text-amber-700" />
            Termos de Uso
          </Link>
        </div>

        <div className="mt-6 space-y-5 text-sm leading-relaxed text-zinc-700">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
            Este documento é uma versão provisória criada para explicar de forma
            direta quais dados são coletados durante o uso do FornoLab.
          </div>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              1. Dados que coletamos
            </h2>
            <p>
              Ao criar uma conta, armazenamos seu nome, nome de usuário (
              <span className="font-mono">@usuario</span>), endereço de e-mail e
              o hash criptografado da sua senha (nunca armazenamos sua senha em
              texto puro). Também guardamos as fórmulas, versões, diários de
              fornada, foto/bio de perfil e catálogo de preços que você optar
              por cadastrar.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              2. O que é público e o que é privado
            </h2>
            <p>
              Seu endereço de e-mail, suas fórmulas marcadas como privadas e seu
              catálogo de preços de insumos são privados e não aparecem no seu
              perfil público. Apenas seu nome,{" "}
              <span className="font-mono">@usuario</span>, bio, foto de perfil e
              fórmulas marcadas como públicas ficam visíveis para visitantes.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              3. Cookies e autenticação
            </h2>
            <p>
              Utilizamos um cookie de sessão seguro (<code>httpOnly</code>)
              apenas para manter você conectado à sua conta. Não utilizamos
              cookies de publicidade de terceiros.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              4. Uso e compartilhamento de dados
            </h2>
            <p>
              Seus dados são utilizados exclusivamente para operar as
              funcionalidades da plataforma. Não vendemos nem compartilhamos seu
              e-mail ou receitas privadas com terceiros.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900">
              5. Controle dos seus dados
            </h2>
            <p>
              Você pode revisar suas configurações em{" "}
              <Link
                href="/conta"
                className="font-medium text-amber-800 underline hover:text-amber-900"
              >
                Configurações da Conta
              </Link>
              , alterar a visibilidade das suas receitas ou excluir fórmulas a
              qualquer momento.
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
