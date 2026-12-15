/**
 * The mentors' season queue (docs/mentors/SEASON_QUEUE.md → drafts queued for autoposting, docs/mentors/AUTOPOST.md).
 * Parses sections «### Марк, день N: «Title»» with the post in «> » lines and an optional «Картинка:» prompt.
 */

export type SeasonMentor = "mark" | "alina";

export type SeasonPost = {
  mentor: SeasonMentor;
  day: number;
  title: string;
  body: string;
  imagePrompt: string;
};

export const SEASON_ACCOUNTS: Record<SeasonMentor, { systemAccountKey: string; seriesKey: string; displayName: string }> = {
  mark: { systemAccountKey: "mark_sokolov", seriesKey: "mark_season", displayName: "Марк Соколов" },
  alina: { systemAccountKey: "alina_agitova", seriesKey: "alina_season", displayName: "Алина Агитова" }
};

const HEADING = /^###\s+(Марк|Алина),\s+день\s+(\d{1,2}):\s+«(.+)»\s*$/;

/** Words that break the season rules (no "ending it all" hook, no enemy, no promised income). */
const FORBIDDEN = [/суицид/i, /покончить с/i, /свести сч[её]ты/i, /элит/i, /гарантир/i, /пассивн\S* доход/i];

export function parseSeasonQueue(markdown: string): SeasonPost[] {
  const posts: SeasonPost[] = [];
  let current: { mentor: SeasonMentor; day: number; title: string; lines: string[]; imagePrompt: string } | null = null;
  const flush = () => {
    if (!current) return;
    const body = current.lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    posts.push({ mentor: current.mentor, day: current.day, title: current.title, body, imagePrompt: current.imagePrompt });
    current = null;
  };
  for (const raw of markdown.split(/\r?\n/)) {
    const heading = raw.match(HEADING);
    if (heading) {
      flush();
      current = { mentor: heading[1] === "Марк" ? "mark" : "alina", day: Number(heading[2]), title: heading[3].trim(), lines: [], imagePrompt: "" };
      continue;
    }
    if (!current) continue;
    if (/^#{1,3}\s/.test(raw) || raw.trim() === "---") { flush(); continue; }
    if (raw.startsWith(">")) { current.lines.push(raw.replace(/^>\s?/, "")); continue; }
    const image = raw.match(/^Картинка:\s*(.+)$/);
    if (image) current.imagePrompt = image[1].replace(/^«/, "").replace(/»$/, "").trim();
  }
  flush();
  return posts;
}

/** Problems that must be fixed before a post may be queued; an empty list means the queue is fine. */
export function checkSeasonQueue(posts: SeasonPost[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const post of posts) {
    const id = `${post.mentor} day ${post.day}`;
    if (seen.has(id)) problems.push(`${id}: twice in the queue`);
    seen.add(id);
    if (post.day < 1 || post.day > 30) problems.push(`${id}: day must be 1-30`);
    if (post.body.length < 400) problems.push(`${id}: body is too short`);
    if (post.body.length > 6000) problems.push(`${id}: body is too long`);
    if (post.mentor === "mark" && !/P\.S\./.test(post.body)) problems.push(`${id}: Mark ends with a P.S.`);
    for (const word of FORBIDDEN) if (word.test(post.body)) problems.push(`${id}: breaks the season rules (${word.source})`);
  }
  return problems;
}

export function seasonSourceKey(post: Pick<SeasonPost, "mentor" | "day">): string {
  return `mentor:${SEASON_ACCOUNTS[post.mentor].systemAccountKey}:season-d${String(post.day).padStart(2, "0")}`;
}

/** Body of POST /api/internal/feed/system-story that queues the post (draft, autopost); the account keeps its bio and avatar. */
export function seasonStoryPayload(post: SeasonPost) {
  const account = SEASON_ACCOUNTS[post.mentor];
  return {
    account: { key: account.systemAccountKey, displayName: account.displayName },
    story: {
      sourceKey: seasonSourceKey(post),
      seriesKey: account.seriesKey,
      seriesOrder: post.day,
      titleRu: post.title,
      bodyRu: post.body,
      autopost: true
    }
  };
}

function sqlText(value: string): string {
  if (value.includes("$oa_text$")) throw new Error("text contains the SQL quote tag");
  return `$oa_text$${value}$oa_text$`;
}

/** One idempotent SQL block per post: new or draft posts are (re)queued, a published post is left as it is. */
export function seasonQueueSql(posts: SeasonPost[]): string {
  return posts.map((post) => {
    const account = SEASON_ACCOUNTS[post.mentor];
    const key = seasonSourceKey(post);
    return `-- ${account.displayName}, день ${post.day}: «${post.title}»
do $oa$
declare
  pid uuid;
  current_status text;
begin
  select id, status into pid, current_status from public.feed_posts where source_key = '${key}';
  if current_status = 'published' then
    return;
  end if;
  if pid is null then
    insert into public.feed_posts (source_key, author_user_id, author_label, post_type, status, visibility, title, body, published_at, updated_at)
    values ('${key}', null, '${account.displayName}', 'abundance_story', 'draft', 'public', ${sqlText(post.title)}, ${sqlText(post.body)}, null, now())
    returning id into pid;
  else
    update public.feed_posts
      set title = ${sqlText(post.title)}, body = ${sqlText(post.body)}, status = 'draft', published_at = null, deleted_at = null, updated_at = now()
      where id = pid;
  end if;
  insert into public.feed_post_translations (post_id, locale, author_name, body)
  values (pid, 'ru', '${account.displayName}', ${sqlText(post.body)})
  on conflict (post_id, locale) do update set author_name = excluded.author_name, body = excluded.body;
  insert into public.feed_system_story_metadata (post_id, system_account_key, series_key, series_order, story_kind, evidence_status, autopost_queued)
  values (pid, '${account.systemAccountKey}', '${account.seriesKey}', ${post.day}, 'mixed', 'editorial', true)
  on conflict (post_id) do update set series_key = excluded.series_key, series_order = excluded.series_order, autopost_queued = true, updated_at = now();
end;
$oa$;
`;
  }).join("\n");
}

/** SQL that rewrites title and body of posts that already exist, whatever their status (published ones keep date, media and comments). Missing posts are skipped. */
export function seasonRefreshSql(posts: SeasonPost[]): string {
  return posts.map((post) => {
    const key = seasonSourceKey(post);
    const account = SEASON_ACCOUNTS[post.mentor];
    return `-- ${account.displayName}, день ${post.day}: «${post.title}»
do $oa$
declare
  pid uuid;
begin
  select id into pid from public.feed_posts where source_key = '${key}';
  if pid is null then
    return;
  end if;
  update public.feed_posts set title = ${sqlText(post.title)}, body = ${sqlText(post.body)}, updated_at = now() where id = pid;
  insert into public.feed_post_translations (post_id, locale, author_name, body)
  values (pid, 'ru', '${account.displayName}', ${sqlText(post.body)})
  on conflict (post_id, locale) do update set author_name = excluded.author_name, body = excluded.body;
end;
$oa$;
`;
  }).join("\n");
}
