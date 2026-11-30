import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ProfileActivityLists } from "@/components/profile/profile-activity-lists";
import { UserAvatar } from "@/components/profile/user-avatar";
import { AuraBadge } from "@/components/social/aura-badge";
import { ProfileFriendActions } from "@/components/social/profile-friend-actions";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  getAuthorizedUpvotedStudies,
  getProfileSocialContext,
  getPublicProfileById,
  getRecentStudyViews,
  getUserCommentHistory,
} from "@/lib/queries/profile";

export const dynamic = "force-dynamic";

const UuidSchema = z.string().uuid();

interface PublicProfilePageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: PublicProfilePageProps): Promise<Metadata> {
  const { id } = await params;
  if (!UuidSchema.safeParse(id).success) {
    return { title: "Profile Not Found — SBL News" };
  }

  const profile = await getPublicProfileById(id);
  if (!profile) {
    return { title: "Profile Not Found — SBL News" };
  }

  return {
    title: `${profile.display_name} — SBL News`,
    description:
      profile.bio ??
      `Public community profile and study discussion comments for ${profile.display_name} on SBL News.`,
  };
}

export default async function PublicProfilePage({
  params,
}: PublicProfilePageProps) {
  const { id } = await params;
  if (!UuidSchema.safeParse(id).success) {
    notFound();
  }

  const [profile, initialComments, socialContext] = await Promise.all([
    getPublicProfileById(id),
    getUserCommentHistory(id),
    getProfileSocialContext(id),
  ]);

  if (!profile) {
    notFound();
  }

  const [initialUpvotes, initialRecentViews] = await Promise.all([
    socialContext.canViewUpvotes
      ? getAuthorizedUpvotedStudies(id)
      : Promise.resolve(undefined),
    socialContext.canViewRecentViews
      ? getRecentStudyViews(id)
      : Promise.resolve([]),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <Card variant="dialog" className="p-6 sm:p-8">
        <div className="mb-4 border-b border-divider pb-2">
          <span className="font-pixel text-[10px] font-bold uppercase tracking-wider text-muted">
            CHARACTER SHEET • LIFTER PROFILE
          </span>
        </div>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <UserAvatar
            displayName={profile.display_name}
            avatarUrl={profile.avatar_url}
            size="lg"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-pixel text-lg font-bold tracking-wide text-ink sm:text-xl">
                {profile.display_name}
              </h1>
              {profile.affiliation_role && (
                <Badge variant="accent">{profile.affiliation_role}</Badge>
              )}
              <AuraBadge score={profile.aura_score} />
            </div>
            {profile.bio && (
              <p className="max-w-[70ch] whitespace-pre-wrap text-sm leading-relaxed text-ink">
                {profile.bio}
              </p>
            )}
            <ProfileFriendActions
              targetUser={{
                id: profile.id,
                display_name: profile.display_name,
                avatar_url: profile.avatar_url,
                affiliation_role: profile.affiliation_role,
                aura_score: profile.aura_score,
              }}
              initialState={socialContext.friendshipState}
              initialFriendshipId={socialContext.friendshipId}
            />
          </div>
        </div>
      </Card>

      <ProfileActivityLists
        userId={profile.id}
        mode="public"
        initialComments={initialComments}
        initialUpvotes={initialUpvotes}
        initialRecentViews={initialRecentViews}
        canViewUpvotes={socialContext.canViewUpvotes}
        canViewRecentViews={socialContext.canViewRecentViews}
      />
    </div>
  );
}
