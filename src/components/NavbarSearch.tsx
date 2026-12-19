"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, Search, User } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { searchUsersByHandleAction } from "@/app/actions";
import type { UserSearchSummary } from "@/lib/profile-data";

export function NavbarSearch() {
  const t = useTranslations("nav");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isExplore = pathname === "/explorar";
  const urlQuery = isExplore ? (searchParams.get("q") ?? "") : "";

  const [query, setQuery] = useState(urlQuery);
  const [suggestions, setSuggestions] = useState<UserSearchSummary[]>([]);
  const [fetchedFor, setFetchedFor] = useState<string | null>(null);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const requestCounterRef = useRef(0);

  useEffect(() => {
    if (isExplore) {
      setQuery(urlQuery);
    }
  }, [isExplore, urlQuery]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!isDropdownOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isDropdownOpen]);

  const trimmedQuery = query.trim();
  const isHandleQuery = trimmedQuery.startsWith("@");

  // Fetch matching @users while typing @...
  useEffect(() => {
    if (!isHandleQuery) {
      setSuggestions([]);
      setFetchedFor(null);
      setIsDropdownOpen(false);
      setActiveIndex(-1);
      setIsLoadingSuggestions(false);
      return;
    }

    const requestId = ++requestCounterRef.current;
    setIsLoadingSuggestions(true);
    setIsDropdownOpen(true);

    const timer = window.setTimeout(async () => {
      const res = await searchUsersByHandleAction(trimmedQuery);
      if (requestId !== requestCounterRef.current) return;

      setSuggestions(res.ok && res.data ? res.data : []);
      setFetchedFor(trimmedQuery);
      setActiveIndex(-1);
      setIsLoadingSuggestions(false);
    }, 150);

    return () => window.clearTimeout(timer);
  }, [isHandleQuery, trimmedQuery]);

  const navigateToProfile = (username: string) => {
    setIsDropdownOpen(false);
    setActiveIndex(-1);
    router.push({ pathname: "/perfil/[username]", params: { username } });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();

    if (trimmed.startsWith("@")) {
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        navigateToProfile(suggestions[activeIndex].username);
        return;
      }

      const handle = trimmed.replace(/^@+/, "").trim().toLowerCase();
      if (!handle) {
        setIsDropdownOpen(true);
        return;
      }

      if (!/\s/.test(handle)) {
        let matches = suggestions;
        if (fetchedFor !== trimmed) {
          const res = await searchUsersByHandleAction(handle);
          matches = res.ok && res.data ? res.data : [];
        }

        const exactMatch = matches.find(
          (u) => u.username.toLowerCase() === handle
        );
        if (exactMatch) {
          navigateToProfile(exactMatch.username);
          return;
        }

        if (matches.length === 1) {
          navigateToProfile(matches[0].username);
          return;
        }

        if (matches.length === 0) {
          navigateToProfile(handle);
          return;
        }
      }
    }

    setIsDropdownOpen(false);
    if (trimmed.length > 0) {
      router.push({ pathname: "/explorar", query: { q: trimmed } });
    } else {
      router.push("/explorar");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isDropdownOpen || !isHandleQuery) return;

    if (e.key === "Escape") {
      setIsDropdownOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (suggestions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev <= 0 ? suggestions.length - 1 : prev - 1
      );
    }
  };

  const handleOnly = trimmedQuery.replace(/^@+/, "").trim();

  return (
    <div ref={containerRef} className="relative w-full sm:max-w-sm">
      <form onSubmit={handleSubmit} className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (isHandleQuery) {
              setIsDropdownOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchAria")}
          aria-expanded={isDropdownOpen && isHandleQuery}
          aria-autocomplete="list"
          className="w-full rounded-lg border border-stone-200 bg-stone-50/80 py-1.5 pr-3 pl-8 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none sm:text-sm"
        />
      </form>

      {isDropdownOpen && isHandleQuery && (
        <div
          role="listbox"
          aria-label={t("searchMatchedProfiles")}
          className="absolute right-0 left-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-stone-200 bg-white py-1 shadow-lg"
        >
          <div className="border-b border-stone-100 px-3 py-1.5 text-[11px] font-medium text-zinc-500">
            {t("searchResultsUsers")}
          </div>

          {isLoadingSuggestions && suggestions.length === 0 ? (
            <p className="px-3 py-2.5 text-xs text-zinc-500">
              {t("searchSearching")}
            </p>
          ) : suggestions.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-zinc-500">
              {handleOnly ? (
                <span>{t("searchResultsNoUsers", { query: handleOnly })}</span>
              ) : (
                <span>{t("searchTypeAfterAt")}</span>
              )}
            </div>
          ) : (
            <ul>
              {suggestions.map((user, index) => {
                const isActive = index === activeIndex;
                return (
                  <li key={user.id} role="option" aria-selected={isActive}>
                    <Link
                      href={{
                        pathname: "/perfil/[username]",
                        params: { username: user.username },
                      }}
                      onClick={() => {
                        setIsDropdownOpen(false);
                        setActiveIndex(-1);
                      }}
                      className={`flex items-center justify-between gap-2.5 px-3 py-2 text-xs transition-colors ${
                        isActive
                          ? "bg-amber-50 text-zinc-900"
                          : "text-zinc-700 hover:bg-stone-50 hover:text-zinc-900"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {user.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={user.avatarUrl}
                            alt={user.name}
                            className="h-7 w-7 shrink-0 rounded-full border border-stone-200 object-cover"
                          />
                        ) : (
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-stone-200 bg-stone-100 text-amber-700">
                            <User className="h-3.5 w-3.5" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-zinc-900">
                            {user.name}
                          </p>
                          <p className="truncate font-mono text-[11px] text-zinc-500">
                            @{user.username}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-zinc-400">
                        <span>
                          {tCommon("formulasCount", { count: user.recipesCount })}
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
