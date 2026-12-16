import { FUTURE_COVERS, COMMUNITIES, communityBySlug, type CommunityContent, type CommunityFlair, isCommunityFlair } from "@/lib/communities";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";

export type CommunityTask = { id: string; title: unknown; description: unknown; reward_label: unknown; sort_order: number };

export type CommunityPostItem = {
  id: string;
  flair: CommunityFlair;
  title: string | null;
  body: string | null;
  cover: string | null;
  authorName: string;
  authorUsername: string | null;
  createdAt: string;
  publishedAt: string | null;
  likes: number;
  comments: number;
};

export type CommunityPageData = {
  content: CommunityContent;
  projectTitle: unknown;
  projectDescription: unknown;
  members: number;
  tasks: CommunityTask[];
  posts: CommunityPostItem[];
};

export type CommunityListItem = { content: CommunityContent; members: number; posts: number };

const POST_LIMIT = 100;

/** One community page: the project row, members, starter tasks and the latest published public posts. */
export async function loadCommunity(slug: string): Promise<CommunityPageData | null> {
  const content = communityBySlug(slug);
  if (!content) return null;
  const supabase = createServiceSupabaseClient();
  const { data: project } = await supabase.from("projects")
    .select("id,title,description,is_active").eq("id", content.id).maybeSingle();
  if (!project || !project.is_active) return null;

  const [{ count: members }, { data: tasks }, { data: links }] = await Promise.all([
    supabase.from("project_applications").select("user_id", { count: "exact", head: true }).eq("project_id", content.id).eq("status", "approved"),
    supabase.from("project_tasks").select("id,title,description,reward_label,sort_order").eq("project_id", content.id).eq("is_active", true).order("sort_order", { ascending: true }),
    supabase.from("community_posts").select("post_id,flair").eq("project_id", content.id).order("created_at", { ascending: false }).limit(POST_LIMIT)
  ]);

  return {
    content,
    projectTitle: project.title,
    projectDescription: project.description,
    members: members ?? 0,
    tasks: (tasks ?? []) as CommunityTask[],
    posts: await loadPosts(supabase, links ?? [])
  };
}

async function loadPosts(supabase: ReturnType<typeof createServiceSupabaseClient>, links: { post_id: string; flair: string }[]): Promise<CommunityPostItem[]> {
  if (links.length === 0) return [];
  const ids = links.map((link) => link.post_id);
  const { data: posts } = await supabase.from("feed_posts")
    .select("id,author_user_id,author_label,title,body,created_at,published_at,feed_post_media(media_url,sort_order)")
    .in("id", ids).eq("status", "published").eq("visibility", "public").is("deleted_at", null);
  if (!posts?.length) return [];
  const authorIds = Array.from(new Set(posts.map((post) => post.author_user_id).filter((id): id is string => Boolean(id))));
  const [{ data: profiles }, { data: likes }, { data: comments }] = await Promise.all([
    authorIds.length
      ? supabase.from("user_profiles").select("user_id,username,display_name").in("user_id", authorIds)
      : Promise.resolve({ data: [] as { user_id: string; username: string | null; display_name: string | null }[] }),
    supabase.from("feed_post_likes").select("post_id").in("post_id", ids),
    supabase.from("feed_post_comments").select("post_id").in("post_id", ids).is("deleted_at", null)
  ]);
  const flairById = new Map(links.map((link) => [link.post_id, isCommunityFlair(link.flair) ? link.flair : "question" as CommunityFlair]));
  const profileById = new Map((profiles ?? []).map((profile) => [profile.user_id, profile]));
  const likeCount = countBy((likes ?? []).map((row) => row.post_id));
  const commentCount = countBy((comments ?? []).map((row) => row.post_id));
  return posts.map((post) => {
    const profile = post.author_user_id ? profileById.get(post.author_user_id) : null;
    return {
      id: post.id,
      flair: flairById.get(post.id) ?? "question",
      title: post.title,
      body: post.body,
      cover: FUTURE_COVERS.find((cover) => post.feed_post_media.some((media) => media.sort_order === 0 && media.media_url === cover.url))?.url ?? null,
      authorName: profile?.display_name ?? (profile?.username ? `@${profile.username}` : post.author_label ?? "Open Abundance"),
      authorUsername: profile?.username ?? null,
      createdAt: post.created_at,
      publishedAt: post.published_at,
      likes: likeCount.get(post.id) ?? 0,
      comments: commentCount.get(post.id) ?? 0
    };
  });
}

/** All communities with member and post counts, in catalog order. Missing rows (before the migration) are skipped. */
export async function loadCommunityList(): Promise<CommunityListItem[]> {
  const supabase = createServiceSupabaseClient();
  const ids = COMMUNITIES.map((community) => community.id);
  const [{ data: projects }, { data: members }, { data: posts }] = await Promise.all([
    supabase.from("projects").select("id").in("id", ids).eq("is_active", true),
    supabase.from("project_applications").select("project_id").in("project_id", ids).eq("status", "approved"),
    supabase.from("community_posts").select("project_id").in("project_id", ids)
  ]);
  const active = new Set((projects ?? []).map((project) => project.id));
  const memberCount = countBy((members ?? []).map((row) => row.project_id));
  const postCount = countBy((posts ?? []).map((row) => row.project_id));
  return COMMUNITIES.filter((community) => active.has(community.id)).map((content) => ({
    content,
    members: memberCount.get(content.id) ?? 0,
    posts: postCount.get(content.id) ?? 0
  }));
}

/** The community a post was written in, for the «back to community» link on its discussion page. */
export async function loadPostCommunity(postId: string): Promise<CommunityContent | null> {
  const supabase = createServiceSupabaseClient();
  const { data, error } = await supabase.from("community_posts").select("project_id").eq("post_id", postId).maybeSingle();
  if (error || !data) return null;
  return COMMUNITIES.find((community) => community.id === data.project_id) ?? null;
}

function countBy(values: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}
