import { NextRequest, NextResponse } from "next/server";
import { authorizeClaudeOrOperator } from "@/lib/claudeActionsAuth";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { readR2Config } from "@/lib/r2Media";
import { OA_RELAY_LEAD_ID } from "@/lib/qaAccounts";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const KEY = /^[a-z0-9_]{1,64}$/;
const SOURCE_KEY = /^[a-z0-9_:-]{3,120}$/;
const LOCAL_URL = /^\/[a-z0-9/_.-]{1,200}$/i;

/** An mp4 short in our R2 bucket under editorial/ (made with tools/shorts, docs/VIDEO_SHORTS.md). */
function isOwnVideoUrl(url: string): boolean {
  const base = readR2Config(process.env)?.publicBaseUrl;
  return Boolean(base && url.startsWith(`${base}/editorial/`) && /^[a-z0-9:/_.-]+\.mp4$/i.test(url));
}

/** A file from /public, or a picture uploaded to our R2 bucket (POST /api/internal/media/upload), so no redeploy is needed. */
function isOwnImageUrl(url: string): boolean {
  if (LOCAL_URL.test(url)) return true;
  const base = readR2Config(process.env)?.publicBaseUrl;
  return Boolean(base && url.startsWith(`${base}/editorial/`) && /^[a-z0-9:/_.-]+$/i.test(url));
}

type Payload = {
  account?: { key?: unknown; displayName?: unknown; bioRu?: unknown; bioEn?: unknown; avatarUrl?: unknown; leadUserId?: unknown; leadProfileName?: unknown };
  story?: {
    sourceKey?: unknown;
    seriesKey?: unknown;
    seriesOrder?: unknown;
    titleRu?: unknown;
    bodyRu?: unknown;
    bodyEn?: unknown;
    coverUrl?: unknown;
    coverAltRu?: unknown;
    coverAltEn?: unknown;
    /** Vertical mp4 short in R2 editorial/; shown first, the cover (if any) follows it. */
    videoUrl?: unknown;
    /** Poster for the video (a picture uploaded to R2 editorial/ or /public): shown in the feed and player before play. */
    posterUrl?: unknown;
    publish?: unknown;
    /** true: keep as a draft in the autopost queue of its series (docs/mentors/AUTOPOST.md); never unpublishes a post. */
    autopost?: unknown;
  };
};

/**
 * POST /api/internal/feed/system-story — creates or updates a feed system account (an AI narrator such as the mentor
 * Alina Agitova, docs/mentors/ALINA_AGITOVA.md) and one of its abundance_story posts, matched by sourceKey so a repeat
 * call edits instead of duplicating. With account.leadUserId set to the Open Abundance lead relay, that profile takes the
 * narrator's face too (leadProfileName, avatarUrl), so her stories and her weekly guidance come from one person.
 * Images are files from /public or pictures uploaded with POST /api/internal/media/upload. Callers: operator or Claude (CLAUDE_ACTIONS_TOKEN), only for texts the operator
 * approved in the project.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeClaudeOrOperator(request);
  if (!auth.ok) return json({ error: auth.error }, auth.status);
  const payload = await request.json().catch(() => null) as Payload | null;
  const account = payload?.account;
  const story = payload?.story;

  const accountKey = text(account?.key, 64);
  const displayName = text(account?.displayName, 80);
  const avatarUrl = text(account?.avatarUrl, 200);
  if (!KEY.test(accountKey) || !displayName || (avatarUrl && !isOwnImageUrl(avatarUrl))) {
    return json({ error: "account.key (a-z0-9_), account.displayName and an own account.avatarUrl (/public or uploaded) are required." }, 400);
  }
  const sourceKey = text(story?.sourceKey, 120);
  const seriesKey = text(story?.seriesKey, 64);
  const seriesOrder = Number(story?.seriesOrder);
  const bodyRu = text(story?.bodyRu, 12000);
  const bodyEn = text(story?.bodyEn, 12000);
  const coverUrl = text(story?.coverUrl, 200);
  if (!SOURCE_KEY.test(sourceKey) || !KEY.test(seriesKey) || !Number.isInteger(seriesOrder) || seriesOrder < 1 || bodyRu.length < 20) {
    return json({ error: "story.sourceKey, story.seriesKey, story.seriesOrder >= 1 and story.bodyRu are required." }, 400);
  }
  if (coverUrl && !isOwnImageUrl(coverUrl)) return json({ error: "story.coverUrl must be a /public path or an uploaded picture url." }, 400);
  const videoUrl = text(story?.videoUrl, 200);
  if (videoUrl && !isOwnVideoUrl(videoUrl)) return json({ error: "story.videoUrl must be an mp4 in the R2 editorial folder." }, 400);
  const posterUrl = text(story?.posterUrl, 200);
  if (posterUrl && !isOwnImageUrl(posterUrl)) return json({ error: "story.posterUrl must be a /public path or an uploaded picture url." }, 400);
  const autopostRequested = story?.autopost === true;
  const now = new Date().toISOString();
  const db = createServiceSupabaseClient() as any;

  const bioRu = text(account?.bioRu, 400);
  const bioEn = text(account?.bioEn, 400);
  const { error: accountError } = await db.from("feed_system_accounts").upsert({
    account_key: accountKey,
    display_name: displayName,
    // Without a bio in the call (autopost queue) the account keeps the one it has.
    ...(bioRu || bioEn ? { bio: { ru: bioRu, en: bioEn } } : {}),
    ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
    is_active: true
  }, { onConflict: "account_key" });
  if (accountError) return json({ error: accountError.message }, 500);

  const leadUserId = text(account?.leadUserId, 64);
  if (leadUserId) {
    if (leadUserId !== OA_RELAY_LEAD_ID) return json({ error: "account.leadUserId may only be the Open Abundance lead relay." }, 400);
    const { error: leadError } = await db.from("user_profiles")
      .update({ display_name: text(account?.leadProfileName, 80) || displayName, avatar_url: avatarUrl || null })
      .eq("user_id", leadUserId);
    if (leadError) return json({ error: leadError.message }, 500);
  }

  const { data: existing, error: findError } = await db.from("feed_posts").select("id,published_at").eq("source_key", sourceKey).maybeSingle();
  if (findError) return json({ error: findError.message }, 500);
  // A queued story stays a draft until pg_cron publishes it; a story that already went out is never pulled back.
  const autopost = autopostRequested && !existing?.published_at;
  const publish = autopostRequested ? Boolean(existing?.published_at) : story?.publish !== false;
  const postRow = {
    source_key: sourceKey,
    author_user_id: null,
    author_label: displayName,
    post_type: "abundance_story",
    status: publish ? "published" : "draft",
    visibility: "public",
    title: text(story?.titleRu, 160) || null,
    body: bodyRu,
    deleted_at: null,
    published_at: publish ? existing?.published_at ?? now : null,
    updated_at: now
  };
  const saved = existing
    ? await db.from("feed_posts").update(postRow).eq("id", existing.id).select("id").single()
    : await db.from("feed_posts").insert(postRow).select("id").single();
  if (saved.error) return json({ error: saved.error.message }, 500);
  const postId = saved.data.id as string;

  const translations = [{ post_id: postId, locale: "ru", author_name: displayName, body: bodyRu }];
  if (bodyEn) translations.push({ post_id: postId, locale: "en", author_name: displayName, body: bodyEn });
  const { error: translationError } = await db.from("feed_post_translations").upsert(translations, { onConflict: "post_id,locale" });
  if (translationError) return json({ error: translationError.message }, 500);

  if (videoUrl) {
    const { error: videoError } = await db.from("feed_post_media").upsert({
      post_id: postId,
      media_type: "video",
      media_url: videoUrl,
      thumbnail_url: posterUrl || null,
      alt_text: { ru: text(story?.coverAltRu, 300), en: text(story?.coverAltEn, 300) },
      sort_order: 0,
      metadata: { layout: "portrait", aspect_ratio: "9:16", contentType: "video/mp4" }
    }, { onConflict: "post_id,sort_order" });
    if (videoError) return json({ error: videoError.message }, 500);
  }

  if (coverUrl) {
    const { error: mediaError } = await db.from("feed_post_media").upsert({
      post_id: postId,
      media_type: "image",
      media_url: coverUrl,
      alt_text: { ru: text(story?.coverAltRu, 300), en: text(story?.coverAltEn, 300) },
      sort_order: videoUrl ? 1 : 0,
      metadata: { layout: "portrait", aspect_ratio: "4:5" }
    }, { onConflict: "post_id,sort_order" });
    if (mediaError) return json({ error: mediaError.message }, 500);
  }

  const { error: metadataError } = await db.from("feed_system_story_metadata").upsert({
    post_id: postId,
    system_account_key: accountKey,
    series_key: seriesKey,
    series_order: seriesOrder,
    story_kind: "mixed",
    evidence_status: "editorial",
    ...(autopostRequested ? { autopost_queued: autopost } : {})
  }, { onConflict: "post_id" });
  if (metadataError) return json({ error: metadataError.message }, 500);

  return json({ ok: true, postId, created: !existing, status: postRow.status, autopostQueued: autopost }, 200);
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function json(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}
