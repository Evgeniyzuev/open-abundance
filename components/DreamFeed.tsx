"use client";

/* eslint-disable @next/next/no-img-element -- wish pictures are remote images of any host; next/image would need every host listed. */
import { Heart, X } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import NovaPortrait from "@/components/NovaPortrait";
import { DREAM_GOAL, DREAM_STORAGE, dreamDeck, dreamRoutePrompt, dreamSphere, dreamUi, type DreamCard } from "@/lib/dreamFeed";
import { lifeQuestMotives, LIFE_STORAGE } from "@/lib/lifeChoices";
import { CHARACTER_STORAGE_KEY, characterView, parseCharacterChoice, portraitFor, type CharacterChoice } from "@/lib/novaCharacters";
import { OPEN_AI_PROMPT_EVENT } from "@/lib/noteAiClient";
import { trackProductEvent } from "@/lib/productAnalytics";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { playUiSound } from "@/lib/ui/sound";

const SWIPE_DISTANCE = 90;

type Liked = { card: DreamCard; wishId: string | null };

/**
 * «Лента мечты»: a full-screen deck of beautiful wishes on the first visit (lib/dreamFeed.ts).
 * Right = save as a private wish, left = skip. Five likes open the finale where Nova offers to start.
 */
export default function DreamFeed({ locale, onDone, onClose }: { locale: string; onDone: () => void; onClose: () => void }) {
  const [deck] = useState<DreamCard[]>(() => dreamDeck(locale));
  const [index, setIndex] = useState(-1); // -1 = the instruction card
  const [liked, setLiked] = useState<Liked[]>([]);
  const [drag, setDrag] = useState(0);
  const [leaving, setLeaving] = useState<"left" | "right" | null>(null);
  const [flying, setFlying] = useState<string | null>(null);
  const [finale, setFinale] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [character, setCharacter] = useState<CharacterChoice>({ key: "nova" });
  const start = useRef<{ x: number; id: number } | null>(null);

  useEffect(() => {
    try { setCharacter(parseCharacterChoice(JSON.parse(window.localStorage.getItem(CHARACTER_STORAGE_KEY) ?? "null"))); } catch { /* Nova */ }
    trackProductEvent("dream_feed_opened", {});
  }, []);

  // Preload the next two pictures so a swipe never shows an empty card.
  useEffect(() => {
    if (!deck) return;
    for (const card of deck.slice(index + 1, index + 3)) if (card.imageUrl) { const image = new window.Image(); image.src = card.imageUrl; }
  }, [deck, index]);

  const saveWish = useCallback(async (card: DreamCard): Promise<string | null> => {
    try {
      const response = await fetchWithSupabaseAuth("/api/wishes", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: card.title, description: card.description, category: card.category, imageUrl: card.imageUrl ?? undefined, locale, visibility: "private" })
      }, { authRequired: true });
      const payload = (await response.json().catch(() => ({}))) as { wish?: { id?: string } };
      return response.ok ? payload.wish?.id ?? null : null;
    } catch {
      return null;
    }
  }, [locale]);

  const decide = useCallback((direction: "left" | "right") => {
    if (!deck || leaving) return;
    if (index < 0) { setIndex(0); setDrag(0); playUiSound("action"); return; }
    const card = deck[index];
    if (!card) return;
    setLeaving(direction);
    if (direction === "right") {
      playUiSound("correct");
      try { navigator.vibrate?.(12); } catch { /* no vibration */ }
      setFlying(card.imageUrl);
      const entry: Liked = { card, wishId: null };
      setLiked((current) => [...current, entry]);
      void saveWish(card).then((wishId) => { entry.wishId = wishId; });
      trackProductEvent("dream_feed_like", { card: card.id });
    } else {
      trackProductEvent("dream_feed_skip", { card: card.id });
    }
    window.setTimeout(() => {
      setLeaving(null);
      setDrag(0);
      setFlying(null);
      setIndex((current) => current + 1);
    }, 280);
  }, [deck, index, leaving, saveWish]);

  // Five likes, or the end of the deck, opens the finale.
  useEffect(() => {
    if (finale || leaving) return;
    if (liked.length >= DREAM_GOAL || (deck && index >= deck.length && deck.length > 0)) {
      setFinale(true);
      playUiSound("reward");
      trackProductEvent("dream_feed_finale", { liked: liked.length });
    }
  }, [deck, finale, index, leaving, liked.length]);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (leaving) return;
    start.current = { x: event.clientX, id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!start.current || start.current.id !== event.pointerId) return;
    setDrag(event.clientX - start.current.x);
  }
  function onPointerUp() {
    if (!start.current) return;
    start.current = null;
    if (drag > SWIPE_DISTANCE) decide("right");
    else if (drag < -SWIPE_DISTANCE) decide("left");
    else setDrag(0);
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (finale) return;
      if (event.key === "ArrowRight") decide("right");
      if (event.key === "ArrowLeft") decide("left");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, finale]);

  async function begin(item: Liked) {
    setSaving(true);
    setError(null);
    try {
      const response = await fetchWithSupabaseAuth("/api/challenges/progress", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verificationLogic: "first_step_motive", proofKey: "motive_chosen", motives: lifeQuestMotives(item.card.sphere ?? dreamSphere(item.card.category)), note: item.card.title.slice(0, 200) })
      }, { authRequired: true });
      // An already answered first step is fine: the person still goes on to Nova.
      if (!response.ok && response.status >= 500) throw new Error("save_failed");
      try {
        window.localStorage.setItem(DREAM_STORAGE.done, "1");
        window.localStorage.setItem(LIFE_STORAGE.done, "1");
      } catch { /* device only */ }
      trackProductEvent("dream_feed_started", { liked: liked.length, card: item.card.id });
      onDone();
      window.dispatchEvent(new CustomEvent(OPEN_AI_PROMPT_EVENT, { detail: { text: dreamRoutePrompt(item.card.title, liked.map((entry) => entry.card.title), locale) } }));
    } catch {
      setError(dreamUi("error", locale));
    } finally {
      setSaving(false);
    }
  }

  const view = characterView(character, locale);
  const portrait = portraitFor(character);

  if (finale) {
    return (
      <div className="dream-feed dream-finale" role="dialog" aria-modal="true">
        <button className="dream-close" type="button" aria-label={dreamUi("close", locale)} onClick={onClose}><X size={22} /></button>
        <div className="dream-finale-nova">
          {portrait ? <NovaPortrait set={portrait} emotion="smile" talking={false} size="hero" /> : <Image className="dream-finale-fox" src={view.avatar} alt="" width={160} height={190} />}
        </div>
        <p className="dream-finale-label">{view.isNova ? dreamUi("novaLabel", locale) : `${dreamUi("novaLabel", locale)} · ${view.name}`}</p>
        <h2 className="dream-finale-title">{dreamUi("finaleTitle", locale)}</h2>
        <p className="dream-finale-say">{liked.length >= DREAM_GOAL ? dreamUi("finaleSay", locale) : dreamUi("finaleFew", locale, { n: liked.length })}</p>
        <div className="dream-finale-list">
          {liked.map((item) => (
            <button key={item.card.id} type="button" className="dream-finale-item" disabled={saving} onClick={() => void begin(item)}>
              {item.card.imageUrl ? <img src={item.card.imageUrl} alt="" /> : <i className="dream-emoji-thumb" style={{ background: item.card.gradient }}>{item.card.emoji}</i>}
              <span>{item.card.title}</span>
              <strong>{dreamUi("pick", locale)}</strong>
            </button>
          ))}
        </div>
        {liked.length === 0 ? <button className="dream-start" type="button" onClick={onClose}>{dreamUi("close", locale)}</button> : null}
        {error ? <p className="dream-error" role="alert">{error}</p> : null}
      </div>
    );
  }

  const card = deck && index >= 0 ? deck[index] : null;
  const next = deck && index + 1 < deck.length ? deck[index + 1] : null;
  const rotate = Math.max(-18, Math.min(18, drag / 12));
  const offset = leaving === "right" ? 600 : leaving === "left" ? -600 : drag;

  return (
    <div className="dream-feed" role="dialog" aria-modal="true">
      <div className="dream-top">
        <div className="dream-slots" aria-label={dreamUi("progress", locale, { n: liked.length })}>
          {Array.from({ length: DREAM_GOAL }, (_, slot) => (
            <span key={slot} className="dream-slot" data-on={slot < liked.length}>
              {liked[slot] ? (liked[slot].card.imageUrl ? <img src={liked[slot].card.imageUrl ?? ""} alt="" /> : <i className="dream-emoji-thumb" style={{ background: liked[slot].card.gradient }}>{liked[slot].card.emoji}</i>) : <Heart size={14} />}
            </span>
          ))}
        </div>
        <button className="dream-close" type="button" aria-label={dreamUi("close", locale)} onClick={onClose}><X size={22} /></button>
      </div>

      <div className="dream-stage">
        {next && index >= 0 ? (
          <div className="dream-card dream-card-under" aria-hidden="true" style={next.imageUrl ? undefined : { background: next.gradient }}>
            {next.imageUrl ? <img src={next.imageUrl} alt="" /> : null}
          </div>
        ) : null}
        <div
          className={`dream-card${leaving ? " dream-card-leaving" : ""}${drag === 0 && !leaving ? " dream-card-rest" : ""}`}
          style={{ transform: `translateX(${offset}px) rotate(${leaving ? (leaving === "right" ? 20 : -20) : rotate}deg)`, ...(card && !card.imageUrl && card.gradient ? { background: card.gradient } : {}) }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {index < 0 ? (
            <div className="dream-intro">
              <div className="dream-intro-hearts" aria-hidden="true"><Heart size={30} /><Heart size={22} /><Heart size={16} /></div>
              <h2>{dreamUi("introTitle", locale)}</h2>
              <p>{dreamUi("introText", locale)}</p>
              <div className="dream-intro-hint" aria-hidden="true"><span className="dream-hand">👆</span></div>
              <ul>
                <li><X size={16} /> {dreamUi("left", locale)}</li>
                <li><Heart size={16} /> {dreamUi("right", locale)}</li>
              </ul>
              <button className="dream-start" type="button" onPointerDown={(event) => event.stopPropagation()} onClick={() => decide("right")}>{dreamUi("start", locale)}</button>
            </div>
          ) : card ? (
            <>
              {card.imageUrl ? <img src={card.imageUrl} alt="" draggable={false} /> : <span className="dream-emoji" aria-hidden="true">{card.emoji}</span>}
              <div className="dream-shade" />
              <span className="dream-stamp dream-stamp-like" style={{ opacity: Math.max(0, Math.min(1, drag / SWIPE_DISTANCE)) }}>{dreamUi("like", locale)}</span>
              <span className="dream-stamp dream-stamp-nope" style={{ opacity: Math.max(0, Math.min(1, -drag / SWIPE_DISTANCE)) }}>{dreamUi("nope", locale)}</span>
              <div className="dream-text">
                <h2>{card.title}</h2>
                {card.description ? <p>{card.description}</p> : null}
                {card.cost ? <span className="dream-chip">≈ {card.cost}</span> : null}
              </div>
            </>
          ) : (
            <div className="dream-intro"><p>{dreamUi("empty", locale)}</p></div>
          )}
        </div>
        {flying ? <img className="dream-fly" src={flying} alt="" /> : null}
      </div>

      {index >= 0 && card ? (
        <div className="dream-actions">
          <button type="button" className="dream-btn dream-btn-nope" aria-label={dreamUi("nope", locale)} onClick={() => decide("left")}><X size={28} /></button>
          <span className="dream-count">{dreamUi("progress", locale, { n: liked.length })}</span>
          <button type="button" className="dream-btn dream-btn-like" aria-label={dreamUi("like", locale)} onClick={() => decide("right")}><Heart size={28} /></button>
        </div>
      ) : null}
    </div>
  );
}
