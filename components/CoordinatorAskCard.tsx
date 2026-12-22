"use client";

import { useCallback, useEffect, useState } from "react";
import { Compass } from "lucide-react";
import { useUserContext } from "@/components/UserProvider";
import type { AskOutcome, AskView } from "@/lib/coordinatorAsks";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

const COPY = {
  ru: {
    label: "Дело от координатора", why: "Зачем", how: "Как прошло?", done: "Сделал", partly: "Частично", not_done: "Не вышло", not_now: "Не сейчас",
    answer: "Ваш ответ", approach: "Что мешало в самом подходе (необязательно)", approachHint: "Непонятно, неудобно, не то дело, не то время…",
    send: "Отправить", sent: "Спасибо, координатор учтёт ответ завтра утром.", error: "Не получилось отправить, попробуйте ещё раз."
  },
  en: {
    label: "From the coordinator", why: "Why", how: "How did it go?", done: "Done", partly: "Partly", not_done: "Didn't work", not_now: "Not now",
    answer: "Your answer", approach: "What got in the way of the approach itself (optional)", approachHint: "Unclear, awkward, wrong task, wrong time…",
    send: "Send", sent: "Thanks, the coordinator will use your answer tomorrow morning.", error: "Could not send, please try again."
  }
} as const;
const OUTCOMES: AskOutcome[] = ["done", "partly", "not_done", "not_now"];

/**
 * «Дело от координатора» (docs/GROWTH_LOOP.md): one concrete thing to do, why, and the coordinator's question.
 * The person answers with one tap plus optional text; the growth-loop strategist reads it on its next run.
 * Hidden when there is no open ask (and before the migration is applied).
 */
export default function CoordinatorAskCard({ active }: { active: boolean }) {
  const { locale, user } = useUserContext();
  const copy = COPY[locale === "ru" ? "ru" : "en"];
  const [ask, setAsk] = useState<AskView | null>(null);
  const [outcome, setOutcome] = useState<AskOutcome | null>(null);
  const [answer, setAnswer] = useState("");
  const [approachNote, setApproachNote] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  const userId = user?.id ?? null;

  const load = useCallback(async () => {
    const response = await fetchWithSupabaseAuth("/api/coordinator/ask", { cache: "no-store" }, { authRequired: true }).catch(() => null);
    if (response?.ok) setAsk(((await response.json()) as { ask: AskView | null }).ask);
  }, []);
  useEffect(() => { if (active && userId) void load(); }, [active, userId, load]);

  if (state === "sent") return <section className="home-card coordinator-ask" aria-live="polite"><p>{copy.sent}</p></section>;
  if (!ask) return null;

  async function send() {
    if (!ask || !outcome) return;
    setState("busy");
    const response = await fetchWithSupabaseAuth("/api/coordinator/ask", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ askId: ask.id, outcome, answer, approachNote })
    }, { authRequired: true }).catch(() => null);
    setState(response?.ok ? "sent" : "error");
  }

  return (
    <section className="home-card coordinator-ask" aria-label={copy.label}>
      <span className="home-card-label"><Compass size={14} aria-hidden="true" /> {copy.label}</span>
      <h3>{ask.title}</h3>
      {ask.body ? <p>{ask.body}</p> : null}
      <p className="coordinator-ask-why"><strong>{copy.why}:</strong> {ask.why}</p>
      <p className="coordinator-ask-how">{copy.how}</p>
      <div className="coordinator-ask-outcomes" role="group" aria-label={copy.how}>
        {OUTCOMES.map((value) => (
          <button key={value} type="button" className={outcome === value ? "task-done-primary-button" : "secondary-button"} aria-pressed={outcome === value} onClick={() => setOutcome(value)}>{copy[value]}</button>
        ))}
      </div>
      {outcome ? (
        <div className="coordinator-ask-form">
          <label>
            <span>{ask.question || copy.answer}</span>
            <textarea maxLength={1000} rows={2} value={answer} onChange={(event) => setAnswer(event.target.value)} />
          </label>
          <label>
            <span>{copy.approach}</span>
            <textarea maxLength={1000} rows={2} placeholder={copy.approachHint} value={approachNote} onChange={(event) => setApproachNote(event.target.value)} />
          </label>
          {state === "error" ? <small className="finance-error" role="alert">{copy.error}</small> : null}
          <button className="task-done-primary-button" type="button" disabled={state === "busy"} onClick={() => void send()}>{copy.send}</button>
        </div>
      ) : null}
    </section>
  );
}
