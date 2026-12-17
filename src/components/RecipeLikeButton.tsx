"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Heart } from "lucide-react";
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
  const pathname = usePathname();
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
      const next = pathname || "/explorar";
      router.push(`/login?next=${encodeURIComponent(next)}`);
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
    return (
      <span
        aria-label={`${likesCount} ${likesCount === 1 ? "curtida" : "curtidas"}`}
        title={`${likesCount} ${likesCount === 1 ? "curtida" : "curtidas"}`}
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
      aria-label={liked ? "Descurtir receita" : "Curtir receita"}
      title={
        isAuthenticated
          ? liked
            ? "Remover curtida"
            : "Curtir receita"
          : "Entre para curtir esta receita"
      }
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
