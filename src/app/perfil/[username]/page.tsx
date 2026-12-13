import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Database } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getPublicProfileByUsername } from "@/lib/profile-data";
import { ProfileSidebar } from "@/components/ProfileSidebar";
import { ProfileTopRecipesGrid } from "@/components/ProfileTopRecipesGrid";
import { ProfileActivitySection } from "@/components/ProfileActivitySection";

export const dynamic = "force-dynamic";

interface PublicProfilePageProps {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({
  params,
}: PublicProfilePageProps): Promise<Metadata> {
  const { username } = await params;
  const cleanHandle = decodeURIComponent(username).replace(/^@+/, "");

  return {
    title: `@${cleanHandle} · FornoLab`,
    description: `Perfil público de @${cleanHandle} no FornoLab — receitas de panificação, histórico de revisões e diário de fornadas.`,
  };
}

export default async function PublicProfilePage({
  params,
}: PublicProfilePageProps) {
  const [{ username }, currentUser] = await Promise.all([
    params,
    getCurrentUser(),
  ]);

  const { status, profile } = await getPublicProfileByUsername(
    username,
    currentUser?.id ?? null
  );

  if (!status.ready) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-6 text-sm text-amber-950">
        <div className="flex items-start gap-3">
          <Database className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">Banco de dados não conectado</p>
            <p className="mt-1">{status.message}</p>
            <Link
              href="/"
              className="mt-4 inline-block font-medium underline hover:text-amber-800"
            >
              Voltar para o início
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    notFound();
  }

  const isOwner = Boolean(currentUser && currentUser.id === profile.user.id);

  return (
    <div className="grid gap-8 lg:grid-cols-[296px_minmax(0,1fr)] lg:items-start">
      {/* Left Sidebar (GitHub-inspired profile column) */}
      <div className="lg:sticky lg:top-20">
        <ProfileSidebar
          profile={profile.user}
          isOwner={isOwner}
          isAuthenticated={Boolean(currentUser)}
        />
      </div>

      {/* Main Content Area */}
      <div className="min-w-0 space-y-8">
        <ProfileTopRecipesGrid
          recipes={profile.recipes}
          currentUserId={currentUser?.id ?? null}
          isOwner={isOwner}
          profileName={profile.user.name}
        />

        <ProfileActivitySection
          heatmap={profile.heatmap}
          recentActivities={profile.recentActivities}
        />
      </div>
    </div>
  );
}
