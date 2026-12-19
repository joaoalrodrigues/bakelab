"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { loginAction, signupAction } from "@/app/auth-actions";
import {
  PASSWORD_MIN_LENGTH,
  validatePasswordStrength,
} from "@/lib/password-policy";

interface AuthFormProps {
  nextPath?: string;
  compact?: boolean;
}

export function SignupForm({ nextPath, compact = false }: AuthFormProps) {
  const [isPending, startTransition] = useTransition();

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<{
    email: string;
    message: string;
  } | null>(null);

  const passwordsMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  if (pendingConfirmation) {
    return (
      <div className="space-y-4">
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-left text-sm text-emerald-950"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div className="space-y-1.5">
              <p className="font-semibold">
                Confirme seu e-mail para concluir o cadastro
              </p>
              <p className="text-xs leading-relaxed text-emerald-900/90">
                {pendingConfirmation.message}
              </p>
              <p className="font-mono text-xs font-medium text-emerald-950">
                {pendingConfirmation.email}
              </p>
              <p className="text-xs text-emerald-900/80">
                Sua conta só será criada depois que você clicar no link enviado.
                Confira também a pasta de spam caso não apareça em alguns
                minutos.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Link
            href={
              nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login"
            }
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Ir para o login
          </Link>
          <button
            type="button"
            onClick={() => {
              setPendingConfirmation(null);
              setError(null);
            }}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-stone-200 bg-white px-4 py-2 text-xs font-medium text-zinc-600 transition-colors hover:bg-stone-50 hover:text-zinc-900"
          >
            Corrigir e-mail ou tentar novamente
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const passwordError = validatePasswordStrength(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    if (password !== confirmPassword) {
      setError("As senhas informadas não conferem.");
      return;
    }

    if (!acceptTerms) {
      setError(
        "Você precisa concordar com os Termos de Uso e a Política de Privacidade."
      );
      return;
    }

    startTransition(async () => {
      const res = await signupAction({
        name,
        username,
        email,
        password,
        confirmPassword,
        acceptTerms,
        nextPath,
      });

      if (!res.ok || !res.data) {
        setError(res.error ?? "Não foi possível criar a conta.");
        return;
      }

      setPendingConfirmation({
        email: res.data.email,
        message: res.data.message,
      });
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <div>
        <label className="block text-xs font-semibold text-zinc-700">
          Nome completo
        </label>
        <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
          <User className="ml-3 h-4 w-4 shrink-0 text-zinc-400" />
          <input
            type="text"
            required
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: Maria Oliveira"
            className="min-w-0 flex-1 bg-transparent py-2.5 pr-3 pl-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:py-2 sm:text-sm"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-zinc-700">
          Nome de usuário
        </label>
        <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
          <AtSign className="ml-3 h-4 w-4 shrink-0 text-zinc-400" />
          <input
            type="text"
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="maria_levain"
            className="min-w-0 flex-1 bg-transparent py-2.5 pr-3 pl-2 font-mono text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:py-2 sm:text-sm"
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
        <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
          <Mail className="ml-3 h-4 w-4 shrink-0 text-zinc-400" />
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="maria@exemplo.com"
            className="min-w-0 flex-1 bg-transparent py-2.5 pr-3 pl-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:py-2 sm:text-sm"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-zinc-700">
          Senha
        </label>
        <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
          <Lock className="ml-3 h-4 w-4 shrink-0 text-zinc-400" />
          <input
            type={showPassword ? "text" : "password"}
            required
            minLength={PASSWORD_MIN_LENGTH}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={`Mínimo de ${PASSWORD_MIN_LENGTH} caracteres (letras e números)`}
            className="min-w-0 flex-1 bg-transparent py-2.5 pr-1 pl-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:py-2 sm:text-sm"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
            title={showPassword ? "Ocultar senha" : "Mostrar senha"}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-r-lg text-zinc-500 transition-colors hover:text-zinc-800 sm:min-h-0 sm:min-w-0 sm:px-3 sm:py-2"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
        <p className="mt-1 text-[11px] text-zinc-500">
          Use ao menos {PASSWORD_MIN_LENGTH} caracteres com letras e números.
        </p>
      </div>

      <div>
        <label className="block text-xs font-semibold text-zinc-700">
          Confirmar senha
        </label>
        <div
          className={`mt-1 flex items-center rounded-lg border bg-stone-50/50 focus-within:bg-white ${
            passwordsMismatch
              ? "border-rose-400 focus-within:border-rose-500"
              : "border-stone-200 focus-within:border-amber-600"
          }`}
        >
          <Lock className="ml-3 h-4 w-4 shrink-0 text-zinc-400" />
          <input
            type={showConfirmPassword ? "text" : "password"}
            required
            minLength={PASSWORD_MIN_LENGTH}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Repita sua senha"
            aria-invalid={passwordsMismatch}
            className="min-w-0 flex-1 bg-transparent py-2.5 pr-1 pl-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:py-2 sm:text-sm"
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword((prev) => !prev)}
            aria-label={
              showConfirmPassword
                ? "Ocultar confirmação de senha"
                : "Mostrar confirmação de senha"
            }
            title={
              showConfirmPassword
                ? "Ocultar confirmação de senha"
                : "Mostrar confirmação de senha"
            }
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-r-lg text-zinc-500 transition-colors hover:text-zinc-800 sm:min-h-0 sm:min-w-0 sm:px-3 sm:py-2"
          >
            {showConfirmPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
        {passwordsMismatch && (
          <p className="mt-1 text-[11px] font-medium text-rose-700">
            As senhas não conferem.
          </p>
        )}
      </div>

      <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 pt-0.5 text-xs leading-relaxed text-zinc-600">
        <input
          type="checkbox"
          required
          checked={acceptTerms}
          onChange={(e) => setAcceptTerms(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-stone-300 text-amber-700 focus:ring-amber-600"
        />
        <span>
          Li e concordo com os{" "}
          <Link
            href="/termos"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-amber-800 underline hover:text-amber-900"
          >
            Termos de Uso
          </Link>{" "}
          e a{" "}
          <Link
            href="/privacidade"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-amber-800 underline hover:text-amber-900"
          >
            Política de Privacidade
          </Link>
          .
        </span>
      </label>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-50"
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
  const [showPassword, setShowPassword] = useState(false);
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
        <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
          <Mail className="ml-3 h-4 w-4 shrink-0 text-zinc-400" />
          <input
            type="text"
            required
            autoComplete="username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="voce@exemplo.com ou @seu_usuario"
            className="min-w-0 flex-1 bg-transparent py-2.5 pr-3 pl-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:py-2 sm:text-sm"
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <label className="block text-xs font-semibold text-zinc-700">
            Senha
          </label>
          <Link
            href="/esqueci-senha"
            className="text-xs font-medium text-amber-800 hover:underline"
          >
            Esqueci minha senha
          </Link>
        </div>
        <div className="mt-1 flex items-center rounded-lg border border-stone-200 bg-stone-50/50 focus-within:border-amber-600 focus-within:bg-white">
          <Lock className="ml-3 h-4 w-4 shrink-0 text-zinc-400" />
          <input
            type={showPassword ? "text" : "password"}
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Sua senha"
            className="min-w-0 flex-1 bg-transparent py-2.5 pr-1 pl-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:py-2 sm:text-sm"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
            title={showPassword ? "Ocultar senha" : "Mostrar senha"}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-r-lg text-zinc-500 transition-colors hover:text-zinc-800 sm:min-h-0 sm:min-w-0 sm:px-3 sm:py-2"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-50"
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
