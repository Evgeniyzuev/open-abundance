"use client";

import { useEffect, useState } from "react";
import { dreamRoundDef, dreamRoundStatus, emptyDreamState, OPEN_DREAM_ROUND_EVENT, roundUi, type DreamState } from "@/lib/dreamRounds";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

/** The quest card of a «Карта желаний» round: open the feed, take the reward, or wait for tomorrow. */
export default function DreamRoundQuest({ round, challengeId, locale, claiming, onClaim }: { round: number; challengeId: string; locale: string; claiming: boolean; onClaim: () => void }) {
  const [state, setState] = useState<DreamState | null>(null);
  const def = dreamRoundDef(round);
  const lang = locale === "ru" ? "ru" : "en";

  useEffect(() => {
    let cancelled = false;
    const load = () => void fetchWithSupabaseAuth("/api/dreams/state", { cache: "no-store" }, { authRequired: true })
      .then((response) => (response.ok ? response.json() : emptyDreamState()))
      .then((value: DreamState) => { if (!cancelled) setState(value); })
      .catch(() => { if (!cancelled) setState(emptyDreamState()); });
    load();
    window.addEventListener("oa:life-choices-answered", load);
    return () => { cancelled = true; window.removeEventListener("oa:life-choices-answered", load); };
  }, []);

  if (!def || !state) return null;
  const status = dreamRoundStatus(state, round, new Date());
  const open = (mapOnly = false) => window.dispatchEvent(new CustomEvent(OPEN_DREAM_ROUND_EVENT, { detail: { round, challengeId, mapOnly } }));

  return (
    <div className="dream-quest">
      <small>{roundUi("roundLabel", locale, { n: round })}</small>
      <p>{def.text[lang]}</p>
      {status === "open" ? <button className="challenge-primary-action" type="button" onClick={() => open()}>{roundUi("open", locale)}</button> : null}
      {status === "claim" ? <button className="challenge-primary-action" type="button" disabled={claiming} onClick={onClaim}>{roundUi("claim", locale)}</button> : null}
      {status === "tomorrow" ? <p className="dream-quest-wait">{roundUi("tomorrow", locale)}</p> : null}
      {status === "locked" ? <p className="dream-quest-wait">{roundUi("locked", locale)}</p> : null}
      {state.wishes.length ? <button className="challenge-secondary-action" type="button" onClick={() => open(true)}>{roundUi("myMap", locale)}</button> : null}
    </div>
  );
}
