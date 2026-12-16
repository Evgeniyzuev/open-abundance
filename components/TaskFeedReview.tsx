"use client";

import { useCallback, useEffect, useState } from "react";
import { Layers, Sparkles } from "lucide-react";
import { useUserContext } from "@/components/UserProvider";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { CHAINS } from "@/lib/taskFeed";
import type { FeedSummary } from "@/lib/taskFeedFeedback";

type Draft = { id: string; title: string; body: string; schedule: string; minLevel: number; coreReward: number };
type Payload = { available: boolean; days?: number; summary?: FeedSummary; drafts?: Draft[] };

const TEXT = {
  ru: {
    title: "Лента дел: что говорят люди", lead: "За {d} дней. Людей: {p}. Обещаний: {m}, выполнено {k}, на полку {s}. Ответов на вчерашний вопрос: {r}.",
    cards: "Карточки", want: "хочу", notMine: "не моё", more: "ещё", rating: "оценка", reasons: "Почему «не моё»",
    "reason.boring": "неинтересно", "reason.hard": "сложно", "reason.time": "нет времени", "reason.faith": "не верят",
    comments: "Замечания и пожелания", none: "Пока ничего.", draft: "Сделать задачу", drafting: "Нова пишет…",
    drafts: "Черновики задач", draftsLead: "Видны только тебе. После «Опубликовать» задача появится у всех в «Для всех».",
    publish: "Опубликовать", remove: "Убрать", own: "Своя мысль для задачи", ownPlaceholder: "Например: хочу задание про помощь пожилым соседям",
    error: "Не получилось, попробуй ещё раз", reward: "+{n} Core", level: "с уровня {n}", "schedule.once": "разово", "schedule.weekly": "раз в неделю", "schedule.daily": "каждый день"
  },
  en: {
    title: "Things feed: what people say", lead: "Last {d} days. People: {p}. Promises: {m}, kept {k}, shelved {s}. Answers to yesterday's question: {r}.",
    cards: "Cards", want: "want", notMine: "not for me", more: "more", rating: "rating", reasons: "Why «not for me»",
    "reason.boring": "not interesting", "reason.hard": "too hard", "reason.time": "no time", "reason.faith": "don't believe",
    comments: "Remarks and wishes", none: "Nothing yet.", draft: "Make a task", drafting: "Nova is writing…",
    drafts: "Task drafts", draftsLead: "Only you see them. After «Publish» the task shows up for everyone in «For everyone».",
    publish: "Publish", remove: "Remove", own: "Your own idea for a task", ownPlaceholder: "E.g. a task about helping elderly neighbours",
    error: "That didn't work, try again", reward: "+{n} Core", level: "from level {n}", "schedule.once": "once", "schedule.weekly": "weekly", "schedule.daily": "daily"
  }
} as const;
type Key = keyof typeof TEXT.ru;
const FACES = ["😕", "😐", "🙂", "😃", "🔥"];

/** Operators only (the API answers 403 to everyone else, then this renders nothing): the feed's summary and task drafts. */
export default function TaskFeedReview({ active }: { active: boolean }) {
  const { locale, user } = useUserContext();
  const ui = (key: Key, values: Record<string, string | number> = {}) => Object.entries(values).reduce<string>((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), TEXT[locale === "ru" ? "ru" : "en"][key]);
  const [data, setData] = useState<Payload | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [own, setOwn] = useState("");
  const userId = user?.id ?? null;

  const load = useCallback(async () => {
    const response = await fetchWithSupabaseAuth("/api/task-feed/review", { cache: "no-store" }, { authRequired: true }).catch(() => null);
    setData(response?.ok ? ((await response.json()) as Payload) : null);
  }, []);
  useEffect(() => { if (active && userId) void load(); }, [active, userId, load]);

  if (!data?.available || !data.summary) return null;
  const lang = locale === "ru" ? "ru" : "en";
  const label = (kind: string, ref: string) => ((kind === "chain" || kind === "practice") && CHAINS.find((chain) => chain.key === ref)?.title[lang]) || ref || kind;
  const summary = data.summary;

  async function post(key: string, body: unknown) {
    setBusy(key);
    setFailed(false);
    const response = await fetchWithSupabaseAuth("/api/task-feed/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, { authRequired: true }).catch(() => null);
    setBusy(null);
    if (!response?.ok) { setFailed(true); return false; }
    await load();
    return true;
  }

  return (
    <section className="project-tasks home-card task-feed-review" aria-label={ui("title")}>
      <span className="home-card-label"><Layers size={14} aria-hidden="true" /> {ui("title")}</span>
      <p className="project-tasks-lead">{ui("lead", { d: data.days ?? 14, p: summary.people, m: summary.promises.made, k: summary.promises.kept, s: summary.promises.shelved, r: summary.recall })}</p>
      {failed ? <small className="finance-error" role="alert">{ui("error")}</small> : null}

      {data.drafts?.length ? (
        <>
          <h3>{ui("drafts")}</h3>
          <p className="project-tasks-lead">{ui("draftsLead")}</p>
          <ul className="project-task-list">
            {data.drafts.map((draft) => (
              <li className="project-task" key={draft.id}>
                <div className="project-task-head"><strong>{draft.title}</strong>{draft.coreReward > 0 ? <span className="path-chip">{ui("reward", { n: draft.coreReward })}</span> : null}</div>
                <p>{draft.body}</p>
                <div className="project-task-meta"><span>{ui(`schedule.${draft.schedule}` as Key)}</span>{draft.minLevel ? <span>{ui("level", { n: draft.minLevel })}</span> : null}</div>
                <div className="nova-request-actions">
                  <button className="task-done-primary-button" type="button" disabled={busy !== null} onClick={() => void post(draft.id, { action: "publish", id: draft.id })}>{ui("publish")}</button>
                  <button className="text-button" type="button" disabled={busy !== null} onClick={() => void post(draft.id, { action: "remove", id: draft.id })}>{ui("remove")}</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <h3>{ui("comments")}</h3>
      {summary.comments.length ? (
        <ul className="project-task-list">
          {summary.comments.map((item, index) => (
            <li className="project-task" key={`${item.createdAt}-${index}`}>
              <div className="project-task-head"><strong>{label(item.kind, item.ref)}</strong><small>{item.rating !== null ? FACES[item.rating] : ""} {new Date(item.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short" })}</small></div>
              <p className="project-task-note">{item.comment}</p>
              <button className="secondary-button" type="button" disabled={busy !== null} onClick={() => void post(`c${index}`, { action: "draft", text: item.comment })}>
                <Sparkles size={15} aria-hidden="true" /> {busy === `c${index}` ? ui("drafting") : ui("draft")}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="project-tasks-lead">{ui("none")}</p>}
      <div className="project-task-form">
        <textarea maxLength={600} rows={2} placeholder={ui("ownPlaceholder")} aria-label={ui("own")} value={own} onChange={(event) => setOwn(event.target.value)} />
        <button className="secondary-button" type="button" disabled={busy !== null || own.trim().length < 3} onClick={() => void post("own", { action: "draft", text: own }).then((ok) => { if (ok) setOwn(""); })}>
          <Sparkles size={15} aria-hidden="true" /> {busy === "own" ? ui("drafting") : ui("draft")}
        </button>
      </div>

      {summary.cards.length ? (
        <>
          <h3>{ui("cards")}</h3>
          <ul className="task-feed-review-cards">
            {summary.cards.slice(0, 15).map((card) => (
              <li key={`${card.kind}:${card.ref}`}>
                <strong>{label(card.kind, card.ref)}</strong>
                <span>{ui("want")} {card.want} · {ui("more")} {card.more} · {ui("notMine")} {card.notMine}{card.ratingAvg !== null ? ` · ${ui("rating")} ${FACES[Math.round(card.ratingAvg)]} ${card.ratingAvg}` : ""}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {Object.keys(summary.reasons).length ? (
        <p className="project-tasks-lead">{ui("reasons")}: {Object.entries(summary.reasons).map(([reason, n]) => `${ui(`reason.${reason}` as Key)} ${n}`).join(" · ")}</p>
      ) : null}
    </section>
  );
}
