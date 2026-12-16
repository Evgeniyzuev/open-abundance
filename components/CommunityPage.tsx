"use client";

import Image from "next/image";
import { ArrowLeft, Check, Bot, Heart, HeartHandshake, House, MessageCircle, ShieldCheck, Store, Users, Vote, Wallet, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useUserContext } from "@/components/UserProvider";
import {
  COMMUNITY_FLAIRS,
  futureUi, FUTURE_COVERS, FUTURE_SLUG,
  COMMUNITY_RULES,
  communityLang,
  communityPostScore,
  communityUi,
  pickJsonText,
  type CommunityContent,
  type CommunityFlair,
  type CommunityIcon
} from "@/lib/communities";
import type { CommunityPageData, CommunityPostItem } from "@/lib/communitiesServer";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

const ICONS: Record<CommunityIcon, LucideIcon> = { vote: Vote, shield: ShieldCheck, hands: HeartHandshake, bot: Bot, wallet: Wallet, home: House, store: Store };

export function CommunityBadge({ content, size = 44 }: { content: CommunityContent; size?: number }) {
  const Icon = ICONS[content.icon];
  return (
    <span className="community-badge" style={{ background: content.color, width: size, height: size }} aria-hidden="true">
      <Icon size={Math.round(size * 0.5)} color="#fff" />
    </span>
  );
}

type Tab = "feed" | "tasks" | "about";
type Sort = "best" | "new";

export default function CommunityPage({ data }: { data: CommunityPageData }) {
  const { authResolved, locale, user } = useUserContext();
  const ui = communityUi(locale);
  const lang = communityLang(locale);
  const { content } = data;
  const [tab, setTab] = useState<Tab>("feed");
  const [sort, setSort] = useState<Sort>("best");
  const [filter, setFilter] = useState<CommunityFlair | "all">("all");
  const [posts, setPosts] = useState<CommunityPostItem[]>(data.posts);
  const [member, setMember] = useState(false);
  const [members, setMembers] = useState(data.members);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!user) { setMember(false); return; }
    let cancelled = false;
    fetchWithSupabaseAuth(`/api/communities/${content.slug}/membership`)
      .then((response) => response.json())
      .then((payload: { member?: boolean }) => { if (!cancelled) setMember(Boolean(payload.member)); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [content.slug, user]);

  async function toggleMembership() {
    setJoining(true);
    try {
      const response = await fetchWithSupabaseAuth(`/api/communities/${content.slug}/membership`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leave: member })
      }, { authRequired: true });
      if (response.ok) {
        setMembers((count) => Math.max(0, count + (member ? -1 : 1)));
        setMember(!member);
      }
    } finally {
      setJoining(false);
    }
  }

  const visible = useMemo(() => {
    const filtered = filter === "all" ? posts : posts.filter((post) => post.flair === filter);
    const now = Date.now();
    return [...filtered].sort((left, right) => sort === "new"
      ? Date.parse(right.publishedAt ?? right.createdAt) - Date.parse(left.publishedAt ?? left.createdAt)
      : communityPostScore(right, now) - communityPostScore(left, now));
  }, [filter, posts, sort]);

  const title = pickJsonText(data.projectTitle, locale) || content.title[lang];
  const tagline = pickJsonText(data.projectDescription, locale) || content.tagline[lang];

  return (
    <main className="community-page">
      <div>
        <header className="community-top">
          <a href="/c"><ArrowLeft size={16} aria-hidden="true" /> {ui.back}</a>
          <a href="/">Open Abundance</a>
        </header>

        <section className="community-hero" style={{ borderColor: content.color }}>
          <CommunityBadge content={content} size={52} />
          <div>
            <h1>{title}</h1>
            <p>{tagline}</p>
            <span className="community-meta"><Users size={14} aria-hidden="true" /> {members} {ui.members} · {posts.length} {ui.posts}</span>
          </div>
          {user ? (
            <button className={member ? "secondary-button" : "task-done-primary-button"} type="button" disabled={joining} onClick={toggleMembership}>
              {member ? ui.joined : ui.join}
            </button>
          ) : authResolved ? (
            <a className="task-done-primary-button" href="/">{ui.signIn}</a>
          ) : null}
        </section>

        <nav className="community-tabs" aria-label={title}>
          {(["feed", "tasks", "about"] as Tab[]).map((key) => (
            <button key={key} type="button" className={tab === key ? "is-active" : ""} onClick={() => setTab(key)}>{ui[key]}</button>
          ))}
        </nav>

        {tab === "feed" ? (
          <>
            {user ? (
              <CommunityComposer slug={content.slug} member={member} onPosted={(post) => { setPosts((current) => [post, ...current]); if (!member) { setMember(true); setMembers((count) => count + 1); } setFilter("all"); setSort("new"); }} />
            ) : null}
            <div className="community-filters">
              <div className="community-chips">
                <button type="button" className={sort === "best" ? "is-active" : ""} onClick={() => setSort("best")}>{ui.best}</button>
                <button type="button" className={sort === "new" ? "is-active" : ""} onClick={() => setSort("new")}>{ui.newest}</button>
              </div>
              <div className="community-chips">
                <button type="button" className={filter === "all" ? "is-active" : ""} onClick={() => setFilter("all")}>{ui.all}</button>
                {COMMUNITY_FLAIRS.map((flair) => (
                  <button key={flair} type="button" className={filter === flair ? "is-active" : ""} onClick={() => setFilter(flair)}>{ui.flair[flair]}</button>
                ))}
              </div>
            </div>
            {visible.length === 0 ? <p className="community-empty">{ui.noPosts}</p> : (
              <div className="community-posts">
                {visible.map((post) => (
                  <a key={post.id} className="community-post" href={`/d/${post.id}`}>
                    {post.cover ? <Image className="community-cover" src={post.cover} alt={FUTURE_COVERS.find((item) => item.url === post.cover)?.alt[lang] ?? ""} width={600} height={260} /> : null}
                    <span className={`community-flair flair-${post.flair}`}>{ui.flair[post.flair]}</span>
                    {post.title ? <strong>{post.title}</strong> : null}
                    {post.body ? <p>{post.body}</p> : null}
                    <span className="community-post-meta">
                      <span>{post.authorName} · {formatDate(post.publishedAt ?? post.createdAt, locale)}</span>
                      <span><Heart size={13} aria-hidden="true" /> {post.likes}</span>
                      <span><MessageCircle size={13} aria-hidden="true" /> {post.comments}</span>
                    </span>
                  </a>
                ))}
              </div>
            )}
          </>
        ) : null}

        {tab === "tasks" ? (
          <section className="community-section">
            {data.tasks.length === 0 ? <p className="community-empty">{ui.noTasks}</p> : data.tasks.map((task) => (
              <article key={task.id} className="community-task">
                <strong>{pickJsonText(task.title, locale)}</strong>
                <p>{pickJsonText(task.description, locale)}</p>
                <span>{pickJsonText(task.reward_label, locale)}</span>
              </article>
            ))}
            <p className="community-note">{ui.openTasks}</p>
          </section>
        ) : null}

        {tab === "about" ? (
          <section className="community-section">
            <h2>{ui.mission}</h2>
            <p>{content.mission[lang]}</p>
            <h2>{ui.values}</h2>
            <ul>{content.values[lang].map((item) => <li key={item}>{item}</li>)}</ul>
            <h2>{ui.facts}</h2>
            <ul>{content.facts[lang].map((item) => <li key={item}>{item}</li>)}</ul>
            <h2>{ui.rules}</h2>
            <ol>{COMMUNITY_RULES[lang].map((item) => <li key={item}>{item}</li>)}</ol>
          </section>
        ) : null}
      </div>
    </main>
  );
}

function CommunityComposer({ slug, member, onPosted, compact = false }: { compact?: boolean; slug: string; member: boolean; onPosted: (post: CommunityPostItem) => void }) {
  const { locale } = useUserContext();
  const ui = communityUi(locale);
  const lang = communityLang(locale);
  const topic = slug === FUTURE_SLUG ? futureUi[lang] : null;
  const [cover, setCover] = useState(FUTURE_COVERS[0].id);
  const [flair, setFlair] = useState<CommunityFlair>(topic ? "idea" : "question");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function publish() {
    if (!body.trim() || status === "sending") return;
    setStatus("sending");
    setError(null);
    try {
      const response = await fetchWithSupabaseAuth(`/api/communities/${slug}/posts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flair, title, body, cover: topic ? cover : undefined })
      }, { authRequired: true });
      const payload = await response.json().catch(() => ({})) as { post?: CommunityPostItem; error?: string };
      if (!response.ok || !payload.post) throw new Error(payload.error ?? ui.publishFailed);
      onPosted(payload.post);
      setTitle("");
      setBody("");
      setStatus("idle");
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : ui.publishFailed);
      setStatus("error");
    }
  }

  return (
    <section className="community-composer" aria-busy={status === "sending"}>
      {topic ? <strong>{topic.prompt}</strong> : null}
      {!compact ? (
        <>
          <div className="community-chips">
            {COMMUNITY_FLAIRS.map((key) => (
              <button key={key} type="button" className={flair === key ? `is-active flair-${key}` : ""} onClick={() => setFlair(key)}>{ui.flair[key]}</button>
            ))}
          </div>
          <input value={title} maxLength={140} placeholder={ui.titlePlaceholder} onChange={(event) => setTitle(event.target.value)} />
        </>
      ) : null}
      <textarea disabled={status === "sending"} value={body} maxLength={2000} rows={topic ? 5 : 3} aria-label={topic?.prompt ?? ui.bodyPlaceholder} placeholder={topic?.example ?? ui.bodyPlaceholder} onChange={(event) => setBody(event.target.value)} />
      {topic ? (
        <>
          <small>{topic.pictures}</small>
          <div className="future-pictures" role="group" aria-label={topic.pictures}>
            {FUTURE_COVERS.map((item) => (
              <button key={item.id} type="button" aria-pressed={cover === item.id} onClick={() => setCover(item.id)}>
                <Image src={item.url} width={120} height={94} alt={item.alt[lang]} />
                {cover === item.id && <Check size={18} aria-hidden="true" />}
              </button>
            ))}
          </div>
          <small>{topic.public}</small>
        </>
      ) : null}
      {!member ? <small>{ui.joinFirst}</small> : null}
      {error ? <small className="community-error">{error}</small> : null}
      <button className="task-done-primary-button" type="button" disabled={status === "sending" || !body.trim()} onClick={publish}>
        {status === "sending" ? ui.publishing : ui.publish}
      </button>
    </section>
  );
}

export function FirstFuturePost() {
  const { locale } = useUserContext();
  const ui = futureUi[communityLang(locale)];
  const [postId, setPostId] = useState<string | null>(null);
  return (
    <div className="future-quest">
      <a href={`/c/${FUTURE_SLUG}`} target="_blank" rel="noopener noreferrer">{ui.title}</a>
      {postId ? (
        <div role="status">{ui.published} <a href={`/d/${postId}`} target="_blank" rel="noopener noreferrer">{ui.read}</a></div>
      ) : (
        <>
          <CommunityComposer compact slug={FUTURE_SLUG} member={false} onPosted={(post) => setPostId(post.id)} />
          <small>{ui.alternative}</small>
        </>
      )}
    </div>
  );
}

function formatDate(value: string, locale: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(locale, { day: "numeric", month: "short" });
}
