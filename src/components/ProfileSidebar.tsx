"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { usePathname as useRawPathname } from "next/navigation";
import {
  BookOpen,
  Calendar,
  Camera,
  Check,
  Heart,
  Image as ImageIcon,
  Pencil,
  Settings,
  Sparkles,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { getIntlLocale, type AppLocale } from "@/i18n/routing";
import type { ProfileUserData } from "@/lib/profile-data";
import { toggleFollowAction, updateProfileAction } from "@/app/actions";
import { resizeImageFileToDataUrl } from "@/lib/client-image";

interface ProfileSidebarProps {
  profile: ProfileUserData;
  isOwner: boolean;
  isAuthenticated: boolean;
}

const MAX_BIO_LENGTH = 300;

function getInitials(name: string, username: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  if (parts.length === 1 && parts[0].length >= 2) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return username.slice(0, 2).toUpperCase();
}

function formatMemberSince(iso: string, intlLocale: string): string {
  return new Intl.DateTimeFormat(intlLocale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(iso));
}

export function ProfileSidebar({
  profile,
  isOwner,
  isAuthenticated,
}: ProfileSidebarProps) {
  const router = useRouter();
  const rawPathname = useRawPathname();
  const locale = useLocale() as AppLocale;
  const intlLocale = getIntlLocale(locale);
  const t = useTranslations("profile");
  const tCommon = useTranslations("common");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatarUrl);
  const [bio, setBio] = useState<string | null>(profile.bio);
  const [imgError, setImgError] = useState(false);

  const [isFollowing, setIsFollowing] = useState(profile.isFollowing);
  const [followersCount, setFollowersCount] = useState(profile.followersCount);
  const [followError, setFollowError] = useState<string | null>(null);
  const [isFollowBusy, setIsFollowBusy] = useState(false);

  const [isEditing, setIsEditing] = useState(false);
  const [avatarDraft, setAvatarDraft] = useState(profile.avatarUrl ?? "");
  const [bioDraft, setBioDraft] = useState(profile.bio ?? "");
  const [previewError, setPreviewError] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [isSavePending, startSaveTransition] = useTransition();

  useEffect(() => {
    setAvatarUrl(profile.avatarUrl);
    setImgError(false);
  }, [profile.avatarUrl]);

  useEffect(() => {
    setBio(profile.bio);
  }, [profile.bio]);

  useEffect(() => {
    setIsFollowing(profile.isFollowing);
  }, [profile.isFollowing]);

  useEffect(() => {
    setFollowersCount(profile.followersCount);
  }, [profile.followersCount]);

  const initials = getInitials(profile.name, profile.username);
  const activeAvatarSrc = isEditing ? avatarDraft.trim() || null : avatarUrl;
  const activeImgBroken = isEditing ? previewError : imgError;

  const openEditor = () => {
    setAvatarDraft(avatarUrl ?? "");
    setBioDraft(bio ?? "");
    setPreviewError(false);
    setEditError(null);
    setSaveFeedback(null);
    setIsEditing(true);
  };

  const cancelEditor = () => {
    setIsEditing(false);
    setEditError(null);
    setPreviewError(false);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setEditError(t("avatarInvalidType"));
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setEditError(t("avatarTooLarge"));
      return;
    }

    try {
      setEditError(null);
      const resizedDataUrl = await resizeImageFileToDataUrl(file, {
        maxDimension: 256,
        quality: 0.85,
        maxDataUrlLength: 340_000,
      });
      setAvatarDraft(resizedDataUrl);
      setPreviewError(false);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : t("avatarProcessError")
      );
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleSaveProfile = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setEditError(null);
    setSaveFeedback(null);

    startSaveTransition(async () => {
      const res = await updateProfileAction({
        avatarUrl: avatarDraft,
        bio: bioDraft,
      });

      if (!res.ok || !res.data) {
        setEditError(res.error ?? t("profileSaveError"));
        return;
      }

      setAvatarUrl(res.data.avatarUrl);
      setBio(res.data.bio);
      setImgError(false);
      setIsEditing(false);
      setSaveFeedback(t("profileSaved"));
      router.refresh();
    });
  };

  const handleToggleFollow = async () => {
    if (isFollowBusy) return;
    setFollowError(null);

    if (!isAuthenticated) {
      const next = rawPathname || `/perfil/${profile.username}`;
      router.push({ pathname: "/login", query: { next } });
      return;
    }

    const prevFollowing = isFollowing;
    const prevFollowersCount = followersCount;
    const nextFollowing = !prevFollowing;
    const nextFollowersCount = Math.max(
      0,
      prevFollowersCount + (nextFollowing ? 1 : -1)
    );

    setIsFollowing(nextFollowing);
    setFollowersCount(nextFollowersCount);
    setIsFollowBusy(true);

    try {
      const res = await toggleFollowAction(profile.id);
      if (res.ok && res.data) {
        setIsFollowing(res.data.following);
        setFollowersCount(res.data.followersCount);
        router.refresh();
      } else {
        setIsFollowing(prevFollowing);
        setFollowersCount(prevFollowersCount);
        setFollowError(res.error ?? t("followError"));
      }
    } catch {
      setIsFollowing(prevFollowing);
      setFollowersCount(prevFollowersCount);
      setFollowError(t("followError"));
    } finally {
      setIsFollowBusy(false);
    }
  };

  const isDataUrlDraft = avatarDraft.trim().startsWith("data:image/");

  return (
    <aside className="space-y-5">
      {/* Avatar + Identity (GitHub responsive style) */}
      <div className="flex items-center gap-4 lg:block">
        <div className="relative h-20 w-20 shrink-0 lg:mx-auto lg:h-64 lg:w-64">
          {activeAvatarSrc && !activeImgBroken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={activeAvatarSrc}
              alt={t("avatarAlt", { name: profile.name })}
              onError={() => {
                if (isEditing) {
                  setPreviewError(true);
                } else {
                  setImgError(true);
                }
              }}
              className="h-full w-full rounded-full border-2 border-stone-200 bg-white object-cover shadow-sm"
            />
          ) : (
            <div
              aria-label={t("initialsAlt", { name: profile.name })}
              className="flex h-full w-full items-center justify-center rounded-full border-2 border-stone-200 bg-gradient-to-br from-zinc-900 via-zinc-800 to-amber-900 font-semibold text-amber-200 shadow-sm"
            >
              <span className="text-2xl tracking-tight lg:text-6xl">
                {initials}
              </span>
            </div>
          )}

          {isOwner && !isEditing && (
            <button
              type="button"
              onClick={openEditor}
              title={t("changePhotoTitle")}
              className="absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 bg-white text-zinc-700 shadow-sm transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 lg:right-3 lg:bottom-3 lg:h-10 lg:w-10"
            >
              <Camera className="h-4 w-4" />
              <span className="sr-only">{t("changePhotoSr")}</span>
            </button>
          )}
        </div>

        <div className="min-w-0 lg:mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="min-w-0 break-words text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
              {profile.name}
            </h1>
            {profile.plan === "PRO" && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-amber-900">
                <Sparkles className="h-2.5 w-2.5" />
                {tCommon("pro")}
              </span>
            )}
          </div>
          <p className="truncate font-mono text-sm text-zinc-500 sm:text-base">
            @{profile.username}
          </p>
        </div>
      </div>

      {/* Bio or Inline Edit Form */}
      {isOwner && isEditing ? (
        <form
          onSubmit={handleSaveProfile}
          className="space-y-3.5 rounded-xl border border-stone-200 bg-white p-4 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-700">
              {t("editProfile")}
            </h2>
            <button
              type="button"
              onClick={cancelEditor}
              className="rounded-md p-1 text-zinc-400 hover:bg-stone-100 hover:text-zinc-700"
              aria-label={t("closeEditAria")}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-avatar-url"
              className="block text-xs font-medium text-zinc-700"
            >
              {t("avatarLabel")}
            </label>
            <input
              id="profile-avatar-url"
              type="text"
              value={isDataUrlDraft ? "" : avatarDraft}
              onChange={(e) => {
                setAvatarDraft(e.target.value);
                setPreviewError(false);
              }}
              placeholder={
                isDataUrlDraft ? t("avatarLocalLoaded") : t("avatarPlaceholder")
              }
              className="w-full rounded-lg border border-stone-200 bg-stone-50/70 px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none sm:text-xs"
            />
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-stone-50 sm:min-h-0"
              >
                <ImageIcon className="h-3.5 w-3.5 text-amber-700" />
                {t("avatarUpload")}
              </button>
              {avatarDraft.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAvatarDraft("");
                    setPreviewError(false);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:border-rose-200 hover:bg-rose-50 sm:min-h-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t("avatarRemove")}
                </button>
              )}
            </div>
            {previewError && (
              <p className="text-[11px] text-amber-700">
                {t("avatarPreviewError")}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="profile-bio"
                className="block text-xs font-medium text-zinc-700"
              >
                {t("bioLabel")}
              </label>
              <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                {bioDraft.length}/{MAX_BIO_LENGTH}
              </span>
            </div>
            <textarea
              id="profile-bio"
              rows={4}
              maxLength={MAX_BIO_LENGTH}
              value={bioDraft}
              onChange={(e) => setBioDraft(e.target.value)}
              placeholder={t("bioPlaceholder")}
              className="w-full resize-none rounded-lg border border-stone-200 bg-stone-50/70 px-3 py-2 text-base leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none sm:text-xs"
            />
          </div>

          {editError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {editError}
            </p>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={isSavePending}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-60 sm:min-h-0"
            >
              <Check className="h-3.5 w-3.5" />
              {isSavePending ? tCommon("saving") : t("saveChanges")}
            </button>
            <button
              type="button"
              onClick={cancelEditor}
              disabled={isSavePending}
              className="min-h-[44px] rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-stone-50 disabled:opacity-60 sm:min-h-0"
            >
              {tCommon("cancel")}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-3.5">
          {bio ? (
            <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-700">
              {bio}
            </p>
          ) : isOwner ? (
            <p className="text-xs italic text-zinc-400">{t("bioEmptyOwner")}</p>
          ) : null}

          {saveFeedback && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
              {saveFeedback}
            </p>
          )}

          {isOwner ? (
            <button
              type="button"
              onClick={openEditor}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 shadow-sm transition-colors hover:border-stone-400 hover:bg-stone-50 sm:min-h-0"
            >
              <Pencil className="h-3.5 w-3.5 text-amber-700" />
              {t("editProfile")}
            </button>
          ) : isAuthenticated ? (
            <div className="space-y-1.5">
              {isFollowing ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
                    <UserCheck className="h-4 w-4 shrink-0" />
                    <span>{t("following")}</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleFollow}
                    disabled={isFollowBusy}
                    aria-label={t("unfollowAria", {
                      username: profile.username,
                    })}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 shadow-sm transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60"
                  >
                    <UserMinus className="h-4 w-4 shrink-0" />
                    <span>
                      {isFollowBusy ? t("followLoading") : t("unfollow")}
                    </span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleFollow}
                  disabled={isFollowBusy}
                  aria-label={t("followAria", { username: profile.username })}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-60"
                >
                  <UserPlus className="h-4 w-4 shrink-0" />
                  <span>{isFollowBusy ? t("followLoading") : t("follow")}</span>
                </button>
              )}
              {followError && (
                <p role="alert" className="text-xs text-rose-600">
                  {followError}
                </p>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* Followers / Following Counters */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-600">
        <Users className="h-4 w-4 shrink-0 text-zinc-400" />
        <span className="tabular-nums">
          <strong className="font-semibold text-zinc-900">
            {followersCount}
          </strong>{" "}
          {t("followersLabel", { count: followersCount })}
        </span>
        <span aria-hidden="true" className="text-zinc-300">
          ·
        </span>
        <span className="tabular-nums">
          <strong className="font-semibold text-zinc-900">
            {profile.followingCount}
          </strong>{" "}
          {t("followingLabel")}
        </span>
      </div>

      {/* Account Details (public only — email is strictly private in /conta) */}
      <div className="space-y-2.5 border-t border-stone-200 pt-4 text-sm text-zinc-600">
        <div className="flex items-center gap-2.5">
          <BookOpen className="h-4 w-4 shrink-0 text-zinc-400" />
          <span className="tabular-nums">
            <strong className="font-medium text-zinc-800">
              {profile.recipesCount}
            </strong>{" "}
            {t("publicFormulasLabel", { count: profile.recipesCount })}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <Heart className="h-4 w-4 shrink-0 text-zinc-400" />
          <span className="tabular-nums">
            <strong className="font-medium text-zinc-800">
              {profile.totalLikesReceived}
            </strong>{" "}
            {t("likesReceivedLabel", { count: profile.totalLikesReceived })}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <Calendar className="h-4 w-4 shrink-0 text-zinc-400" />
          <span>
            {t("memberSince", {
              date: formatMemberSince(profile.createdAt, intlLocale),
            })}
          </span>
        </div>

        {isOwner && (
          <div className="pt-1">
            <Link
              href="/conta"
              className="inline-flex items-center gap-2 text-xs font-medium text-zinc-600 transition-colors hover:text-amber-800 hover:underline"
            >
              <Settings className="h-3.5 w-3.5 text-amber-700" />
              {t("accountSettings")}
            </Link>
          </div>
        )}
      </div>
    </aside>
  );
}
