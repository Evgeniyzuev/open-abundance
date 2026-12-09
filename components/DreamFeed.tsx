"use client";

/* eslint-disable @next/next/no-img-element -- wish pictures are remote images of any host; next/image would need every host listed. */
import { ArrowLeft, ArrowRight, Bell, Heart, X } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import NovaPortrait from "@/components/NovaPortrait";
import { DREAM_GOAL, DREAM_GOAL_ROUND2, DREAM_OBSTACLES, DREAM_STORAGE, dreamDeck, dreamLevelForCore, dreamLocalDay, dreamObstacleText, dreamRound2Deck, dreamRoutePrompt, dreamSphere, dreamUi, type DreamCard, type DreamRound } from "@/lib/dreamFeed";
import { lifeQuestMotives, LIFE_STORAGE } from "@/lib/lifeChoices";
import { CHARACTER_STORAGE_KEY, characterView, parseCharacterChoice, portraitFor, type CharacterChoice } from "@/lib/novaCharacters";
import { OPEN_AI_PROMPT_EVENT } from "@/lib/noteAiClient";
import { trackProductEvent } from "@/lib/productAnalytics";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { playUiSound } from "@/lib/ui/sound";

const SWIPE_DISTANCE = 90;

type Liked = { card: DreamCard; wishId: string | null };

type Props = {
  locale: string;
  /** 1 = the first visit; 2 = the personal round on a later day (cards from round 1 data). */
  round?: 1 | 2;
  roundData?: DreamRound | null;
  firstChallengeId?: string | null;
  notifyChallengeId?: string | null;
  /** The first quest got its answer (lists reload); the overlay stays open for the reward screen. */
  onAnswered?: () => void;
  onDone: () => void;
  onClose: () => void;
};

/**
 * «Лента мечты»: a full-screen deck of beautiful wishes (lib/dreamFeed.ts). Round 1: intro → swipe 5 →
 * «Ты хочешь X, но…» → wish board with levels → +$1 Core, the path ladder and the first task. Round 2 the
 * next day: 3 more from the person's spheres → board → Nova.
 */
export default function DreamFeed({ locale, round = 1, roundData = null, firstChallengeId = null, notifyChallengeId = null, onAnswered = () => undefined, onDone, onClose }: Props) {
  const [deck] = useState<DreamCard[]>(() => (round === 2 && roundData ? dreamRound2Deck(roundData, locale) : dreamDeck(locale)));
  const goal = round === 2 ? DREAM_GOAL_ROUND2 : DREAM_GOAL;
  const [index, setIndex] = useState(-1); // -1 = the instruction card
  const [liked, setLiked] = useState<Liked[]>([]);
  const [drag, setDrag] = useState(0);
  const [leaving, setLeaving] = useState<"left" | "right" | null>(null);
  const [flying, setFlying] = useState<string | null>(null);
  const [phase, setPhase] = useState<"swipe" | "obstacle" | "board" | "reward">("swipe");
  // Round 2 keeps yesterday's «…, но» for the Nova message.
  const [obstacle, setObstacle] = useState<string | null>(round === 2 ? roundData?.obstacle ?? null : null);
  const [mainId, setMainId] = useState<string | null>(null);
  const [reward, setReward] = useState<{ claimed: boolean; core: number | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [character, setCharacter] = useState<CharacterChoice>({ key: "nova" });
  const start = useRef<{ x: number; id: number } | null>(null);

  useEffect(() => {
    try { setCharacter(parseCharacterChoice(JSON.parse(window.localStorage.getItem(CHARACTER_STORAGE_KEY) ?? "null"))); } catch { /* Nova */ }
    trackProductEvent("dream_feed_opened", { round });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening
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
        body: JSON.stringify({ title: card.title, description: card.description, category: card.category, imageUrl: card.imageUrl ?? undefined, targetAmount: card.price > 0 ? card.price : undefined, locale, visibility: "private" })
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

  // The goal, or the end of the deck, ends the swiping: round 1 asks about the obstacle, round 2 shows the board.
  useEffect(() => {
    if (phase !== "swipe" || leaving) return;
    if (liked.length >= goal || (index >= deck.length && deck.length > 0)) {
      setMainId(liked[0]?.card.id ?? null);
      setPhase(round === 1 && liked.length > 0 ? "obstacle" : "board");
      playUiSound("reward");
      trackProductEvent("dream_feed_finale", { liked: liked.length, round });
      if (round === 2) { try { window.localStorage.setItem(DREAM_STORAGE.round2, "1"); } catch { /* device only */ } }
    }
  }, [deck.length, goal, index, leaving, liked, phase, round]);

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
      if (phase !== "swipe") return;
      if (event.key === "ArrowRight") decide("right");
      if (event.key === "ArrowLeft") decide("left");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, phase]);

  // Round 1 leaves what was seen and liked on the device, so tomorrow's round 2 is personal.
  const rememberRound = useCallback((obstacleKey: string | null) => {
    if (round !== 1) return;
    const value: DreamRound = {
      day: dreamLocalDay(new Date()),
      seen: deck.slice(0, Math.max(0, index)).map((item) => item.id),
      liked: liked.map((item) => item.card.id),
      spheres: Array.from(new Set(liked.map((item) => item.card.sphere ?? dreamSphere(item.card.category)))),
      obstacle: obstacleKey
    };
    try { window.localStorage.setItem(DREAM_STORAGE.round1, JSON.stringify(value)); } catch { /* device only */ }
  }, [deck, index, liked, round]);

  function chooseObstacle(key: string | null) {
    setObstacle(key);
    rememberRound(key);
    playUiSound("action");
    trackProductEvent("dream_feed_obstacle", { obstacle: key ?? "skip" });
    setPhase("board");
  }

  async function claim() {
    const item = liked.find((entry) => entry.card.id === mainId) ?? liked[0];
    if (!item) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetchWithSupabaseAuth("/api/challenges/progress", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verificationLogic: "first_step_motive", proofKey: "motive_chosen", motives: lifeQuestMotives(item.card.sphere ?? dreamSphere(item.card.category)), note: item.card.title.slice(0, 200) })
      }, { authRequired: true });
      // An already answered first step is fine: the person still gets the board and Nova.
      if (!response.ok && response.status >= 500) throw new Error("save_failed");
      let result: { claimed: boolean; core: number | null } = { claimed: false, core: null };
      if (firstChallengeId) {
        try {
          const check = await fetchWithSupabaseAuth("/api/challenges/check", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ challengeId: firstChallengeId })
          }, { authRequired: true });
          const payload = (await check.json().catch(() => ({}))) as { completed?: boolean; rewardClaimed?: boolean; core?: { balance?: number } | null };
          result = { claimed: Boolean(check.ok && payload.completed && payload.rewardClaimed), core: typeof payload.core?.balance === "number" ? payload.core.balance : null };
        } catch { /* the reward stays on the first quest card */ }
      }
      try {
        window.localStorage.setItem(DREAM_STORAGE.done, "1");
        window.localStorage.setItem(LIFE_STORAGE.done, "1");
      } catch { /* device only */ }
      setReward(result);
      if (result.claimed) playUiSound("reward");
      trackProductEvent("dream_feed_started", { liked: liked.length, card: item.card.id, claimed: result.claimed });
      onAnswered();
      setPhase("reward");
    } catch {
      setError(dreamUi("error", locale));
    } finally {
      setSaving(false);
    }
  }

  function talkToNova() {
    const item = liked.find((entry) => entry.card.id === mainId) ?? liked[0];
    onDone();
    if (item) window.dispatchEvent(new CustomEvent(OPEN_AI_PROMPT_EVENT, { detail: { text: dreamRoutePrompt(item.card.title, liked.map((entry) => entry.card.title), locale, obstacle) } }));
  }

  function openNotifyTask() {
    trackProductEvent("dream_feed_notify_task", {});
    onDone();
    window.dispatchEvent(new CustomEvent("oa:open-tab", { detail: { main: "challenges", ...(notifyChallengeId ? { challengeId: notifyChallengeId } : {}) } }));
  }

  const view = characterView(character, locale);
  const portrait = portraitFor(character);
  const nova = (emotion: "smile" | "think" | "laugh") => (
    <>
      <div className="dream-finale-nova">
        {portrait ? <NovaPortrait set={portrait} emotion={emotion} talking={false} size="hero" /> : <Image className="dream-finale-fox" src={view.avatar} alt="" width={160} height={190} />}
      </div>
      <p className="dream-finale-label">{view.isNova ? dreamUi("novaLabel", locale) : `${dreamUi("novaLabel", locale)} · ${view.name}`}</p>
    </>
  );
  const thumb = (item: DreamCard) => (item.imageUrl ? <img src={item.imageUrl} alt="" /> : <i className="dream-emoji-thumb" style={{ background: item.gradient }}>{item.emoji}</i>);
  const levelText = (item: DreamCard) => (item.level > 0 ? `${item.cost} · ${dreamUi("levelChip", locale, { n: item.level })}` : dreamUi("openNow", locale));
  const mainItem = liked.find((entry) => entry.card.id === mainId) ?? liked[0] ?? null;

  if (phase === "obstacle" && liked[0]) {
    return (
      <div key={phase} className="dream-feed dream-finale" role="dialog" aria-modal="true">
        <button className="dream-close" type="button" aria-label={dreamUi("close", locale)} onClick={() => chooseObstacle(null)}><X size={22} /></button>
        {nova("think")}
        <h2 className="dream-finale-title">{dreamUi("obstacleSay", locale, { title: liked[0].card.title })}</h2>
        <p className="dream-finale-say">{dreamUi("obstacleHint", locale)}</p>
        <div className="dream-chips">
          {DREAM_OBSTACLES.map((item) => (
            <button key={item.key} type="button" className="dream-chip-btn" onClick={() => chooseObstacle(item.key)}>{dreamObstacleText(item.key, locale)}</button>
          ))}
          <button type="button" className="dream-chip-btn dream-chip-skip" onClick={() => chooseObstacle(null)}>{dreamUi("skip", locale)}</button>
        </div>
      </div>
    );
  }

  if (phase === "board") {
    return (
      <div key={phase} className="dream-feed dream-finale" role="dialog" aria-modal="true">
        <button className="dream-close" type="button" aria-label={dreamUi("close", locale)} onClick={round === 1 ? onClose : onDone}><X size={22} /></button>
        {nova("smile")}
        <h2 className="dream-finale-title">{liked.length ? dreamUi("boardTitle", locale) : dreamUi("empty", locale)}</h2>
        {liked.length ? <p className="dream-finale-say">{dreamUi("boardSay", locale)}</p> : null}
        <div className="dream-finale-list">
          {liked.map((item) => (
            <button key={item.card.id} type="button" className="dream-board-item" data-main={item.card.id === mainItem?.card.id} disabled={saving} onClick={() => setMainId(item.card.id)}>
              {thumb(item.card)}
              <span className="dream-board-text">
                <b>{item.card.title}</b>
                <small>{levelText(item.card)}</small>
                {item.card.level > 0 ? <em>{dreamUi("firstStep", locale, { step: item.card.step })}</em> : null}
              </span>
              {item.card.id === mainItem?.card.id ? <strong>{dreamUi("mainPick", locale)}</strong> : null}
            </button>
          ))}
        </div>
        {liked.length === 0 ? <button className="dream-start" type="button" onClick={round === 1 ? onClose : onDone}>{dreamUi("close", locale)}</button>
          : round === 1 ? <button className="dream-start" type="button" disabled={saving} onClick={() => void claim()}>{saving ? dreamUi("saving", locale) : dreamUi("claim", locale)}</button>
          : (
            <div className="dream-final-actions">
              <button className="dream-start" type="button" onClick={talkToNova}>{dreamUi("talk", locale, { title: mainItem?.card.title ?? "" })}</button>
              <button className="dream-ghost" type="button" onClick={onDone}>{dreamUi("done", locale)}</button>
            </div>
          )}
        {error ? <p className="dream-error" role="alert">{error}</p> : null}
      </div>
    );
  }

  if (phase === "reward") {
    const userLevel = dreamLevelForCore(reward?.core ?? 1);
    const ladder = [...liked].sort((a, b) => a.card.level - b.card.level);
    return (
      <div key={phase} className="dream-feed dream-finale" role="dialog" aria-modal="true">
        <button className="dream-close" type="button" aria-label={dreamUi("close", locale)} onClick={onDone}><X size={22} /></button>
        {reward?.claimed ? <div className="dream-reward-burst" aria-hidden="true">✨</div> : null}
        <h2 className="dream-finale-title dream-reward-title">{dreamUi("rewardTitle", locale)}</h2>
        <p className="dream-finale-say">{reward?.claimed ? dreamUi("rewardSay", locale) : `${dreamUi("rewardSay", locale)} ${dreamUi("rewardLater", locale)}`}</p>
        <div className="dream-ladder" aria-label={dreamUi("ladder", locale)}>
          {[...ladder].reverse().map((item) => (
            <div key={item.card.id} className="dream-ladder-row" data-open={item.card.level <= userLevel}>
              <span className="dream-ladder-level">{item.card.level > 0 ? item.card.level : "✓"}</span>
              {thumb(item.card)}
              <span>{item.card.title}</span>
            </div>
          ))}
          <div className="dream-ladder-row dream-ladder-you"><span className="dream-ladder-level">{userLevel}</span><span>{dreamUi("youHere", locale, { n: userLevel })}</span></div>
        </div>
        <div className="dream-task">
          <small>{dreamUi("taskTitle", locale)}</small>
          <button className="dream-start" type="button" onClick={openNotifyTask}><Bell size={18} /> {dreamUi("taskNotify", locale)}</button>
          <p>{dreamUi("taskNotifyHint", locale)}</p>
        </div>
        <button className="dream-ghost" type="button" onClick={talkToNova}>{dreamUi("talk", locale, { title: mainItem?.card.title ?? "" })}</button>
      </div>
    );
  }

  const round2Liked = round === 2 && roundData ? dreamDeck(locale).filter((item) => roundData.liked.includes(item.id)).slice(0, 2).map((item) => `«${item.title}»`).join(locale === "ru" ? " и " : " and ") : "";
  const card = deck && index >= 0 ? deck[index] : null;
  const next = deck && index + 1 < deck.length ? deck[index + 1] : null;
  const rotate = Math.max(-18, Math.min(18, drag / 12));
  const offset = leaving === "right" ? 600 : leaving === "left" ? -600 : drag;

  return (
    <div className="dream-feed" role="dialog" aria-modal="true">
      <div className="dream-top">
        <div className="dream-slots" aria-label={dreamUi("progress", locale, { n: liked.length })}>
          {Array.from({ length: goal }, (_, slot) => (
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
              <h2>{dreamUi(round === 2 ? "round2Title" : "introTitle", locale)}</h2>
              <p>{round === 2 ? dreamUi("round2Text", locale, { liked: round2Liked }) : dreamUi("introText", locale)}</p>
              <div className="dream-intro-hint" aria-hidden="true"><span className="dream-hand">👆</span></div>
              <span className="dream-side dream-side-left" aria-hidden="true"><ArrowLeft size={34} /><small>{dreamUi("left", locale)}</small></span>
              <span className="dream-side dream-side-right" aria-hidden="true"><ArrowRight size={34} /><small>{dreamUi("right", locale)}</small></span>
              <p className="sr-only">{`← ${dreamUi("left", locale)} · ${dreamUi("right", locale)} →`}</p>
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
                <span className="dream-chip">{card.level > 0 ? `≈ ${card.cost} · ${dreamUi("levelChip", locale, { n: card.level })}` : dreamUi("openNow", locale)}</span>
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
          <span className="dream-count">{dreamUi("progress", locale, { n: liked.length }).replace(String(DREAM_GOAL), String(goal))}</span>
          <button type="button" className="dream-btn dream-btn-like" aria-label={dreamUi("like", locale)} onClick={() => decide("right")}><Heart size={28} /></button>
        </div>
      ) : null}
    </div>
  );
}
