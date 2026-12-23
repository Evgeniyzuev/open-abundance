"use client";

import { useState } from "react";
import { Footprints } from "lucide-react";
import { LIFE_CHOICES_ANSWERED_EVENT, OPEN_LIFE_CHOICES_EVENT } from "@/components/LifeChoices";
import { useUserContext } from "@/components/UserProvider";
import { QUICK_MOTIVES, quickMotiveProof } from "@/lib/firstStepQuick";
import type { MessageKey } from "@/lib/i18n";
import { trackProductEvent } from "@/lib/productAnalytics";
import type { QuestMotive } from "@/lib/questPath";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

const COPY = {
  ru: { label: "Первый шаг · 10 секунд", question: "Зачем ты здесь? Выбери одно, задания подстроятся.", adventure: "Или пройти приключение", error: "Не получилось сохранить, попробуй ещё раз." },
  en: { label: "First step · 10 seconds", question: "Why are you here? Pick one and tasks will adjust.", adventure: "Or play the adventure", error: "Could not save, please try again." }
} as const;

/**
 * «Первый шаг» right on Path for a newcomer who has not answered it yet (growth loop GL-001): one tap saves the motive
 * and takes the reward, the same proof as the full scene in the tasks tab.
 */
export default function FirstStepQuickCard({ challengeId, onDone }: { challengeId: string; onDone: () => void }) {
  const { locale, t } = useUserContext();
  const copy = COPY[locale === "ru" ? "ru" : "en"];
  const [busy, setBusy] = useState<QuestMotive | null>(null);
  const [failed, setFailed] = useState(false);

  async function choose(motive: QuestMotive) {
    setBusy(motive);
    setFailed(false);
    const post = (url: string, body: unknown) => fetchWithSupabaseAuth(url, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, { authRequired: true }).catch(() => null);
    const saved = await post("/api/challenges/progress", quickMotiveProof(motive));
    const checked = saved?.ok ? await post("/api/challenges/check", { challengeId }) : null;
    setBusy(null);
    if (!checked?.ok) { setFailed(true); return; }
    trackProductEvent("first_step_quick_answered", { motive });
    window.dispatchEvent(new Event(LIFE_CHOICES_ANSWERED_EVENT));
    onDone();
  }

  return (
    <section className="home-card first-step-quick" aria-label={copy.label}>
      <span className="home-card-label"><Footprints size={14} aria-hidden="true" /> {copy.label}</span>
      <p className="first-step-quick-question">{copy.question}</p>
      <div className="first-step-quick-options">
        {QUICK_MOTIVES.map((motive) => (
          <button key={motive} type="button" className="secondary-button" disabled={busy !== null} aria-busy={busy === motive} onClick={() => void choose(motive)}>
            {t(`quests.firstStep.option.${motive}` as MessageKey)}
          </button>
        ))}
      </div>
      {failed ? <small className="finance-error" role="alert">{copy.error}</small> : null}
      <button type="button" className="text-button" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_LIFE_CHOICES_EVENT, { detail: { challengeId } }))}>{copy.adventure}</button>
    </section>
  );
}
