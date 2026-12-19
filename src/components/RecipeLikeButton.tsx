"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname as useRawPathname } from "next/navigation";
import { Heart } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { toggleRecipeLikeAction } from "@/app/actions";

interface RecipeLikeButtonProps {
  recipeId: string;
  initialLiked: boolean;
  initialCount: number;
  isAuthenticated: boolean;
}

export function RecipeLikeButton({
  recipeId,
  initialLiked,
  initialCount,
  isAuthenticated,
}: RecipeLikeButtonProps) {
  const router = useRouter();
  const rawPathname = useRawPathname();
  const t = useTranslations("recipe");
  const tCommon = useTranslations("common");
  const [liked, setLiked] = useState(initialLiked);
  const [likesCount, setLikesCount] = useState(initialCount);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setLiked(initialLiked);
  }, [initialLiked]);

  useEffect(() => {
    setLikesCount(initialCount);
  }, [initialCount]);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    if (!isAuthenticated) {
      const next = rawPathname || "/explorar";
      router.push({ pathname: "/login", query: { next } });
      return;
    }

    const prevLiked = liked;
    const prevCount = likesCount;
    const nextLiked = !prevLiked;
    const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));

    setLiked(nextLiked);
    setLikesCount(nextCount);

    startTransition(async () => {
      const res = await toggleRecipeLikeAction(recipeId);
      if (res.ok && res.data) {
        setLiked(res.data.liked);
        setLikesCount(res.data.likesCount);
      } else {
        setLiked(prevLiked);
        setLikesCount(prevCount);
      }
    });
  };

  if (!isAuthenticated) {
    const label = tCommon("likesCount", { count: likesCount });
    return (
      <span
        aria-label={label}
        title={label}
        className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50/80 px-2 py-0.5 text-xs font-medium text-zinc-500 tabular-nums"
      >
        <Heart className="h-3.5 w-3.5" />
        <span>{likesCount}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={isPending}
      aria-pressed={liked}
      aria-label={liked ? t("unlikeRecipe") : t("likeRecipe")}
      title={liked ? t("removeLike") : t("likeRecipe")}
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium tabular-nums transition-colors disabled:opacity-70 ${
        liked
          ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
          : "border-stone-200 bg-stone-50/80 text-zinc-600 hover:border-rose-200 hover:bg-rose-50/60 hover:text-rose-700"
      }`}
    >
      <Heart className={`h-3.5 w-3.5 ${liked ? "fill-current" : ""}`} />
      <span>{likesCount}</span>
    </button>
  );
}
