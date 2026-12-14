// Server read for a mentor's public page (/alina, /mark): the mentor's published stories with their covers. Only public
// abundance_story posts of her system account, nothing personal.
import { createServiceSupabaseClient } from "@/lib/serverSupabase";

export type AlinaStoryCard = { series: string; day: number; id: string; title: string | null; excerpt: string; cover: string | null };

export async function loadAlinaStories(systemAccountKey: string): Promise<AlinaStoryCard[]> {
  let db: any;
  try {
    db = createServiceSupabaseClient();
  } catch {
    return [];
  }
  const { data: metadata } = await db
    .from("feed_system_story_metadata")
    .select("post_id,series_order,series_key")
    .eq("system_account_key", systemAccountKey)
    .order("series_order", { ascending: false })
    .limit(60);
  const byPost = new Map(((metadata ?? []) as Array<{ post_id: string; series_order: number; series_key: string }>).map(row => [row.post_id, row]));
  const ids = Array.from(byPost.keys());
  if (!ids.length) return [];
  const [{ data: posts }, { data: media }] = await Promise.all([
    db.from("feed_posts").select("id,title,body,published_at").in("id", ids).eq("status", "published").eq("visibility", "public").is("deleted_at", null),
    db.from("feed_post_media").select("post_id,media_url,sort_order").in("post_id", ids).eq("sort_order", 0)
  ]);
  const covers = new Map(((media ?? []) as Array<{ post_id: string; media_url: string | null }>).map((row) => [row.post_id, row.media_url]));
  return ((posts ?? []) as Array<{ id: string; title: string | null; body: string | null; published_at: string | null }>)
    .sort((left, right) => String(right.published_at).localeCompare(String(left.published_at)))
    .map((post) => ({
      id: post.id,
      series: byPost.get(post.id)?.series_key ?? "",
      day: byPost.get(post.id)?.series_order ?? 0,
      title: post.title,
      excerpt: (post.body ?? "").split("\n").find((line) => line.trim())?.trim().slice(0, 180) ?? "",
      cover: covers.get(post.id) ?? null
    }));
}
