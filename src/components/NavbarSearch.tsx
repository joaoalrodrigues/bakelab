"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";

export function NavbarSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlQuery = pathname === "/explorar" ? (searchParams.get("q") ?? "") : "";

  const [query, setQuery] = useState(urlQuery);

  useEffect(() => {
    if (pathname === "/explorar") {
      setQuery(urlQuery);
    }
  }, [pathname, urlQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    const params = new URLSearchParams();
    if (pathname === "/explorar" && searchParams.get("aba") === "em-alta") {
      params.set("aba", "em-alta");
    }
    if (trimmed.length > 0) {
      params.set("q", trimmed);
    }
    const qs = params.toString();
    router.push(qs ? `/explorar?${qs}` : "/explorar");
  };

  return (
    <form onSubmit={handleSubmit} className="relative w-full max-w-xs sm:max-w-sm">
      <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Pesquisar fórmulas ou @padeiro..."
        aria-label="Pesquisar fórmulas ou padeiros"
        className="w-full rounded-lg border border-stone-200 bg-stone-50/80 py-1.5 pr-3 pl-8 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none sm:text-sm"
      />
    </form>
  );
}
