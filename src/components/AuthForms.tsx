"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Mail, User, AtSign } from "lucide-react";
import { loginAction, signupAction } from "@/app/auth-actions";

interface AuthFormProps {
  nextPath?: string;
  compact?: boolean;
}

export function SignupForm({ nextPath, compact = false }: AuthFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await signupAction({
        name,
        username,
        email,
        password,
        nextPath,
      });

      if (!res.ok || !res.data) {
        setError(res.error ?? "Não foi possível criar a conta.");
        return;
      }

      router.push(res.data.redirectTo);
      router.refresh();
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <div>
        <label className="block text-xs font-semibold text-zinc-700">
          Nome completo
        </label>
        <div className="relative mt-1">
          <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: Maria Oliveira"
            className="w-full rounded-lg border border-stone-200 bg-stone-50/50 py-2 pr-3 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-zinc-700">
          Nome de usuário
        </label>
        <div className="relative mt-1">
          <AtSign className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="maria_levain"
            className="w-full rounded-lg border border-stone-200 bg-stone-50/50 py-2 pr-3 pl-9 font-mono text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
          />
        </div>
        {!compact && (
          <p className="mt-1 text-[11px] text-zinc-500">
            De 3 a 24 caracteres (letras minúsculas, números, _, . ou -).
          </p>
        )}
      </div>

      <div>
        <label className="block text-xs font-semibold text-zinc-700">
          E-mail
        </label>
        <div className="relative mt-1">
          <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="maria@exemplo.com"
            className="w-full rounded-lg border border-stone-200 bg-stone-50/50 py-2 pr-3 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-zinc-700">
          Senha
        </label>
        <div className="relative mt-1">
          <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mínimo de 6 caracteres"
            className="w-full rounded-lg border border-stone-200 bg-stone-50/50 py-2 pr-3 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-50"
      >
        <span>{isPending ? "Criando conta..." : "Criar conta gratuita"}</span>
        <ArrowRight className="h-4 w-4" />
      </button>

      <p className="text-center text-xs text-zinc-500">
        Já tem uma conta?{" "}
        <Link
          href={nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login"}
          className="font-semibold text-amber-800 hover:underline"
        >
          Entrar
        </Link>
      </p>
    </form>
  );
}

export function LoginForm({ nextPath }: AuthFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await loginAction({
        identifier,
        password,
        nextPath,
      });

      if (!res.ok || !res.data) {
        setError(res.error ?? "Não foi possível entrar.");
        return;
      }

      router.push(res.data.redirectTo);
      router.refresh();
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-semibold text-zinc-700">
          E-mail ou nome de usuário
        </label>
        <div className="relative mt-1">
          <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="clara@fornolab.app ou @clara_levain"
            className="w-full rounded-lg border border-stone-200 bg-stone-50/50 py-2 pr-3 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-zinc-700">
          Senha
        </label>
        <div className="relative mt-1">
          <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Sua senha"
            className="w-full rounded-lg border border-stone-200 bg-stone-50/50 py-2 pr-3 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-50"
      >
        <span>{isPending ? "Entrando..." : "Entrar no caderno"}</span>
        <ArrowRight className="h-4 w-4" />
      </button>

      <p className="text-center text-xs text-zinc-500">
        Ainda não tem conta?{" "}
        <Link
          href={
            nextPath
              ? `/cadastro?next=${encodeURIComponent(nextPath)}`
              : "/cadastro"
          }
          className="font-semibold text-amber-800 hover:underline"
        >
          Criar conta gratuita
        </Link>
      </p>
    </form>
  );
}
