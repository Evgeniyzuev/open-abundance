import { NextRequest, NextResponse } from "next/server";
import { wishLevelForPrice } from "@/lib/wishPrice";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { getAuthenticatedUser } from "@/lib/serverSupabase";

// Stars for the «Путь» map (docs/PATH_EXPERIENCE.md): the person's wishes, posts that caught them (liked), their own
// posts and quick notes. Quests and calls come from their own endpoints. Every list is short: the map shows recent
// things, not an archive.
type Db = { from: (table: string) => any };

export const dynamic = "force-dynamic";

const clip = (value: unknown, length = 80) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, length) : "");

function islandWishes(rows: Array<Record<string, unknown>> | null) {
  return (rows ?? []).map((row) => ({
    id: String(row.id),
    title: clip(row.title),
    done: row.status === "completed",
    level: row.target_currency === "USD" && Number(row.target_amount) > 0
      ? wishLevelForPrice(Number(row.target_amount))
      : Number(row.difficulty_level ?? 0)
  }));
}

export async function GET(request: NextRequest) {
  const { supabase, user, error } = await getAuthenticatedUser(request);
  if (error || !user) return NextResponse.json({ error }, { status: 401, headers: NO_STORE_HEADERS });
  const db = supabase as unknown as Db;

  const wishesOnly = request.nextUrl.searchParams.get("part") === "wishes";
  const columns = "id,title,status,difficulty_level,target_amount,target_currency";
  const wishQuery = db.from("wishes").select(wishesOnly ? columns : columns + ",image_url,category,cloned_from_wish_id,original_wish_id,created_at")
    .eq("owner_user_id", user.id).is("deleted_at", null).in("status", ["active", "completed"]).order("created_at", { ascending: false }).limit(200);
  if (wishesOnly) {
    const { data, error: wishError } = await wishQuery;
    if (wishError) return NextResponse.json({ error: "Wishes unavailable" }, { status: 500, headers: NO_STORE_HEADERS });
    return NextResponse.json({ islandWishes: islandWishes(data) }, { headers: NO_STORE_HEADERS });
  }

  const [wishes, likes, own, noticed] = await Promise.all([
    wishQuery,
    db.from("feed_post_likes").select("post_id,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(24),
    db.from("feed_posts").select("id,title,body,post_type,published_at").eq("author_user_id", user.id).is("deleted_at", null).eq("status", "published").order("published_at", { ascending: false }).limit(16),
    db.from("noticed_entries").select("id,text,action,created_at").eq("user_id", user.id).eq("status", "active").order("created_at", { ascending: false }).limit(12)
  ]);

  const likedIds = ((likes.data ?? []) as Array<{ post_id: string }>).map((row) => row.post_id);
  const liked = likedIds.length
    ? await db.from("feed_posts").select("id,title,body,post_type").in("id", likedIds).is("deleted_at", null)
    : { data: [] };
  // A thumbnail per post: the first picture (or video frame) attached to it.
  const postIds = [...likedIds, ...((own.data ?? []) as Array<{ id: string }>).map((row) => row.id)];
  const media = postIds.length
    ? await db.from("feed_post_media").select("post_id,media_type,media_url,thumbnail_url,sort_order").in("post_id", postIds).order("sort_order", { ascending: true })
    : { data: [] };
  const thumbs = new Map<string, string>();
  for (const row of (media.data ?? []) as Array<{ post_id: string; media_type: string; media_url: string | null; thumbnail_url: string | null }>) {
    if (thumbs.has(row.post_id)) continue;
    const url = row.thumbnail_url || (row.media_type === "image" ? row.media_url : null);
    if (url && /^https:\/\//.test(url)) thumbs.set(row.post_id, url);
  }
  const likedById = new Map(((liked.data ?? []) as Array<{ id: string; title: string | null; body: string | null; post_type: string }>).map((row) => [row.id, row]));

  return NextResponse.json({
    islandWishes: islandWishes(wishes.data),
    wishes: ((wishes.data ?? []) as Array<Record<string, unknown>>).slice(0, 24).map((row) => ({
      id: String(row.id),
      title: clip(row.title),
      done: row.status === "completed",
      image: typeof row.image_url === "string" ? row.image_url : null,
      category: typeof row.category === "string" ? row.category : null,
      fromStory: Boolean(row.cloned_from_wish_id || row.original_wish_id)
    })),
    caught: likedIds.map((id) => likedById.get(id)).filter(Boolean).map((row) => ({ id: row!.id, title: clip(row!.title) || clip(row!.body, 60), kind: row!.post_type, image: thumbs.get(row!.id) ?? null })),
    own: ((own.data ?? []) as Array<Record<string, unknown>>).map((row) => ({ id: String(row.id), title: clip(row.title) || clip(row.body, 60), kind: String(row.post_type ?? ""), image: thumbs.get(String(row.id)) ?? null })),
    notes: noticed.error ? [] : ((noticed.data ?? []) as Array<Record<string, unknown>>).map((row) => ({ id: String(row.id), title: clip(row.text, 60), action: clip(row.action, 120) }))
  }, { headers: NO_STORE_HEADERS });
}
