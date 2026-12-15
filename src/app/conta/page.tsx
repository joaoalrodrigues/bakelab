import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Database,
  Globe,
  Lock,
  Mail,
  Settings,
  ShieldCheck,
  User,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { isDemoPlanSwitcherEnabled } from "@/lib/constants";
import { getPrivateAccountDetails } from "@/lib/profile-data";
import { CurrencySettingsForm } from "@/components/CurrencySettingsForm";
import { PlanSettingsForm } from "@/components/PlanSettingsForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Configurações da Conta · FornoLab",
  description:
    "Gerencie os dados privados da sua conta e acompanhe a privacidade das suas fórmulas no FornoLab.",
};

function formatDatePtUtc(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(iso));
}

export default async function AccountSettingsPage() {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    redirect("/login?next=/conta");
  }

  const { status, account } = await getPrivateAccountDetails(currentUser.id);

  if (!status.ready) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-6 text-sm text-amber-950">
        <div className="flex items-start gap-3">
          <Database className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">Banco de dados não conectado</p>
            <p className="mt-1">{status.message}</p>
          </div>
        </div>
      </div>
    );
  }

  if (!account) {
    redirect("/login?next=/conta");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
            <Settings className="h-3.5 w-3.5" />
            <span>área privada da conta</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            Configurações da Conta
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Informações pessoais visíveis apenas para você. Seu e-mail nunca é
            exibido no seu perfil público.
          </p>
        </div>

        <Link
          href={`/perfil/${encodeURIComponent(account.username)}`}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 shadow-sm transition-colors hover:bg-stone-50 sm:text-sm"
        >
          <User className="h-4 w-4 text-amber-700" />
          Ver meu perfil público
        </Link>
      </div>

      {/* Private Account Details Card */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-700" />
            <h2 className="text-sm font-semibold text-zinc-900">
              Dados da Conta
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-zinc-600">
            <Lock className="h-3 w-3 text-zinc-500" />
            Visível somente para você
          </span>
        </div>

        <dl className="divide-y divide-stone-100 px-5 text-sm">
          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Nome
            </dt>
            <dd className="font-medium text-zinc-900">{account.name}</dd>
          </div>

          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Nome de usuário
            </dt>
            <dd className="font-mono text-zinc-800">@{account.username}</dd>
          </div>

          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              <Mail className="h-3.5 w-3.5 text-amber-700" />
              E-mail privado
            </dt>
            <dd className="flex flex-col items-start gap-1 sm:items-end">
              <span className="font-mono text-zinc-900">{account.email}</span>
              <span className="text-[11px] text-zinc-500">
                Oculto para visitantes e outros usuários no perfil público.
              </span>
            </dd>
          </div>

          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              <Calendar className="h-3.5 w-3.5 text-zinc-400" />
              Conta criada em
            </dt>
            <dd className="text-zinc-700">
              {formatDatePtUtc(account.createdAt)}
            </dd>
          </div>
        </dl>
      </section>

      {/* Plan Settings */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">
              Plano da Conta
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {isDemoPlanSwitcherEnabled()
                ? "Compare o fluxo essencial (Gratuito) e os recursos de Custos & Catálogo Meus Insumos (PRO)."
                : "Seu plano atual no FornoLab."}
            </p>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
              account.plan === "PRO"
                ? "border-amber-300 bg-amber-100 text-amber-900"
                : "border-stone-200 bg-white text-zinc-700"
            }`}
          >
            {account.plan}
          </span>
        </div>

        <div className="p-5">
          {isDemoPlanSwitcherEnabled() ? (
            <PlanSettingsForm initialPlan={account.plan} />
          ) : (
            <div className="flex flex-col gap-2 text-xs text-zinc-600 sm:flex-row sm:items-center sm:justify-between">
              <p>
                {account.plan === "PRO"
                  ? "Seu plano PRO inclui cálculo de custos por receita/unidade e o catálogo global Meus Insumos sincronizado."
                  : "Seu plano Gratuito inclui fórmulas com Porcentagem do Padeiro, Rendimento, Grupos, Escala de bancada e Histórico."}
              </p>
              {account.plan === "PRO" && (
                <Link
                  href="/insumos"
                  className="inline-flex shrink-0 items-center gap-1 font-semibold text-amber-800 hover:underline"
                >
                  Abrir Meus Insumos
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Currency & Cost Preferences */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-900">
                Moeda &amp; Custo das Fórmulas
              </h2>
              <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                PRO
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500">
              Define o símbolo e a formatação local usada nos preços por kg e no
              cálculo de custo das suas receitas.
            </p>
          </div>
        </div>

        <div className="space-y-3 p-5">
          {account.plan !== "PRO" && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
              A precificação por kg e o cálculo de custos fazem parte do plano{" "}
              <strong>PRO</strong>. Você já pode deixar sua moeda preferida
              configurada abaixo.
            </div>
          )}
          <CurrencySettingsForm initialCurrency={account.currency} />
        </div>
      </section>

      {/* Formula Privacy Overview */}
      <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">
              Privacidade das suas fórmulas
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600">
              Novas fórmulas nascem como <strong>Privadas</strong> por padrão.
              Você pode alternar a visibilidade individualmente na página de
              cada receita.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:underline"
          >
            Gerenciar minhas receitas
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50/70 p-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-zinc-700">
                <Lock className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-semibold text-zinc-900">Privadas</p>
                <p className="text-[11px] text-zinc-500">
                  Visíveis apenas para você
                </p>
              </div>
            </div>
            <span className="font-mono text-xl font-bold text-zinc-900 tabular-nums">
              {account.privateRecipesCount}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-200 bg-white text-emerald-700">
                <Globe className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-semibold text-zinc-900">Públicas</p>
                <p className="text-[11px] text-zinc-500">
                  Visíveis no Explorar e perfil
                </p>
              </div>
            </div>
            <span className="font-mono text-xl font-bold text-emerald-900 tabular-nums">
              {account.publicRecipesCount}
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3 text-xs text-zinc-500">
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-amber-700" />
            Para editar sua foto de perfil ou bio pública, acesse seu perfil.
          </span>
          <Link
            href={`/perfil/${encodeURIComponent(account.username)}`}
            className="font-medium text-zinc-700 hover:text-amber-800 hover:underline"
          >
            Editar foto e bio →
          </Link>
        </div>
      </section>
    </div>
  );
}
