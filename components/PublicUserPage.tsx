"use client";

import { personLabel } from "@/lib/personName";
import { BookOpen, Check, Newspaper, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import GuestJoinPanel from "@/components/GuestJoinPanel";
import PublicTabBar from "@/components/PublicTabBar";
import { PublicBlog } from "@/components/BlogWorkspace";
import { PostDetailModal } from "@/components/social/FeedParts";
import { PublicPortrait, PublicProfileView, type PublicProfilePayload } from "./PublicProfileView";
import { useUserContext } from "@/components/UserProvider";
import type { AppLocale, MessageKey } from "@/lib/i18n";
import type { FeedPost } from "@/lib/socialFeed";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";

type PublicUserView = "profile" | "blog";
export default function PublicUserPage({ userId, initialView, initialPostId = null }: { userId: string; initialView: PublicUserView; initialPostId?: string | null }) {
  const { user, loading, locale, t } = useUserContext();
  const router = useRouter();
  const [profilePayload, setProfilePayload] = useState<PublicProfilePayload | null>(null);
  const [selectedPost, setSelectedPost] = useState<FeedPost | null>(null);
  const [view, setView] = useState<PublicUserView>(initialView);
  const [pageLoading, setPageLoading] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [followSaving, setFollowSaving] = useState(false);
  const viewerId = user?.id ?? null;

  const loadProfile = useCallback(async () => {
    setPageLoading(true);
    setPageError(null);
    try {
      // Signed-out visitors (shared links) get the public part of the profile.
      const token = await getOptionalAccessToken();
      const response = await fetch(`/api/social/profile/${userId}?ts=${Date.now()}`, {
        cache: "no-store",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          "Cache-Control": "no-cache"
        }
      });
      const payload = (await response.json()) as PublicProfilePayload;
      if (!response.ok || payload.error) throw new Error(payload.error ?? "Failed to load profile.");
      setProfilePayload(payload);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Failed to load profile.");
    } finally {
      setPageLoading(false);
    }
    // The viewer reaches the API through the token; reload when the signed-in person changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewerId, userId]);

  useEffect(() => {
    if (loading || view !== "profile") return;
    void loadProfile();
  }, [loadProfile, loading, view]);

  async function toggleFollow() {
    if (!profilePayload || followSaving) return;
    setFollowSaving(true);
    setPageError(null);
    try {
      const token = await getOptionalAccessToken();
      if (!token) throw new Error("Supabase session is missing.");
      const response = await fetch("/api/social/follows", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ userId, follow: !profilePayload.relation.isFollower })
      });
      const payload = await response.json() as { following?: boolean; followersCount?: number; error?: string };
      if (!response.ok || payload.error) throw new Error(payload.error ?? "Failed to update follow.");
      setProfilePayload((current) => current ? {
        ...current,
        relation: { ...current.relation, isFollower: Boolean(payload.following) },
        followersCount: payload.followersCount ?? current.followersCount
      } : current);
    } catch (followError) {
      setPageError(followError instanceof Error ? followError.message : "Failed to update follow.");
    } finally {
      setFollowSaving(false);
    }
  }

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  const profile = profilePayload?.profile ?? null;
  const displayName = profile ? formatProfileName(profile, userId) : t("profile.public.title");

  return (
    <main className="app-shell public-user-shell">
      <section className="public-user-page">
        {!loading ? (
          <>
            <GuestJoinPanel />
            {view === "profile" ? <div className="public-user-header">
              {view === "profile" ? <>
              {profilePayload ? <PublicPortrait payload={profilePayload} name={displayName} locale={locale} t={t} /> : null}
              <div className="profile-facts">
                {profilePayload ? <span>{t("social.follow.followers", { count: profilePayload.followersCount ?? 0 })}</span> : null}
                {profilePayload?.relation.isTeam && !profilePayload.relation.isSelf ? <span>{t("profile.visibility.team")}</span> : null}
                {profilePayload?.relation.isContact && !profilePayload.relation.isSelf ? <span>{t("profile.visibility.contacts")}</span> : null}
              </div>
              {profilePayload && !profilePayload.relation.isSelf ? (
                profilePayload.viewerSignedIn ? (
                  <button
                    className={profilePayload.relation.isFollower ? "secondary-button public-follow-button" : "challenge-primary-action public-follow-button"}
                    type="button"
                    aria-pressed={profilePayload.relation.isFollower}
                    disabled={followSaving}
                    onClick={() => void toggleFollow()}
                  >
                    {profilePayload.relation.isFollower ? <Check size={16} aria-hidden="true" /> : <UserPlus size={16} aria-hidden="true" />}
                    {profilePayload.relation.isFollower ? t("social.follow.following") : t("social.follow.follow")}
                  </button>
                ) : (
                  <a className="challenge-primary-action public-follow-button" href="/?auth=signin">
                    <UserPlus size={16} aria-hidden="true" />{t("social.follow.signInToFollow")}
                  </a>
                )
              ) : null}
              </> : null}
            </div> : null}
            {pageError ? <p className="finance-error">{pageError}</p> : null}
            {view === "profile" && pageLoading && !profilePayload ? <p className="finance-error neutral">{t("app.common.loading")}</p> : null}
            {view === "profile" && profilePayload ? (
              <PublicProfileView key={profilePayload.profile.user_id} locale={locale} payload={profilePayload} t={t} />
            ) : null}
            {view === "blog" ? (
              <PublicBlog key={userId} authorId={userId} initialPostId={initialPostId} locale={locale} t={t} onOpenPost={setSelectedPost} />
            ) : null}
            {selectedPost ? (
              <PostDetailModal
                copyingWishId={null}
                currentUserId={user?.id ?? null}
                locale={locale}
                post={selectedPost}
                readOnly
                t={t}
                onClose={() => setSelectedPost(null)}
                onCopyWish={() => undefined}
                onDeletePost={() => undefined}
                onOpenAuthor={(authorUserId) => router.push(`/u/${authorUserId}`)}
                onOpenBlog={(authorUserId) => router.push(`/u/${authorUserId}/blog`)}
                onOpenChallenge={() => router.push("/?view=challenges")}
                onOpenSystemAccount={() => undefined}
                onPublish={() => undefined}
                onUpdateReview={async () => undefined}
              />
            ) : null}
            <PublicTabBar active={view} authorId={userId} />
          </>
        ) : null}
      </section>
    </main>
  );
}

async function getOptionalAccessToken(): Promise<string | null> {
  const { data, error } = await getBrowserSupabaseClient().auth.getSession();
  if (error) return null;
  return data.session?.access_token ?? null;
}

function formatProfileName(profile: { display_name: string | null; username: string | null }, fallback: string): string {
  return personLabel(profile, fallback.slice(0, 8));
}
