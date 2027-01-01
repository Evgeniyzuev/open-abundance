"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ChevronLeft, Compass, Copy, ExternalLink, ListChecks } from "lucide-react";
import { useUserContext } from "@/components/UserProvider";
import type { AskOutcome, AskView } from "@/lib/coordinatorAsks";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

const COPY = {
  ru: {
    label: "Дело от координатора", why: "Зачем", how: "Как прошло?", done: "Сделал", partly: "Частично", not_done: "Не вышло", not_now: "Не сейчас",
    answer: "Ваш ответ", approach: "Что мешало в самом подходе (необязательно)", approachHint: "Непонятно, неудобно, не то дело, не то время…",
    send: "Отправить", sent: "Спасибо, координатор учтёт ответ завтра утром.", error: "Не получилось отправить, попробуйте ещё раз.",
    planLabel: "Дело по шагам", step: "Шаг {n} из {total}", open: "Открыть", copy: "Скопировать текст", copied: "Скопировано",
    next: "Готово, дальше", back: "Назад", finish: "Все шаги пройдены", finishHint: "Расскажи, как прошло: координатор учтёт это в следующих делах.",
    comeBack: "Сделай это и возвращайся сюда: карточка останется на этом шаге."
  },
  en: {
    label: "From the coordinator", why: "Why", how: "How did it go?", done: "Done", partly: "Partly", not_done: "Didn't work", not_now: "Not now",
    answer: "Your answer", approach: "What got in the way of the approach itself (optional)", approachHint: "Unclear, awkward, wrong task, wrong time…",
    send: "Send", sent: "Thanks, the coordinator will use your answer tomorrow morning.", error: "Could not send, please try again.",
    planLabel: "Step by step", step: "Step {n} of {total}", open: "Open", copy: "Copy text", copied: "Copied",
    next: "Done, next", back: "Back", finish: "All steps done", finishHint: "Tell how it went: the coordinator will use it for the next tasks.",
    comeBack: "Do it and come back here: the card stays on this step."
  }
} as const;
type Copy = (typeof COPY)[keyof typeof COPY];
const OUTCOMES: AskOutcome[] = ["done", "partly", "not_done", "not_now"];

/** Opens a link outside the app: Telegram's own browser in the Mini App, a new tab elsewhere. */
function openOutside(url: string) {
  const webApp = (window as unknown as { Telegram?: { WebApp?: { initData?: string; openLink?: (link: string) => void } } }).Telegram?.WebApp;
  if (webApp?.initData && webApp.openLink) { webApp.openLink(url); return; }
  window.open(url, "_blank", "noopener,noreferrer");
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

/** Outcome buttons + answer + note on the approach; sends once. */
function AnswerForm({ ask, copy, onSent }: { ask: AskView; copy: Copy; onSent: () => void }) {
  const [outcome, setOutcome] = useState<AskOutcome | null>(null);
  const [answer, setAnswer] = useState("");
  const [approachNote, setApproachNote] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");

  async function send() {
    if (!outcome) return;
    setState("busy");
    const response = await fetchWithSupabaseAuth("/api/coordinator/ask", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ askId: ask.id, outcome, answer, approachNote })
    }, { authRequired: true }).catch(() => null);
    if (response?.ok) onSent(); else setState("error");
  }

  return (
    <>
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
    </>
  );
}

/**
 * A step plan: one action at a time with a link to open and a text to copy. The step is saved on the server, so after
 * following a link the person comes back to the same step, on any device. After the last step comes the usual answer.
 */
function StepPlan({ plan, copy }: { plan: AskView; copy: Copy }) {
  const steps = plan.steps ?? [];
  const [index, setIndex] = useState(plan.stepIndex);
  const [copied, setCopied] = useState(false);
  const [sent, setSent] = useState(false);
  const step = steps[index];

  useEffect(() => { setCopied(false); }, [index]);

  function go(next: number) {
    const clamped = Math.max(0, Math.min(steps.length, next));
    setIndex(clamped);
    void fetchWithSupabaseAuth("/api/coordinator/ask", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ askId: plan.id, stepIndex: clamped })
    }, { authRequired: true }).catch(() => null);
  }

  if (sent) return <section className="home-card coordinator-ask" aria-live="polite"><p>{copy.sent}</p></section>;
  const shown = Math.min(index + 1, steps.length);

  return (
    <section className="home-card coordinator-ask coordinator-plan" aria-label={copy.planLabel}>
      <span className="home-card-label"><ListChecks size={14} aria-hidden="true" /> {copy.planLabel} · {plan.title}</span>
      <div className="coordinator-plan-progress" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={index}>
        <span style={{ width: `${Math.round((index / steps.length) * 100)}%` }} />
      </div>
      {step ? (
        <>
          <small className="coordinator-plan-count">{copy.step.replace("{n}", String(shown)).replace("{total}", String(steps.length))}</small>
          <h3>{step.title}</h3>
          {step.text ? <p className="coordinator-plan-text">{step.text}</p> : null}
          {step.copy ? <blockquote className="coordinator-plan-copy">{step.copy}</blockquote> : null}
          <div className="coordinator-plan-actions">
            {step.link ? (
              <button type="button" className="secondary-button" onClick={() => openOutside(step.link as string)}>
                <ExternalLink size={15} aria-hidden="true" /> {copy.open}
              </button>
            ) : null}
            {step.copy ? (
              <button type="button" className="secondary-button" onClick={() => void copyText(step.copy).then(setCopied)}>
                {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} {copied ? copy.copied : copy.copy}
              </button>
            ) : null}
          </div>
          {step.link ? <small className="coordinator-plan-hint">{copy.comeBack}</small> : null}
          <div className="coordinator-plan-nav">
            {index > 0 ? (
              <button type="button" className="text-button" onClick={() => go(index - 1)}><ChevronLeft size={15} aria-hidden="true" /> {copy.back}</button>
            ) : <span />}
            <button type="button" className="task-done-primary-button" onClick={() => go(index + 1)}>{copy.next}</button>
          </div>
          {index === 0 && plan.why ? <p className="coordinator-ask-why"><strong>{copy.why}:</strong> {plan.why}</p> : null}
        </>
      ) : (
        <>
          <h3>{copy.finish}</h3>
          <p className="coordinator-ask-why">{copy.finishHint}</p>
          <button type="button" className="text-button" onClick={() => go(steps.length - 1)}><ChevronLeft size={15} aria-hidden="true" /> {copy.back}</button>
          <AnswerForm ask={plan} copy={copy} onSent={() => setSent(true)} />
        </>
      )}
    </section>
  );
}

/**
 * «Дело от координатора» (docs/GROWTH_LOOP.md): one concrete thing to do, why, and the coordinator's question.
 * The person answers with one tap plus optional text; the growth-loop strategist reads it on its next run.
 * A step plan, if one is open, shows above it. Hidden when nothing is open (and before the migration is applied).
 */
export default function CoordinatorAskCard({ active }: { active: boolean }) {
  const { locale, user } = useUserContext();
  const copy = COPY[locale === "ru" ? "ru" : "en"];
  const [ask, setAsk] = useState<AskView | null>(null);
  const [plan, setPlan] = useState<AskView | null>(null);
  const [sent, setSent] = useState(false);
  const userId = user?.id ?? null;

  const load = useCallback(async () => {
    const response = await fetchWithSupabaseAuth("/api/coordinator/ask", { cache: "no-store" }, { authRequired: true }).catch(() => null);
    if (!response?.ok) return;
    const body = (await response.json()) as { ask: AskView | null; plan?: AskView | null };
    setAsk(body.ask);
    setPlan(body.plan ?? null);
  }, []);
  useEffect(() => { if (active && userId) void load(); }, [active, userId, load]);

  return (
    <>
      {plan ? <StepPlan key={plan.id} plan={plan} copy={copy} /> : null}
      {sent ? <section className="home-card coordinator-ask" aria-live="polite"><p>{copy.sent}</p></section> : null}
      {ask && !sent ? (
        <section className="home-card coordinator-ask" aria-label={copy.label}>
          <span className="home-card-label"><Compass size={14} aria-hidden="true" /> {copy.label}</span>
          <h3>{ask.title}</h3>
          {ask.body ? <p>{ask.body}</p> : null}
          <p className="coordinator-ask-why"><strong>{copy.why}:</strong> {ask.why}</p>
          <AnswerForm ask={ask} copy={copy} onSent={() => setSent(true)} />
        </section>
      ) : null}
    </>
  );
}
