import Link from "next/link";
import { Compass, Home, UserX } from "lucide-react";

export default function ProfileNotFound() {
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-stone-200 bg-white px-6 py-12 text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-stone-200 bg-stone-50 text-zinc-500">
        <UserX className="h-6 w-6" />
      </div>
      <h1 className="mt-4 text-xl font-bold tracking-tight text-zinc-900">
        Padeiro não encontrado
      </h1>
      <p className="mt-2 text-sm text-zinc-600">
        Não encontramos nenhum perfil público com esse nome de usuário.
        Verifique se o <span className="font-mono">@usuario</span> foi digitado
        corretamente ou explore a comunidade.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <Link
          href="/explorar"
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-zinc-800"
        >
          <Compass className="h-4 w-4" />
          Explorar comunidade
        </Link>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-stone-50"
        >
          <Home className="h-4 w-4" />
          Voltar ao início
        </Link>
      </div>
    </div>
  );
}
