"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, MessageSquare, Send, Trash2, User, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import type { AuthUser } from "@/lib/auth";
import {
  addRecipeCommentAction,
  deleteRecipeCommentAction,
} from "@/app/actions";
import type { RecipeCommentEntry } from "@/lib/bake-log";
import { formatDateTime } from "@/lib/locale-format";

interface RecipeCommentsSectionProps {
  recipeId: string;
  recipeAuthorId: string | null;
  isPublic?: boolean;
  currentUser: AuthUser | null;
  isRecipeOwner: boolean;
  comments: RecipeCommentEntry[];
}

export function RecipeCommentsSection({
  recipeId,
  recipeAuthorId,
  isPublic = true,
  currentUser,
  isRecipeOwner,
  comments,
}: RecipeCommentsSectionProps) {
  const router = useRouter();
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("recipe");
  const tNav = useTranslations("nav");
  const tCommon = useTranslations("common");
  const submittingRef = useRef(false);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || isPending) {
      return;
    }

    setError(null);
    setSuccessMessage(null);
    submittingRef.current = true;

    startTransition(async () => {
      try {
        const res = await addRecipeCommentAction(recipeId, { body });
        if (!res.ok) {
          setError(res.error ?? t("commentsEmpty"));
          return;
        }
        setBody("");
        setSuccessMessage(t("commentsSubmit"));
        router.refresh();
      } finally {
        submittingRef.current = false;
      }
    });
  };

  const handleDelete = (commentId: string) => {
    setError(null);
    startTransition(async () => {
      const res = await deleteRecipeCommentAction(recipeId, commentId);
      if (!res.ok) {
        setError(res.error ?? tCommon("delete"));
        return;
      }
      router.refresh();
    });
  };

  return (
    <section
      id="comentarios-formula"
      className="rounded-xl border border-stone-200 bg-white shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-zinc-700" />
          <h2 className="text-base font-semibold text-zinc-900">
            {t("commentsTitle")}
          </h2>
          <span className="rounded-full bg-stone-200/80 px-2 py-0.5 font-mono text-xs font-medium text-zinc-700">
            {comments.length}
          </span>
        </div>
      </div>

      <div className="p-4 sm:p-5">
        {!isPublic ? (
          <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 text-sm text-zinc-600">
            <p>{t("commentsPrivateDisabled")}</p>
          </div>
        ) : currentUser ? (
          <form
            onSubmit={handleSubmit}
            className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/60 p-4"
          >
            <div>
              <label
                htmlFor="recipe-comment-body"
                className="mb-1.5 block text-xs font-medium text-zinc-700"
              >
                {t("commentsPlaceholder")}
              </label>
              <textarea
                id="recipe-comment-body"
                rows={2}
                maxLength={2000}
                value={body}
                onChange={(e) => {
                  setBody(e.target.value);
                  setSuccessMessage(null);
                }}
                placeholder={t("commentsPlaceholder")}
                className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none sm:text-sm"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {error}
              </p>
            )}

            {successMessage && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
              >
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  {successMessage}
                </span>
                <button
                  type="button"
                  onClick={() => setSuccessMessage(null)}
                  aria-label={tCommon("close")}
                  className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-zinc-500">
                <Link
                  href={{
                    pathname: "/perfil/[username]",
                    params: { username: currentUser.username },
                  }}
                  className="font-mono font-semibold text-zinc-700 transition-colors hover:text-amber-800 hover:underline"
                >
                  @{currentUser.username}
                </Link>
              </span>
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 sm:min-h-0 sm:px-3.5 sm:py-1.5"
              >
                <Send className="h-3.5 w-3.5" />
                {isPending ? tCommon("saving") : t("commentsSubmit")}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/70 p-4 sm:flex-row sm:items-center">
            <p className="text-sm text-zinc-600">{t("commentsLoginHint")}</p>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                href={{
                  pathname: "/login",
                  query: { next: `/recipes/${recipeId}` },
                }}
                className="inline-flex min-h-[44px] items-center rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100 sm:min-h-0"
              >
                {tNav("login")}
              </Link>
              <Link
                href={{
                  pathname: "/cadastro",
                  query: { next: `/recipes/${recipeId}` },
                }}
                className="inline-flex min-h-[44px] items-center rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 sm:min-h-0"
              >
                {tNav("signup")}
              </Link>
            </div>
          </div>
        )}

        <div className="mt-5 space-y-3">
          {comments.length === 0 ? (
            <p className="py-4 text-center text-sm text-zinc-500">
              {t("commentsEmpty")}
            </p>
          ) : (
            comments.map((comment) => {
              const isRecipeAuthor = Boolean(
                recipeAuthorId && comment.authorId === recipeAuthorId
              );
              const canDelete = Boolean(
                currentUser &&
                  (comment.authorId === currentUser.id || isRecipeOwner)
              );

              return (
                <article
                  key={comment.id}
                  className="group rounded-lg border border-stone-200 bg-white p-4 transition-colors hover:border-stone-300"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={{
                          pathname: "/perfil/[username]",
                          params: { username: comment.authorUsername },
                        }}
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-zinc-800 transition-colors hover:text-amber-800 hover:underline"
                      >
                        {comment.authorAvatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={comment.authorAvatarUrl}
                            alt={comment.authorName}
                            className="h-5 w-5 rounded-full object-cover"
                          />
                        ) : (
                          <User className="h-3.5 w-3.5 text-zinc-400" />
                        )}
                        @{comment.authorUsername}
                      </Link>

                      {isRecipeAuthor && (
                        <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                          {t("byAuthor")}
                        </span>
                      )}

                      <time
                        dateTime={comment.createdAt}
                        className="text-xs text-zinc-500"
                      >
                        {formatDateTime(comment.createdAt, intlLocale)}
                      </time>
                    </div>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(comment.id)}
                        disabled={isPending}
                        title={tCommon("delete")}
                        aria-label={tCommon("delete")}
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-opacity hover:bg-rose-50 hover:text-rose-600 sm:min-h-0 sm:min-w-0 sm:p-1.5 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                      >
                        <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      </button>
                    )}
                  </div>

                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-700">
                    {comment.body}
                  </p>
                </article>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
