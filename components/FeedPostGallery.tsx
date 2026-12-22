"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import ProtectedImage from "@/components/ProtectedImage";
import { trackClientEvent } from "@/lib/clientAnalytics";
import { emptyFeedPreferenceState, isFeedTopicMuted, readFeedPreferences, type FeedPreferenceState } from "@/lib/feedPreferences";
import type { MessageKey } from "@/lib/i18n";
import { hasBeenSeen, markSeen } from "@/lib/seenOnce";
import type { FeedPost } from "@/lib/socialFeed";
import SafeImage from "@/components/ui/SafeImage";
import type { ReactNode } from "react";

const trackedImpressions = new Set<string>();
const GRID_COLUMNS = 3;

type FeedPostGalleryProps = {
  fallbackTitle: string;
  posts: FeedPost[];
  onOpen: (post: FeedPost) => void;
  onAddStoryWish?: (post: FeedPost) => void;
  addingStoryWishKey?: string | null;
  currentUserId?: string | null;
  emptyText?: string;
  t?: (key: MessageKey, values?: Record<string, string | number>) => string;
  wishActionLabel?: string;
  evidenceLabels?: { demo: string; verified: string };
  layout?: "grid" | "reels";
  hasMore?: boolean;
  /** Reports how many tiles are actually shown (muted topics and the incomplete last row are not counted). */
  onVisibleCountChange?: (count: number) => void;
};

export default function FeedPostGallery({ addingStoryWishKey, currentUserId = null, emptyText, evidenceLabels, fallbackTitle, onAddStoryWish, posts, layout = "grid", hasMore = false, onVisibleCountChange, t, wishActionLabel = "I want this too", onOpen }: FeedPostGalleryProps) {
  const [preferences, setPreferences] = useState<FeedPreferenceState>(emptyFeedPreferenceState);

  useEffect(() => {
    setPreferences(readFeedPreferences(currentUserId));
  }, [currentUserId]);

  const allVisiblePosts = posts
    .filter((post) => !isFeedTopicMuted(post, preferences));
  // The grid has 3 columns: while more pages exist hide the incomplete last row (the next page completes it),
  // and on the last page pad it with quiet filler cells so the grid stays a rectangle.
  const remainder = layout === "grid" ? allVisiblePosts.length % GRID_COLUMNS : 0;
  const visiblePosts = hasMore && remainder && allVisiblePosts.length > remainder ? allVisiblePosts.slice(0, allVisiblePosts.length - remainder) : allVisiblePosts;
  const fillerCount = !hasMore && remainder ? GRID_COLUMNS - remainder : 0;

  const visibleCount = visiblePosts.length;
  useEffect(() => {
    onVisibleCountChange?.(visibleCount);
  }, [onVisibleCountChange, visibleCount]);

  if (!visiblePosts.length) return <p className="feed-empty">{emptyText ?? fallbackTitle}</p>;

  return (
    <div className={`feed-post-gallery ${layout === "reels" ? "reels" : ""}`.trim()}>
      {visiblePosts.map((post, index) => (
        <FeedPostTile adding={Boolean(addingStoryWishKey && addingStoryWishKey === post.source_key)} currentUserId={currentUserId} evidenceLabels={evidenceLabels} fallbackTitle={fallbackTitle} fullWidth={layout === "reels"} key={post.id} post={post} priority={index < (layout === "reels" ? 1 : 3)} t={t} wishActionLabel={wishActionLabel} onAddStoryWish={onAddStoryWish} onOpen={onOpen} onSignalChanged={() => setPreferences(readFeedPreferences(currentUserId))} />
      ))}
      {Array.from({ length: fillerCount }, (_, index) => <span aria-hidden="true" className="feed-post-tile-filler" key={`filler-${index}`} />)}
    </div>
  );
}

function FeedPostTile({ adding, currentUserId, evidenceLabels, fallbackTitle, fullWidth, post, priority, t, wishActionLabel, onAddStoryWish, onOpen, onSignalChanged }: { adding: boolean; currentUserId: string | null; evidenceLabels?: FeedPostGalleryProps["evidenceLabels"]; fallbackTitle: string; fullWidth: boolean; post: FeedPost; priority: boolean; t?: FeedPostGalleryProps["t"]; wishActionLabel: string; onAddStoryWish?: (post: FeedPost) => void; onOpen: (post: FeedPost) => void; onSignalChanged: () => void }) {
  const tileRef = useRef<HTMLElement>(null);
  const title = getFeedPostTitle(post, fallbackTitle);
  const cover = getFeedPostCover(post);
  // A link post always has its platform's tile underneath, so a missing or expired frame never leaves it blank.
  const source = post.post_type === "external_link" ? post.externalLinks[0] ?? null : null;
  const imageCount = post.media.filter((item) => item.media_type === "image").length;
  const hasVideo = post.media.some((item) => item.media_type === "video");
  // "Verified by Abundance" is shown only on the open post, not on the card.
  const evidence = post.post_type === "reality_demo" ? evidenceLabels?.demo : null;

  useEffect(() => {
    if (!currentUserId || typeof IntersectionObserver === "undefined") return;
    const impressionKey = `${currentUserId}:${post.id}`;
    if (trackedImpressions.has(impressionKey) || hasBeenSeen(`impression.${currentUserId}`, post.id)) return;

    let visibleTimer: ReturnType<typeof setTimeout> | null = null;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
        if (visibleTimer !== null) return;
        visibleTimer = setTimeout(() => {
          trackedImpressions.add(impressionKey);
          markSeen(`impression.${currentUserId}`, post.id);
          void trackClientEvent("feed_post_impression", { post_id: post.id, post_type: post.post_type });
          observer.disconnect();
        }, 1000);
      } else if (visibleTimer !== null) {
        clearTimeout(visibleTimer);
        visibleTimer = null;
      }
    }, { threshold: [0, 0.5, 1] });

    if (tileRef.current) observer.observe(tileRef.current);
    return () => {
      if (visibleTimer !== null) clearTimeout(visibleTimer);
      observer.disconnect();
    };
  }, [currentUserId, post.id, post.post_type]);

  return (
    <article ref={tileRef} className={`feed-post-tile-shell ${currentUserId ? "has-feed-signals" : ""}`}>
      <button aria-label={title} className="feed-post-tile" type="button" onClick={() => {
        if (currentUserId) void trackClientEvent("feed_post_opened", { post_id: post.id, post_type: post.post_type });
        onOpen(post);
      }}>
        {source ? <SourceTile provider={source.provider} handle={source.author_name ?? source.author_handle} /> : null}
        {cover ? <FeedCover fallback={source ? null : <span className="feed-post-tile-fallback">{getPostFallbackMark(post)}</span>} fullWidth={fullWidth} priority={priority} src={cover} /> : source ? null : <span className="feed-post-tile-fallback">{getPostFallbackMark(post)}</span>}
        {imageCount > 1 ? <span className="feed-post-tile-count">{imageCount}</span> : null}
        {hasVideo ? <span className="feed-post-tile-count feed-post-tile-play" aria-hidden="true">▶</span> : null}
        {evidence ? <span className="feed-post-tile-evidence" title={evidence}>{evidence}</span> : null}
        <span className="feed-post-tile-copy">
          <strong>{title}</strong>
        </span>
      </button>
    </article>
  );
}

const SOURCE_TILE_LABELS: Record<string, string> = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", telegram: "Telegram", x: "X", website: "" };

/** The platform's own colours, its name and the author, for a link post without a picture of its own. */
function SourceTile({ provider, handle }: { provider: string; handle: string | null | undefined }) {
  const label = SOURCE_TILE_LABELS[provider] ?? "";
  return (
    <span className={`feed-post-tile-source source-${provider in SOURCE_TILE_LABELS ? provider : "website"}`} aria-hidden="true">
      <strong>{label || "↗"}</strong>
      {handle ? <small>{handle}</small> : null}
    </span>
  );
}

function FeedCover({ fallback, fullWidth, priority, src }: { fallback: ReactNode; fullWidth: boolean; priority: boolean; src: string }) {
  if (src.startsWith("/api/social/content/")) return <ProtectedImage alt="" loading={priority ? "eager" : "lazy"} src={src} />;
  if (src.startsWith("/")) {
    return <Image alt="" fill priority={priority} sizes={fullWidth ? "(max-width: 780px) 100vw, 780px" : "(max-width: 720px) 33vw, 260px"} src={src} />;
  }
  // A picture on another site can disappear: then the tile shows its quiet mark instead of a grey hole.
  return <SafeImage decoding="async" fallback={fallback} fetchPriority={priority ? "high" : "auto"} loading={priority ? "eager" : "lazy"} src={src} />;
}

export function getFeedPostCover(post: FeedPost): string | null {
  const media = [...post.media, ...(post.repostOf?.media ?? [])].find((item) => item.media_type === "image" && (item.thumbnail_url || item.media_url));
  if (media?.thumbnail_url || media?.media_url) return media.thumbnail_url ?? media.media_url;
  // A video short shows its poster frame (feed_post_media.thumbnail_url), never the video file itself.
  const videoPoster = [...post.media, ...(post.repostOf?.media ?? [])].find((item) => item.media_type === "video" && item.thumbnail_url)?.thumbnail_url;
  if (videoPoster) return videoPoster;
  if (post.wish?.image_url) return post.wish.image_url;
  // TikTok frames expire and are refreshed by the thumbnail route, so a TikTok link post always asks it.
  if (post.post_type === "external_link" && post.externalLinks[0]?.provider === "tiktok") return `/api/social/content/${post.id}/thumbnail`;
  const externalThumbnail = post.externalLinks.find((item) => item.thumbnail_url)?.thumbnail_url;
  if (externalThumbnail) return post.post_type === "external_link" ? `/api/social/content/${post.id}/thumbnail` : externalThumbnail;
  return systemCoverForType(post.post_type);
}

export function getFeedPostTitle(post: FeedPost, fallbackTitle: string): string {
  const bodyTitle = post.body?.trim().split("\n").find(Boolean)?.trim() ?? post.repostOf?.body?.trim().split("\n").find(Boolean)?.trim();
  return post.title?.trim() || post.wish?.title || post.externalLinks[0]?.title || bodyTitle || fallbackTitle;
}

function getPostFallbackMark(post: FeedPost): string {
  if (post.projectReview) return "★";
  if (post.wish) return "✦";
  return post.systemStory ? "OA" : "•";
}

function systemCoverForType(postType: string): string | null {
  if (postType === "level_up") return "/feed/system-events/level-up.png";
  if (postType === "wish_completed") return "/feed/system-events/wish-completed.png";
  if (postType === "challenge") return "/feed/system-events/challenge-completed.png";
  if (postType === "daily_progress") return "/feed/system-events/daily-progress.png";
  return null;
}
