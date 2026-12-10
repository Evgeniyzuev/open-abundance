"use client";

import { useEffect, useState } from "react";
import { DREAM_MAP_STORAGE, DREAM_STEP_EVENT, OPEN_DREAM_ROUND_EVENT, parseTodayStep, roundUi, type DreamTodayStep } from "@/lib/dreamRounds";
import { OPEN_AI_PROMPT_EVENT } from "@/lib/noteAiClient";
import { trackProductEvent } from "@/lib/productAnalytics";
import { playUiSound } from "@/lib/ui/sound";

/**
 * «Шаг на сегодня» chosen on the wish map: stays at the top of Tasks until it is done or replaced.
 * After «Сделал(а)!» Nova asks how it went (the person presses Send in the chat).
 */
export default function DreamStepCard({ locale }: { locale: string }) {
  const [step, setStep] = useState<DreamTodayStep | null>(null);
  const [justDone, setJustDone] = useState(false);

  useEffect(() => {
    const read = () => {
      try { setStep(parseTodayStep(window.localStorage.getItem(DREAM_MAP_STORAGE.today))); } catch { setStep(null); }
    };
    read();
    window.addEventListener(DREAM_STEP_EVENT, read);
    return () => window.removeEventListener(DREAM_STEP_EVENT, read);
  }, []);

  if (!step || (step.done && !justDone)) return null;

  function done() {
    if (!step) return;
    const value = { ...step, done: true };
    try { window.localStorage.setItem(DREAM_MAP_STORAGE.today, JSON.stringify(value)); } catch { /* device only */ }
    setStep(value);
    setJustDone(true);
    playUiSound("reward");
    trackProductEvent("dream_step_done", {});
  }

  function tell() {
    if (!step) return;
    setJustDone(false);
    const text = locale === "ru"
      ? `Я сделал(а) шаг «${step.step}» к желанию «${step.title}». Спроси, как прошло, и предложи следующий маленький шаг на завтра.`
      : `I did the step "${step.step}" towards my wish "${step.title}". Ask how it went and suggest the next small step for tomorrow.`;
    window.dispatchEvent(new CustomEvent(OPEN_AI_PROMPT_EVENT, { detail: { text } }));
  }

  const openMap = () => window.dispatchEvent(new CustomEvent(OPEN_DREAM_ROUND_EVENT, { detail: { round: 2, mapOnly: true } }));

  return (
    <section className="dream-step-card" aria-label={roundUi("stepLabel", locale)}>
      <small>{roundUi("stepLabel", locale)} · {roundUi("stepTo", locale, { title: step.title })}</small>
      {justDone ? <b>🎉 {roundUi("stepYay", locale)}</b> : <b>{step.step}</b>}
      <div className="dream-step-actions">
        {justDone
          ? <button className="challenge-primary-action" type="button" onClick={tell}>{roundUi("stepTell", locale)}</button>
          : (
            <>
              <button className="challenge-primary-action" type="button" onClick={done}>{roundUi("stepDone", locale)}</button>
              <button className="challenge-secondary-action" type="button" onClick={openMap}>{roundUi("stepOther", locale)}</button>
            </>
          )}
      </div>
    </section>
  );
}
