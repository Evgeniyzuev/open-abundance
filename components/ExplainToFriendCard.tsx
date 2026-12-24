"use client";

import { useEffect, useState } from "react";
import { MessageCircleQuestion } from "lucide-react";
import { useUserContext } from "@/components/UserProvider";
import { trackProductEvent } from "@/lib/productAnalytics";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

/** Screen tag of the answers in user_feedback: the daily analytics reads them by it. */
export const EXPLAIN_FRIEND_SCREEN = "explain_to_friend";
const STORAGE_PREFIX = "oa.explainFriend:";
/** Asked only in a person's first two weeks, while the first impression is still fresh. */
const ASK_WITHIN_MS = 14 * 86400000;

const COPY = {
  ru: {
    label: "Один вопрос · 20 секунд",
    question: "Как бы ты объяснил другу, что это за приложение?",
    hint: "Своими словами, как есть. Если пока непонятно, так и напиши: это нам очень поможет.",
    placeholder: "Это такое место, где…",
    send: "Отправить",
    skip: "Не сейчас",
    thanks: "Спасибо! По таким ответам мы делаем первый экран понятнее.",
    error: "Не получилось отправить, попробуй ещё раз."
  },
  en: {
    label: "One question · 20 seconds",
    question: "How would you explain to a friend what this app is?",
    hint: "In your own words. If it is still unclear, say so: that helps us a lot.",
    placeholder: "It's a place where…",
    send: "Send",
    skip: "Not now",
    thanks: "Thank you! Answers like yours make the first screen clearer.",
    error: "Could not send, please try again."
  }
} as const;

/**
 * Asks a newcomer, once, after «Первый шаг» is done: how would you explain OA to a friend? The answer is stored as
 * private feedback (category other, screen explain_to_friend) and feeds the first-screen A/B test.
 */
export default function ExplainToFriendCard({ ready }: { ready: boolean }) {
  const { locale, user } = useUserContext();
  const copy = COPY[locale === "ru" ? "ru" : "en"];
  const key = `${STORAGE_PREFIX}${user?.id ?? ""}`;
  const fresh = Boolean(user) && Date.now() - Date.parse(user?.created_at ?? "") < ASK_WITHIN_MS;
  const [state, setState] = useState<"hidden" | "ask" | "sending" | "done">("hidden");
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!ready || !fresh) return;
    let seen = false;
    try { seen = Boolean(window.localStorage.getItem(key)); } catch { seen = false; }
    if (!seen) {
      setState("ask");
      trackProductEvent("explain_friend_shown", {});
    }
  }, [ready, fresh, key]);

  function remember(value: string) {
    try { window.localStorage.setItem(key, value); } catch { /* private mode: the card may ask again */ }
  }

  function skip() {
    remember("skipped");
    trackProductEvent("explain_friend_skipped", {});
    setState("hidden");
  }

  async function send() {
    const message = text.trim();
    if (message.length < 3) return;
    setState("sending");
    setFailed(false);
    const response = await fetchWithSupabaseAuth("/api/feedback", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: "other", message, screen: EXPLAIN_FRIEND_SCREEN, locale })
    }, { authRequired: true }).catch(() => null);
    if (!response?.ok) {
      setFailed(true);
      setState("ask");
      return;
    }
    remember("answered");
    trackProductEvent("explain_friend_answered", { length: message.length });
    setState("done");
  }

  if (state === "hidden") return null;

  if (state === "done") {
    return (
      <section className="home-card first-step-quick" aria-live="polite">
        <p className="first-step-quick-question">{copy.thanks}</p>
      </section>
    );
  }

  return (
    <section className="home-card first-step-quick" aria-label={copy.label}>
      <span className="home-card-label"><MessageCircleQuestion size={14} aria-hidden="true" /> {copy.label}</span>
      <p className="first-step-quick-question">{copy.question}</p>
      <small>{copy.hint}</small>
      <textarea
        className="explain-friend-input"
        rows={3}
        maxLength={600}
        value={text}
        placeholder={copy.placeholder}
        onChange={(event) => setText(event.target.value)}
        disabled={state === "sending"}
      />
      {failed ? <small className="finance-error" role="alert">{copy.error}</small> : null}
      <div className="first-step-quick-options">
        <button type="button" className="challenge-primary-action" disabled={state === "sending" || text.trim().length < 3} aria-busy={state === "sending"} onClick={() => void send()}>
          {copy.send}
        </button>
        <button type="button" className="text-button" disabled={state === "sending"} onClick={skip}>{copy.skip}</button>
      </div>
    </section>
  );
}
