"use client";

import { useEffect, useRef, useState } from "react";
import {
  ALINA_MAX_MESSAGE,
  ALINA_RETURN_KEY,
  braveOpening,
  openingMessages,
  type AlinaFlow,
  personTurns,
  type AlinaMessage,
  type AlinaStage
} from "@/lib/alinaMentor";
import { MENTORS, type MentorKey } from "@/lib/mentors";
import { trackProductEvent } from "@/lib/productAnalytics";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";

type Saved = { messages: AlinaMessage[]; stage: AlinaStage; wish: string | null; step: string | null; contradiction?: string | null; anchor?: string | null; wishSaved: boolean };

/** "Разберу лично твою ситуацию": the conversation with a mentor (lib/mentors.ts), kept on the device (lib/alinaMentor.ts). */
export default function AlinaChat({ locale, mentorKey = "alina", flow = "review" }: { locale: "ru" | "en"; mentorKey?: MentorKey; flow?: AlinaFlow }) {
  const ru = locale === "ru";
  const mentor = MENTORS[mentorKey];
  const brave = flow === "brave";
  const storageKey = brave ? `${mentor.storageKey}.brave` : mentor.storageKey;
  const firstMessages = () => (brave ? braveOpening(mentor.firstName[locale], locale) : openingMessages(mentor.opening, locale));
  const signInHref = `/?utm_source=${mentor.key}&utm_medium=mentor_chat`;
  const [state, setState] = useState<Saved>(() => ({ messages: firstMessages(), stage: "now", wish: null, step: null, wishSaved: false }));
  const [draft, setDraft] = useState("");
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [offer, setOffer] = useState<{ listingId: string; price: number } | null>(null);
  const [purchase, setPurchase] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [safety, setSafety] = useState<{ title: string; message: string; actions: string[] } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const resumed = useRef(false);

  useEffect(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem(storageKey) ?? "null") as Saved | null;
      if (stored?.messages?.length) setState(stored);
    } catch {
      // A broken or blocked storage just starts a fresh conversation.
    }
    try {
      void getBrowserSupabaseClient().auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)), () => setSignedIn(false));
    } catch {
      setSignedIn(false);
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // Not saved on this device; the conversation still works.
    }
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [state]);

  // The free review reached its end: the mentor makes a personal offer of the paid session (docs/mentors/SERVICE_FUNNEL.md).
  useEffect(() => {
    if (brave || !signedIn || state.stage !== "done" || offer) return;
    let cancelled = false;
    fetchWithSupabaseAuth("/api/mentors/offer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mentor: mentor.key })
    }).then(async (response) => {
      const data = await response.json().catch(() => null) as { listingId?: string; price?: number } | null;
      if (!cancelled && response.ok && data?.listingId && data.price) {
        setOffer({ listingId: data.listingId, price: data.price });
        trackProductEvent("brave_offer_made", { mentor: mentor.key });
      }
    }).catch(() => undefined);
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, state.stage]);

  // Back from signing in with the guest's answer still waiting: Alina answers it now.
  useEffect(() => {
    if (!signedIn || resumed.current) return;
    resumed.current = true;
    const last = state.messages[state.messages.length - 1];
    if (last?.role === "person") void ask(state.messages);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn]);

  async function ask(messages: AlinaMessage[]) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetchWithSupabaseAuth("/api/ai/alina", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages, locale, mentor: mentor.key, flow })
      });
      const payload = await response.json().catch(() => null) as { text?: string; stage?: AlinaStage; wish?: string | null; step?: string | null; contradiction?: string | null; anchor?: string | null; mode?: string; title?: string; message?: string; actions?: string[]; code?: string; listingId?: string | null; price?: number | null } | null;
      if (payload?.code === "brave_not_purchased") {
        setPurchase(true);
        trackProductEvent("brave_paywall_shown", { mentor: mentor.key });
        return;
      }
      if (payload?.mode === "safety") {
        setSafety({ title: payload.title ?? "", message: payload.message ?? "", actions: payload.actions ?? [] });
        return;
      }
      if (!response.ok || !payload?.text) {
        setError(payload?.code === "ai_quota_exhausted"
          ? (ru ? "На сегодня мы с тобой наговорились. Давай продолжим завтра." : "We've talked a lot today. Let's continue tomorrow.")
          : (ru ? "Не получилось ответить. Попробуй ещё раз чуть позже." : "I couldn't answer. Please try again a bit later."));
        return;
      }
      setState((current) => {
        const stage = payload.stage ?? current.stage;
        if (stage !== current.stage) trackProductEvent("alina_chat_stage", { stage, mentor: mentor.key, flow });
        return {
          ...current,
          messages: [...messages, { role: "alina", text: payload.text! }],
          stage,
          wish: payload.wish ?? current.wish,
          step: payload.step ?? current.step,
          contradiction: payload.contradiction ?? current.contradiction ?? null,
          anchor: payload.anchor ?? current.anchor ?? null
        };
      });
    } catch {
      setError(ru ? "Нет связи. Попробуй ещё раз." : "No connection. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function send() {
    const text = draft.trim().slice(0, ALINA_MAX_MESSAGE);
    if (!text || busy) return;
    const messages: AlinaMessage[] = [...state.messages, { role: "person", text }];
    setDraft("");
    setState((current) => ({ ...current, messages }));
    if (personTurns(messages) === 1) trackProductEvent("alina_chat_started", { signedIn: Boolean(signedIn), mentor: mentor.key, flow });
    if (signedIn) void ask(messages);
  }

  async function saveWish() {
    if (!state.wish || busy) return;
    setBusy(true);
    try {
      const response = await fetchWithSupabaseAuth("/api/wishes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: state.wish, locale })
      }, { authRequired: true });
      if (response.ok) {
        setState((current) => ({ ...current, wishSaved: true }));
        trackProductEvent("alina_wish_saved", { mentor: mentor.key });
      } else {
        setError(ru ? "Желание не сохранилось. Попробуй ещё раз." : "The wish was not saved. Please try again.");
      }
    } catch {
      setError(ru ? "Желание не сохранилось. Попробуй ещё раз." : "The wish was not saved. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    setState({ messages: firstMessages(), stage: "now", wish: null, step: null, contradiction: null, anchor: null, wishSaved: false });
    setSafety(null);
    setPurchase(false);
    setOffer(null);
    setError(null);
  }

  const last = state.messages[state.messages.length - 1];
  const waitingForSignIn = signedIn === false && last?.role === "person";

  return (
    <section className="alina-chat" id="chat" aria-label={ru ? `Разговор: ${mentor.name.ru}` : `Talk with ${mentor.name.en}`}>
      <div className="alina-chat-log">
        {state.messages.map((message, index) => (
          <div key={index} className={`alina-bubble ${message.role}`}>
            {message.role === "alina" && (index === 0 || state.messages[index - 1].role !== "alina") ? <img alt="" src={mentor.avatarUrl} /> : null}
            <p>{message.text}</p>
          </div>
        ))}
        {busy && signedIn ? <div className="alina-bubble alina typing"><p>{mentor.typing[locale]}</p></div> : null}
        {waitingForSignIn ? (
          <div className="alina-bubble alina">
            <p>{mentor.signInNote[locale]}</p>
            <a
              className="legal-primary-action"
              href={signInHref}
              onClick={() => {
                try { window.localStorage.setItem(ALINA_RETURN_KEY, mentor.path); } catch { /* still signs in */ }
                trackProductEvent("alina_sign_in_clicked", { mentor: mentor.key });
              }}
            >
              {ru ? "Войти и продолжить" : "Sign in and continue"}
            </a>
          </div>
        ) : null}
        {purchase ? (
          <div className="alina-bubble alina">
            <p>
              {ru
                ? "«Смелые 20 минут» это платный сеанс, и я предлагаю его лично после бесплатного разбора. Давай сначала сделаем разбор, это бесплатно и займёт минут пятнадцать."
                : "“Brave 20 minutes” is a paid session that I offer personally after the free review. Let's do the review first: it's free and takes about fifteen minutes."}
            </p>
          </div>
        ) : null}
        {safety ? (
          <div className="alina-safety" role="alert">
            <strong>{safety.title}</strong>
            <p>{safety.message}</p>
            <ul>{safety.actions.map((action) => <li key={action}>{action}</li>)}</ul>
          </div>
        ) : null}
        <div ref={endRef} />
      </div>

      {offer && signedIn ? (
        <div className="alina-chat-card">
          <span>{ru ? "Личное предложение" : "Personal offer"}</span>
          <strong>{ru ? `«Смелые 20 минут» · ${offer.price} $` : `“Brave 20 minutes” · $${offer.price}`}</strong>
          <a href={`/offer/${offer.listingId}`} onClick={() => trackProductEvent("brave_offer_opened", { mentor: mentor.key })}>{ru ? "Посмотреть предложение" : "See the offer"}</a>
        </div>
      ) : null}
      {state.wish && signedIn ? (
        <div className="alina-chat-card">
          <span>{ru ? "Твоё желание" : "Your wish"}</span>
          <strong>{state.wish}</strong>
          {state.wishSaved
            ? <a href="/?view=wishes">{ru ? "Сохранено. Открыть желания" : "Saved. Open wishes"}</a>
            : <button type="button" disabled={busy} onClick={() => void saveWish()}>{ru ? "Записать в мои желания" : "Add to my wishes"}</button>}
        </div>
      ) : null}
      {state.contradiction && signedIn ? (
        <div className="alina-chat-card">
          <span>{ru ? "Что мешает" : "What gets in the way"}</span>
          <strong>{state.contradiction}</strong>
        </div>
      ) : null}
      {state.anchor && signedIn ? (
        <div className="alina-chat-card">
          <span>{ru ? "Кто я, судя по фактам" : "Who I am, by the facts"}</span>
          <strong>{state.anchor}</strong>
        </div>
      ) : null}
      {state.step && signedIn ? (
        <div className="alina-chat-card">
          <span>{brave ? (ru ? "Смелое действие на сегодня" : "Brave action for today") : (ru ? "Первый шаг на сегодня" : "First step for today")}</span>
          <strong>{state.step}</strong>
        </div>
      ) : null}

      {error ? <p className="alina-chat-error">{error}</p> : null}

      {!waitingForSignIn && !safety && !purchase ? (
        <form
          className="alina-chat-form"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <textarea
            maxLength={ALINA_MAX_MESSAGE}
            rows={2}
            value={draft}
            placeholder={ru ? "Напиши как есть…" : "Write it as it is…"}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                send();
              }
            }}
          />
          <button type="submit" disabled={busy || !draft.trim()}>{ru ? "Отправить" : "Send"}</button>
        </form>
      ) : null}
      {personTurns(state.messages) > 0 ? (
        <button className="alina-chat-restart" type="button" onClick={restart}>{ru ? "Начать разговор заново" : "Start over"}</button>
      ) : null}
    </section>
  );
}
