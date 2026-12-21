import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Database } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buildHreflangAlternates, type AppLocale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth";
import { getPublicProfileByUsername } from "@/lib/profile-data";
import { ProfileSidebar } from "@/components/ProfileSidebar";
import { ProfileTopRecipesGrid } from "@/components/ProfileTopRecipesGrid";
import { ProfileActivitySection } from "@/components/ProfileActivitySection";

export const dynamic = "force-dynamic";

interface PublicProfilePageProps {
  params: Promise<{ locale: AppLocale; username: string }>;
}

export async function generateMetadata({
  params,
}: PublicProfilePageProps): Promise<Metadata> {
  const { locale, username } = await params;
  const cleanHandle = decodeURIComponent(username).replace(/^@+/, "");
  const t = await getTranslations({ locale, namespace: "profile" });

  return {
    title: `@${cleanHandle}`,
    description: t("metaDescription", { username: cleanHandle }),
    alternates: buildHreflangAlternates(
      `/perfil/${encodeURIComponent(cleanHandle)}`
    ),
  };
}

export default async function PublicProfilePage({
  params,
}: PublicProfilePageProps) {
  const [{ locale, username }, currentUser, tCommon] = await Promise.all([
    params,
    getCurrentUser(),
    getTranslations("common"),
  ]);

  const { status, profile } = await getPublicProfileByUsername(
    username,
    currentUser?.id ?? null,
    locale
  );

  if (!status.ready) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-6 text-sm text-amber-950">
        <div className="flex items-start gap-3">
          <Database className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">{tCommon("dbNotConnectedTitle")}</p>
            <p className="mt-1">
              {status.reason === "schema"
                ? tCommon("dbSchemaMissing")
                : tCommon("dbConnectionFailed")}
            </p>
            <Link
              href="/"
              className="mt-4 inline-block font-medium underline hover:text-amber-800"
            >
              {tCommon("backHome")}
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
    <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
      <div className="lg:col-span-4 xl:col-span-3">
        <ProfileSidebar
          profile={profile.user}
          isOwner={isOwner}
          isAuthenticated={Boolean(currentUser)}
        />
      </div>

      <div className="space-y-6 lg:col-span-8 xl:col-span-9">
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
