"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, ChevronDown, Circle, Coins, MessageCircle, X } from "lucide-react";
import { useUserContext } from "@/components/UserProvider";
import { OPEN_AI_PROMPT_EVENT } from "@/lib/noteAiClient";
import { trackProductEvent } from "@/lib/productAnalytics";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import {
  addPitch, choose, emptyLocal, firstMoneyUi, firstMoneyView, mark, pick, PITCH_TARGET, readLocal, storageKey,
  type FirstMoneyAction, type FirstMoneyChoice, type FirstMoneyFacts, type FirstMoneyLocal, type FirstMoneyStep, type FirstMoneyUiKey
} from "@/lib/firstMoney";

/**
 * «Первые деньги с ИИ за 14 дней» on Path (docs/FIRST_MONEY_ROUTE.md): newcomers see an intro with a free choice,
 * then one step for today with the whole route folded below. Nothing is locked; skipping leaves a small entry button.
 */
export default function FirstMoneyRoute({ active, refreshNonce, onOpenScreen, onOpenWishes }: {
  active: boolean;
  refreshNonce: number;
  onOpenScreen?: (screen: string) => void;
  onOpenWishes: () => void;
}) {
  const { user, locale } = useUserContext();
  const ui = (key: FirstMoneyUiKey, values?: Record<string, string | number>) => firstMoneyUi(key, locale, values);
  const userId = user?.id ?? null;
  const [local, setLocal] = useState<FirstMoneyLocal>(emptyLocal);
  const [facts, setFacts] = useState<FirstMoneyFacts | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const seen = useRef<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    try { setLocal(readLocal(window.localStorage.getItem(storageKey(userId)))); } catch { setLocal(emptyLocal()); }
  }, [userId]);

  const save = useCallback((next: FirstMoneyLocal) => {
    setLocal(next);
    if (!userId) return;
    try { window.localStorage.setItem(storageKey(userId), JSON.stringify(next)); } catch { /* storage off: this visit only */ }
  }, [userId]);

  useEffect(() => {
    if (!active || !userId) return;
    let current = true;
    const load = async () => {
      if (document.hidden) return;
      setNow(Date.now());
      try {
        const response = await fetchWithSupabaseAuth(`/api/first-money?t=${Date.now()}`, { cache: "no-store" }, { authRequired: true });
        if (!response.ok) return;
        const payload = (await response.json()) as { owner?: string; facts?: FirstMoneyFacts };
        if (current && payload.owner === userId && payload.facts) setFacts(payload.facts);
      } catch { /* offline: keep the last facts */ }
    };
    void load();
    document.addEventListener("visibilitychange", load);
    return () => { current = false; document.removeEventListener("visibilitychange", load); };
  }, [active, userId, refreshNonce]);

  const view = user ? firstMoneyView({ local, facts, registeredAt: Date.parse(user.created_at), now }) : null;

  useEffect(() => {
    if (!active || !view || view.mode === "hidden" || seen.current === view.mode) return;
    seen.current = view.mode;
    trackProductEvent("first_money_seen", { mode: view.mode, done: view.done });
  }, [active, view]);

  if (!user || !view || view.mode === "hidden") return null;

  function pickChoice(choice: FirstMoneyChoice) {
    trackProductEvent("first_money_choice", { choice, done: view?.done ?? 0 });
    save(choose(local, choice, Date.now()));
    if (choice === "other") onOpenWishes();
  }

  function run(action: FirstMoneyAction, step: string) {
    trackProductEvent("first_money_step_opened", { step });
    if (action.type === "nova") {
      window.dispatchEvent(new CustomEvent(OPEN_AI_PROMPT_EVENT, { detail: { text: pick(action.prompt, locale) } }));
      return;
    }
    if (onOpenScreen) onOpenScreen(action.screen);
    else window.dispatchEvent(new CustomEvent("oa:open-tab", { detail: { main: action.screen.split(".")[0], sub: action.screen.split(".")[1] } }));
  }

  const askNova = (step: FirstMoneyStep) => run({ type: "nova", prompt: { ru: firstMoneyUi("helpPrompt", "ru", { step: step.title.ru }), en: firstMoneyUi("helpPrompt", "en", { step: step.title.en }) } }, `${step.id}:help`);
  const days = (step: FirstMoneyStep) => step.days[0] === step.days[1] ? ui("recommendedOne", { from: step.days[0] }) : ui("recommended", { from: step.days[0], to: step.days[1] });

  if (view.mode === "entry") {
    return (
      <button className="first-money-entry" type="button" onClick={() => pickChoice("route")}>
        <span><Coins size={17} aria-hidden="true" />{local.choice === "route" || view.done > 0 ? ui("entryProgress", { done: view.done, total: view.total }) : ui("entry")}</span>
        <ArrowRight size={16} aria-hidden="true" />
      </button>
    );
  }

  if (view.mode === "intro") {
    return (
      <section className="first-money" aria-label={ui("title")}>
        <span className="path-eyebrow"><Coins size={14} aria-hidden="true" />{ui("eyebrow")}</span>
        <strong className="first-money-title">{ui("title")}</strong>
        <p>{ui("lead")}</p>
        <ol className="first-money-preview">
          {view.steps.map((step) => <li key={step.id}>{pick(step.title, locale)}</li>)}
        </ol>
        <small>{ui("honest")}</small>
        <button className="challenge-primary-action" type="button" onClick={() => pickChoice("route")}>{ui("start")}<ArrowRight size={17} /></button>
        <div className="first-money-options">
          <button className="secondary-button" type="button" onClick={() => pickChoice("other")}>{ui("other")}</button>
          <button className="text-button" type="button" onClick={() => pickChoice("skip")}>{ui("skip")}</button>
        </div>
      </section>
    );
  }

  if (view.mode === "finale") {
    return (
      <section className="first-money first-money-finale" aria-label={ui("finaleTitle")}>
        <span className="path-eyebrow"><Check size={14} aria-hidden="true" />{ui("progress", { done: view.done, total: view.total })}</span>
        <strong className="first-money-title">{ui("finaleTitle")}</strong>
        <p>{ui("finaleLead")}</p>
        <button className="challenge-primary-action" type="button" onClick={() => run({ type: "screen", screen: "people.blog" }, "story")}>{ui("story")}<ArrowRight size={17} /></button>
        <div className="first-money-options">
          <button className="secondary-button" type="button" onClick={() => run({ type: "screen", screen: "people.teams" }, "invite")}>{ui("invite")}</button>
          <button className="text-button" type="button" onClick={() => save({ ...local, closed: true })}>{ui("close")}</button>
        </div>
      </section>
    );
  }

  const step = view.current!;
  return (
    <section className="first-money" aria-label={ui("title")}>
      <div className="first-money-head">
        <span className="path-eyebrow"><Coins size={14} aria-hidden="true" />{ui("title")} · {ui("day", { day: view.day })}</span>
        <button className="first-money-fold" type="button" aria-label={ui("hide")} title={ui("hide")} onClick={() => pickChoice("skip")}><X size={16} /></button>
      </div>
      <span className="first-money-bar" aria-label={ui("progress", { done: view.done, total: view.total })}>
        {view.steps.map((item) => <b key={item.id} className={item.done ? "done" : item.id === step.id ? "current" : ""} />)}
      </span>
      <strong className="first-money-title">{pick(step.title, locale)}</strong>
      <span className="path-chip">{days(step)}</span>
      <p>{pick(step.body, locale)}</p>
      {step.id === "pitch" ? (
        <div className="first-money-pitch">
          <span>{ui("pitchCount", { n: local.pitches, total: PITCH_TARGET })}</span>
          <button className="secondary-button" type="button" onClick={() => { trackProductEvent("first_money_pitch", { n: local.pitches + 1 }); save(addPitch(local)); }}>{ui("pitchAdd")}</button>
        </div>
      ) : null}
      <button className="challenge-primary-action" type="button" onClick={() => run(step.action, step.id)}>{pick(step.button, locale)}<ArrowRight size={17} /></button>
      <div className="first-money-options">
        {step.extra ? <button className="secondary-button" type="button" onClick={() => run(step.extra!.action, `${step.id}:extra`)}>{pick(step.extra.button, locale)}</button> : null}
        {step.selfMark ? <button className="secondary-button" type="button" onClick={() => { trackProductEvent("first_money_marked", { step: step.id }); save(mark(local, step.id)); }}>{pick(step.selfMark, locale)}</button> : null}
        <button className="text-button" type="button" onClick={() => askNova(step)}><MessageCircle size={15} aria-hidden="true" />{ui("help")}</button>
      </div>
      <button className="first-money-list-toggle" type="button" aria-expanded={listOpen} onClick={() => setListOpen((open) => !open)}>
        {ui("allSteps")} · {ui("progress", { done: view.done, total: view.total })}<ChevronDown size={15} aria-hidden="true" />
      </button>
      {listOpen ? (
        <>
          <ol className="first-money-steps">
            {view.steps.map((item) => (
              <li key={item.id} className={item.done ? "done" : item.id === step.id ? "current" : ""}>
                <button type="button" onClick={() => run(item.action, `${item.id}:list`)}>
                  {item.done ? <Check size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />}
                  <span>{pick(item.title, locale)}</span>
                  <small>{days(item)}</small>
                </button>
              </li>
            ))}
          </ol>
          <small className="first-money-note">{ui("own")} {ui("honest")}</small>
        </>
      ) : null}
    </section>
  );
}
