"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  Calendar,
  Camera,
  Check,
  Heart,
  Image as ImageIcon,
  Pencil,
  Settings,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { ProfileUserData } from "@/lib/profile-data";
import { toggleFollowAction, updateProfileAction } from "@/app/actions";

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

function formatMemberSincePt(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(iso));
}

async function resizeImageFileToDataUrl(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Falha ao ler arquivo de imagem."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Arquivo não é uma imagem válida."));
    image.src = dataUrl;
  });

  const maxSize = 256;
  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return dataUrl;
  }

  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

export function ProfileSidebar({
  profile,
  isOwner,
  isAuthenticated,
}: ProfileSidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatarUrl);
  const [bio, setBio] = useState<string | null>(profile.bio);
  const [imgError, setImgError] = useState(false);

  const [isFollowing, setIsFollowing] = useState(profile.isFollowing);
  const [followersCount, setFollowersCount] = useState(profile.followersCount);
  const [isHoveringFollow, setIsHoveringFollow] = useState(false);
  const [followError, setFollowError] = useState<string | null>(null);
  const [isFollowPending, startFollowTransition] = useTransition();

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
      setEditError("Selecione um arquivo de imagem válido (PNG, JPG, WEBP ou GIF).");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setEditError("A imagem selecionada excede 5 MB. Escolha um arquivo menor.");
      return;
    }

    try {
      setEditError(null);
      const resizedDataUrl = await resizeImageFileToDataUrl(file);
      setAvatarDraft(resizedDataUrl);
      setPreviewError(false);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : "Não foi possível processar a imagem."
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
        setEditError(res.error ?? "Não foi possível atualizar seu perfil.");
        return;
      }

      setAvatarUrl(res.data.avatarUrl);
      setBio(res.data.bio);
      setImgError(false);
      setIsEditing(false);
      setSaveFeedback("Perfil atualizado com sucesso.");
      router.refresh();
    });
  };

  const handleToggleFollow = () => {
    setFollowError(null);

    if (!isAuthenticated) {
      const next = pathname || `/perfil/${profile.username}`;
      router.push(`/login?next=${encodeURIComponent(next)}`);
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

    startFollowTransition(async () => {
      const res = await toggleFollowAction(profile.id);
      if (res.ok && res.data) {
        setIsFollowing(res.data.following);
        setFollowersCount(res.data.followersCount);
        router.refresh();
      } else {
        setIsFollowing(prevFollowing);
        setFollowersCount(prevFollowersCount);
        setFollowError(res.error ?? "Não foi possível atualizar o status.");
      }
    });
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
              alt={`Foto de perfil de ${profile.name}`}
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
              aria-label={`Iniciais de ${profile.name}`}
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
              title="Alterar foto ou bio"
              className="absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 bg-white text-zinc-700 shadow-sm transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 lg:right-3 lg:bottom-3 lg:h-10 lg:w-10"
            >
              <Camera className="h-4 w-4" />
              <span className="sr-only">Alterar foto de perfil</span>
            </button>
          )}
        </div>

        <div className="min-w-0 lg:mt-4">
          <h1 className="truncate text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
            {profile.name}
          </h1>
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
              Editar perfil
            </h2>
            <button
              type="button"
              onClick={cancelEditor}
              className="rounded-md p-1 text-zinc-400 hover:bg-stone-100 hover:text-zinc-700"
              aria-label="Fechar edição"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-avatar-url"
              className="block text-xs font-medium text-zinc-700"
            >
              URL ou foto do avatar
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
                isDataUrlDraft
                  ? "Foto local carregada (digite uma URL para substituir)"
                  : "https://exemplo.com/minha-foto.jpg"
              }
              className="w-full rounded-lg border border-stone-200 bg-stone-50/70 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-stone-50"
              >
                <ImageIcon className="h-3.5 w-3.5 text-amber-700" />
                Escolher foto
              </button>
              {avatarDraft.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAvatarDraft("");
                    setPreviewError(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:border-rose-200 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remover
                </button>
              )}
            </div>
            {previewError && (
              <p className="text-[11px] text-amber-700">
                Não foi possível carregar a prévia dessa URL. Verifique o link
                da imagem.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="profile-bio"
                className="block text-xs font-medium text-zinc-700"
              >
                Bio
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
              placeholder="Conte sobre sua trajetória na panificação, estilo de fermentação ou especialidade..."
              className="w-full resize-none rounded-lg border border-stone-200 bg-stone-50/70 px-3 py-2 text-xs leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-amber-600 focus:bg-white focus:outline-none"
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
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" />
              {isSavePending ? "Salvando..." : "Salvar alterações"}
            </button>
            <button
              type="button"
              onClick={cancelEditor}
              disabled={isSavePending}
              className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-stone-50 disabled:opacity-60"
            >
              Cancelar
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
            <p className="text-xs italic text-zinc-400">
              Adicione uma bio para contar sua história e especialidades na
              panificação.
            </p>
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
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 shadow-sm transition-colors hover:border-stone-400 hover:bg-stone-50"
            >
              <Pencil className="h-3.5 w-3.5 text-amber-700" />
              Editar perfil
            </button>
          ) : isAuthenticated ? (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={handleToggleFollow}
                disabled={isFollowPending}
                aria-pressed={isFollowing}
                onMouseEnter={() => setIsHoveringFollow(true)}
                onMouseLeave={() => setIsHoveringFollow(false)}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium shadow-sm transition-colors disabled:opacity-70 ${
                  isFollowing
                    ? isHoveringFollow
                      ? "border border-rose-200 bg-rose-50 text-rose-700"
                      : "border border-stone-300 bg-stone-100 text-zinc-900"
                    : "bg-zinc-900 text-white hover:bg-zinc-800"
                }`}
              >
                {isFollowing ? (
                  <>
                    <UserCheck className="h-4 w-4" />
                    <span>
                      {isHoveringFollow ? "Deixar de seguir" : "Seguindo"}
                    </span>
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    <span>Seguir</span>
                  </>
                )}
              </button>
              {followError && (
                <p className="text-xs text-rose-600">{followError}</p>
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
          {followersCount === 1 ? "seguidor" : "seguidores"}
        </span>
        <span aria-hidden="true" className="text-zinc-300">
          ·
        </span>
        <span className="tabular-nums">
          <strong className="font-semibold text-zinc-900">
            {profile.followingCount}
          </strong>{" "}
          seguindo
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
            {profile.recipesCount === 1
              ? "fórmula pública"
              : "fórmulas públicas"}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <Heart className="h-4 w-4 shrink-0 text-zinc-400" />
          <span className="tabular-nums">
            <strong className="font-medium text-zinc-800">
              {profile.totalLikesReceived}
            </strong>{" "}
            {profile.totalLikesReceived === 1
              ? "curtida recebida"
              : "curtidas recebidas"}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <Calendar className="h-4 w-4 shrink-0 text-zinc-400" />
          <span>No FornoLab desde {formatMemberSincePt(profile.createdAt)}</span>
        </div>

        {isOwner && (
          <div className="pt-1">
            <Link
              href="/conta"
              className="inline-flex items-center gap-2 text-xs font-medium text-zinc-600 transition-colors hover:text-amber-800 hover:underline"
            >
              <Settings className="h-3.5 w-3.5 text-amber-700" />
              Configurações da conta e privacidade
            </Link>
          </div>
        )}
      </div>
    </aside>
  );
}
