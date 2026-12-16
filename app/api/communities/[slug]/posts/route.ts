import { NextRequest, NextResponse } from "next/server";
import { communityBySlug, communityCover, isCommunityFlair } from "@/lib/communities";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { notifyMentions } from "@/lib/serverMentions";
import { getAuthenticatedUser } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";

const MAX_TITLE_LENGTH = 140;
const MAX_BODY_LENGTH = 2000;
const MAX_POSTS_PER_DAY = 10;

// A community post is an ordinary public feed post (so comments, likes and /d/<post> work as they are)
// plus a community_posts row with the community and flair. Posting makes the author a member.
export async function POST(request: NextRequest, { params }: { params: { slug: string } }) {
  const community = communityBySlug(params.slug);
  if (!community) return NextResponse.json({ error: "Community not found." }, { status: 404, headers: NO_STORE_HEADERS });
  const { supabase, user, error } = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error }, { status: 401, headers: NO_STORE_HEADERS });

  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const flair = isCommunityFlair(body.flair) ? body.flair : "question";
  const title = typeof body.title === "string" ? body.title.trim().slice(0, MAX_TITLE_LENGTH) : "";
  const text = typeof body.body === "string" ? body.body.trim().slice(0, MAX_BODY_LENGTH) : "";
  if (!text) return NextResponse.json({ error: "Write something first." }, { status: 400, headers: NO_STORE_HEADERS });

  const cover = communityCover(community.slug, body.cover);
  if (body.cover != null && !cover) {
    return NextResponse.json({ error: "Unknown illustration." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
  const { count } = await supabase.from("feed_posts").select("id", { count: "exact", head: true })
    .eq("author_user_id", user.id).eq("post_type", "manual").gte("created_at", since);
  if ((count ?? 0) >= MAX_POSTS_PER_DAY) {
    return NextResponse.json({ error: "Daily post limit reached. Try again tomorrow." }, { status: 429, headers: NO_STORE_HEADERS });
  }

  const now = new Date().toISOString();
  const { data: post, error: postError } = await supabase.from("feed_posts").insert({
    author_user_id: user.id,
    post_type: "manual",
    status: "draft",
    visibility: "public",
    title: title || null,
    body: text,
    published_at: null
  }).select("id,title,body,created_at,published_at").single();
  if (postError || !post) return NextResponse.json({ error: postError?.message ?? "Failed to publish." }, { status: 500, headers: NO_STORE_HEADERS });

  // Only expose a post (and count it for quests) once its illustration and thread are ready.
  async function discardDraft(id: string) {
    await supabase.from("feed_posts").delete().eq("id", id).eq("status", "draft");
    return NextResponse.json({ error: "Failed to publish." }, { status: 500, headers: NO_STORE_HEADERS });
  }
  if (cover) {
    const { error: mediaError } = await supabase.from("feed_post_media").insert({
      post_id: post.id, media_type: "image", media_url: cover.url, alt_text: cover.alt, sort_order: 0
    });
    if (mediaError) return discardDraft(post.id);
  }
  const { error: linkError } = await supabase.from("community_posts").insert({ post_id: post.id, project_id: community.id, flair });
  if (linkError) return discardDraft(post.id);
  const { error: publishError } = await supabase.from("feed_posts")
    .update({ status: "published", published_at: now }).eq("id", post.id).eq("status", "draft").select("id").single();
  if (publishError) return discardDraft(post.id);

  await supabase.from("project_applications").upsert(
    { project_id: community.id, user_id: user.id, status: "approved", updated_at: now },
    { onConflict: "project_id,user_id" }
  );
  await notifyMentions(supabase, { text: `${title} ${text}`, authorId: user.id, postId: post.id, sourceKey: `post:${post.id}` });

  const { data: profile } = await supabase.from("user_profiles").select("username,display_name").eq("user_id", user.id).maybeSingle();
  return NextResponse.json({
    post: {
      id: post.id,
      flair,
      title: post.title,
      body: post.body,
      authorName: profile?.display_name ?? (profile?.username ? `@${profile.username}` : "Open Abundance"),
      authorUsername: profile?.username ?? null,
      createdAt: post.created_at,
      publishedAt: now,
      cover: cover?.url ?? null,
      likes: 0,
      comments: 0
    }
  }, { status: 201, headers: NO_STORE_HEADERS });
}
