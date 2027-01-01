"use client";

/* eslint-disable @next/next/no-img-element -- wish pictures are remote images of any host; next/image would need every host listed. */
import { ArrowLeft, ArrowRight, Bell, Heart, X } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import NovaPortrait from "@/components/NovaPortrait";
import WishMap, { type WishMapStar } from "@/components/WishMap";
import WishMapShareSheet from "@/components/WishMapShareSheet";
import { DREAM_GOAL, DREAM_OBSTACLES, DREAM_STORAGE, dreamDeck, dreamLevelForCore, dreamLocalDay, dreamObstacleText, dreamRoutePrompt, dreamSphere, dreamUi, parseDreamRound, type DreamCard, type DreamRound } from "@/lib/dreamFeed";
import { dailyDreamIdeas } from "@/lib/freeDreams";
import { freeDreamDeck, DREAM_MAP_STORAGE, DREAM_ROUND_PROOF, DREAM_STEP_EVENT, dreamRoundDef, dreamRoundDeck, dreamStepFor, dreamUnlockPrompt, emptyDreamState, roundUi, type DreamTodayStep, sphereOfCategory, type DreamAiCard, type DreamSphere, type DreamState } from "@/lib/dreamRounds";
import { lifeQuestMotives, LIFE_STORAGE } from "@/lib/lifeChoices";
import { DEFAULT_CHARACTER, CHARACTER_STORAGE_KEY, characterView, parseCharacterChoice, portraitFor, type CharacterChoice } from "@/lib/novaCharacters";
import { OPEN_AI_PROMPT_EVENT } from "@/lib/noteAiClient";
import { trackProductEvent } from "@/lib/productAnalytics";
import { wishMapYear } from "@/lib/wishMapShare";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { playUiSound } from "@/lib/ui/sound";
import { INTEREST_STORAGE, isTopic, readProfile, recordSignal } from "@/lib/interestProfile";

const SWIPE_DISTANCE = 90;

type Liked = { card: DreamCard; wishId: string | null };

type Props = {
  locale: string;
  /** 1 = the first visit (first quest); 2-5 = «Карта желаний» rounds, one a day (lib/dreamRounds.ts). */
  round?: number;
  /** Round zero is free exploration. It never writes quest progress. */
  freeUserId?: string;
  onExplore?: () => void;
  /** Only the wish map, without swiping. */
  mapOnly?: boolean;
  initialState?: DreamState;
  mapStatus?: "open" | "claim" | "tomorrow" | "locked" | "done";
  challengeId?: string | null;
  /** Wishes the level has just reached: the map opens with them glowing (lib/dreamRounds.ts newUnlocks). */
  unlockIds?: string[];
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
export default function DreamFeed({ locale, round = 1, freeUserId, onExplore, mapOnly = false, initialState, mapStatus, unlockIds = [], challengeId = null, notifyChallengeId = null, onAnswered = () => undefined, onDone, onClose }: Props) {
  const free = round === 0;
  const recent = useRef<string[]>([]);
  const freePosition = useRef(0);
  const reshuffled = useRef(false);
  const def = round > 1 ? dreamRoundDef(round) : null;
  const [deck, setDeck] = useState<DreamCard[]>(() => (round === 1 && !mapOnly ? dreamDeck(locale) : []));
  // Only the introductory quest stops after five likes.
  const goal = def || free ? Number.POSITIVE_INFINITY : DREAM_GOAL;
  const [finished, setFinished] = useState(false);
  const [server, setServer] = useState<DreamState>(emptyDreamState);
  const [say, setSay] = useState("");
  const [stepChosen, setStepChosen] = useState(false);
  const [shareStars, setShareStars] = useState<WishMapStar[] | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [index, setIndex] = useState(-1); // -1 = the instruction card
  const [liked, setLiked] = useState<Liked[]>([]);
  const [drag, setDrag] = useState(0);
  const [leaving, setLeaving] = useState<"left" | "right" | null>(null);
  const [flying, setFlying] = useState<string | null>(null);
  const [phase, setPhase] = useState<"loading" | "swipe" | "obstacle" | "board" | "reward" | "map">(round === 1 && !mapOnly ? "swipe" : "loading");
  const [obstacle, setObstacle] = useState<string | null>(null);
  const [mainId, setMainId] = useState<string | null>(null);
  const [reward, setReward] = useState<{ claimed: boolean; core: number | null } | null>(null);
  const proofRecorded = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [character, setCharacter] = useState<CharacterChoice>(DEFAULT_CHARACTER);
  const start = useRef<{ x: number; id: number } | null>(null);

  useEffect(() => {
    try { const raw = window.localStorage.getItem(CHARACTER_STORAGE_KEY); if (raw) setCharacter(parseCharacterChoice(JSON.parse(raw))); } catch { /* Nova */ }
    trackProductEvent("dream_feed_opened", { round });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening
  }, []);

  // Rounds 2-5 and the map: what the server keeps (wishes, seen cards), then a few personal cards from Nova.
  useEffect(() => {
    if (round === 1 && !mapOnly) return;
    let cancelled = false;
    void (async () => {
      let state = initialState ?? emptyDreamState();
      if (!initialState) {
        try {
          const response = await fetchWithSupabaseAuth("/api/dreams/state", { cache: "no-store" }, { authRequired: true });
          if (response.ok) state = { ...state, ...((await response.json()) as DreamState) };
        } catch { /* an empty map */ }
      }
      // Round 1 finished before the server kept its cards: take what this device remembers.
      if (!free) {
        try {
          const local = parseDreamRound(window.localStorage.getItem(DREAM_STORAGE.round1));
          if (local) state = { ...state, seen: Array.from(new Set([...state.seen, ...local.seen])), obstacle: state.obstacle ?? local.obstacle };
        } catch { /* server data only */ }
      }
      if (cancelled) return;
      setServer(state);
      setLoaded(true);
      setObstacle(state.obstacle);
      if (mapOnly || (free ? !freeUserId : !def)) { setPhase("map"); return; }
      const loadIdeas = async (): Promise<{ say?: string; cards?: DreamAiCard[] } | null> => {
        const response = await fetchWithSupabaseAuth("/api/dreams/personal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ round: free ? "free" : round, locale, obstacle: state.obstacle, wishes: state.wishes.slice(-15).map((wish) => ({ title: wish.title, category: wish.category, price: wish.price })) })
        }, { authRequired: true });
        return response.ok ? response.json() : null;
      };
      if (free && freeUserId) {
        try {
          const saved = JSON.parse(localStorage.getItem(`oa.freeRecent.${freeUserId}`) ?? "[]");
          if (Array.isArray(saved)) recent.current = saved.slice(-60);
        } catch { /* Start with a new shuffle. */ }
        // Start immediately. Keep the current card and the next one stable while Nova works.
        const catalog = freeDreamDeck(state, locale, [], recent.current);
        setDeck(catalog);
        if (catalog.length) setPhase("swipe");
        else if (!state.wishes.length) setPhase("board");
        if (state.wishes.length) {
          const ideas = await dailyDreamIdeas(freeUserId, locale, loadIdeas);
          if (!cancelled && ideas.length && !reshuffled.current) {
            const mixed = freeDreamDeck(state, locale, ideas, recent.current);
            setDeck((current) => {
              const prefix = current.slice(0, freePosition.current + 2);
              const keep = new Set(prefix.map((card) => card.id));
              return [...prefix, ...mixed.filter((card) => !keep.has(card.id))];
            });
            if (!catalog.length) setPhase(mixed.length ? "swipe" : "board");
          } else if (!cancelled && !catalog.length) setPhase("board");
        }
        return;
      }
      const payload = await loadIdeas().catch(() => null);
      if (cancelled) return;
      if (payload?.say) setSay(payload.say);
      const cards = dreamRoundDeck(round, state, locale, Array.isArray(payload?.cards) ? payload.cards : []);
      setDeck(cards);
      setPhase(cards.length ? "swipe" : "board");
    })();
    return () => { cancelled = true; };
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

  const decide = useCallback(async (direction: "left" | "right") => {
    if (!deck || leaving || saving) return;
    if (index < 0) { setIndex(0); setDrag(0); playUiSound("action"); return; }
    const card = deck[index];
    if (!card) return;
    let savedId: string | null = null;
    if (free && freeUserId) {
      setError(null);
      if (direction === "right") {
        setSaving(true);
        savedId = await saveWish(card);
        setSaving(false);
        if (!savedId) {
          setDrag(0);
          setError(roundUi("saveFailed", locale));
          return;
        }
      }
      recent.current = [...recent.current.filter((id) => id !== card.id), card.id].slice(-60);
      try { localStorage.setItem(`oa.freeRecent.${freeUserId}`, JSON.stringify(recent.current)); } catch { /* Session only. */ }
    }
    setLeaving(direction);
    // A swipe is a choice of content, so it teaches the feed what interests the person (lib/interestProfile.ts).
    if (isTopic(card.sphere)) {
      try { localStorage.setItem(INTEREST_STORAGE, JSON.stringify(recordSignal(recordSignal(readProfile(localStorage.getItem(INTEREST_STORAGE)), card.sphere, "view"), card.sphere, direction === "right" ? "want" : "notMine"))); } catch { /* device only */ }
    }
    if (direction === "right") {
      playUiSound("correct");
      try { navigator.vibrate?.(12); } catch { /* no vibration */ }
      setFlying(card.imageUrl);
      const entry: Liked = { card, wishId: savedId };
      setLiked((current) => [...current, entry]);
      if (!free) void saveWish(card).then((wishId) => { entry.wishId = wishId; });
      try {
        const steps = JSON.parse(window.localStorage.getItem(DREAM_MAP_STORAGE.steps) ?? "{}") as Record<string, string>;
        steps[card.title.trim().toLowerCase()] = card.step;
        window.localStorage.setItem(DREAM_MAP_STORAGE.steps, JSON.stringify(Object.fromEntries(Object.entries(steps).slice(-150))));
      } catch { /* device only */ }
      trackProductEvent("dream_feed_like", { card: card.id });
    } else {
      trackProductEvent("dream_feed_skip", { card: card.id });
    }
    window.setTimeout(() => {
      setLeaving(null);
      setDrag(0);
      setFlying(null);
      if (free) freePosition.current = index + 1;
      setIndex((current) => current + 1);
    }, 280);
  }, [deck, free, freeUserId, index, leaving, locale, saveWish, saving]);

  // The goal, or the end of the deck, ends the swiping: round 1 asks about the obstacle, round 2 shows the board.
  useEffect(() => {
    if (phase !== "swipe" || leaving) return;
    if (finished || liked.length >= goal || (index >= deck.length && deck.length > 0)) {
      setMainId(liked[0]?.card.id ?? null);
      setPhase(round === 1 && liked.length > 0 ? "obstacle" : "board");
      if (round !== 0) playUiSound("reward");
      trackProductEvent("dream_feed_finale", { liked: liked.length, round });
      if (round > 1) { try { window.localStorage.setItem(DREAM_STORAGE.round2, "1"); } catch { /* device only */ } }
    }
  }, [deck.length, finished, goal, index, leaving, liked, phase, round]);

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
      if (!proofRecorded.current) {
        const response = await fetchWithSupabaseAuth("/api/challenges/progress", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ verificationLogic: "first_step_motive", proofKey: "motive_chosen", motives: lifeQuestMotives(item.card.sphere ?? dreamSphere(item.card.category)), note: item.card.title.slice(0, 200), dream: { seen: deck.slice(0, Math.max(0, Math.min(index, deck.length))).map((item) => item.id), obstacle } })
        }, { authRequired: true });
        if (!response.ok || !(await response.json()).recorded) throw new Error("save_failed");
        proofRecorded.current = true;
      }
      const result = await claimQuest(challengeId);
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

  /** Asks the server to check the quest and pay its reward; nothing is paid on the client. */
  async function claimQuest(id: string | null): Promise<{ claimed: boolean; core: number | null }> {
    if (!id) return { claimed: false, core: null };
    try {
      const check = await fetchWithSupabaseAuth("/api/challenges/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: id })
      }, { authRequired: true });
      const payload = (await check.json().catch(() => ({}))) as { completed?: boolean; rewardClaimed?: boolean; core?: { balance?: number } | null };
      if (!check.ok || !payload.completed) throw new Error("check_failed");
      return { claimed: Boolean(payload.rewardClaimed), core: typeof payload.core?.balance === "number" ? payload.core.balance : null };
    } catch (reason) {
      if (initialState || def) throw reason;
      return { claimed: false, core: null };
    }
  }

  // Rounds 2-5: the round's proof with the cards it showed, then the reward and the map.
  async function claimRound() {
    if (!def) return;
    setSaving(true);
    setError(null);
    try {
      if (!proofRecorded.current) {
        const response = await fetchWithSupabaseAuth("/api/challenges/progress", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ verificationLogic: def.logic, proofKey: DREAM_ROUND_PROOF, dream: { seen: deck.slice(0, Math.max(0, Math.min(index, deck.length))).map((item) => item.id), obstacle } })
        }, { authRequired: true });
        if (!response.ok || !(await response.json()).recorded) throw new Error("save_failed");
        proofRecorded.current = true;
      }
      const id = challengeId ?? server.challengeIds[String(round)];
      if (!id) throw new Error("missing_challenge");
      const result = await claimQuest(id);
      setReward(result);
      if (result.claimed) playUiSound("reward");
      trackProductEvent("dream_round_done", { round, liked: liked.length, claimed: result.claimed });
      onAnswered();
      setPhase("map");
    } catch {
      setError(dreamUi("error", locale));
    } finally {
      setSaving(false);
    }
  }

  async function collectPendingReward() {
    if (!challengeId || saving) return;
    setSaving(true);
    setError(null);
    try {
      const result = await claimQuest(challengeId);
      setReward(result);
      if (result.claimed) playUiSound("reward");
      onAnswered();
    } catch {
      setError(dreamUi("error", locale));
    } finally {
      setSaving(false);
    }
  }

  function stepFor(star: WishMapStar): string {
    let remembered: Record<string, string> = {};
    try { remembered = JSON.parse(window.localStorage.getItem(DREAM_MAP_STORAGE.steps) ?? "{}") as Record<string, string>; } catch { /* none */ }
    return dreamStepFor(star.title, locale, remembered);
  }

  /** «Сделаю сегодня»: the step becomes today's small task in Tasks (device only, no reward). */
  function chooseStep(star: WishMapStar, step: string) {
    const value: DreamTodayStep = { wishId: star.id, title: star.title, step, day: dreamLocalDay(new Date()), done: false };
    try { window.localStorage.setItem(DREAM_MAP_STORAGE.today, JSON.stringify(value)); } catch { /* device only */ }
    window.dispatchEvent(new CustomEvent(DREAM_STEP_EVENT));
    playUiSound("action");
    trackProductEvent("dream_step_chosen", { level: star.level });
    setStepChosen(true);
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

  function continueExploring() {
    const saved = new Set(liked.map((entry) => entry.card.id));
    const remaining = deck.slice(index);
    const skipped = deck.slice(0, index).filter((card) => !saved.has(card.id));
    const nextDeck = [...remaining, ...skipped];
    if (!nextDeck.length) { setPhase("map"); return; }
    reshuffled.current = true;
    freePosition.current = 0;
    setDeck(nextDeck);
    setFinished(false);
    setIndex(0);
    setPhase("swipe");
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
  const likedStars: WishMapStar[] = liked.map((item) => ({ id: item.card.id, title: item.card.title, sphere: (item.card.sphere ?? "experience") as DreamSphere, level: item.card.level, price: item.card.price, fresh: true }));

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
      <div key={phase} className="dream-feed dream-finale dream-board" role="dialog" aria-modal="true">
        <button className="dream-close" type="button" aria-label={dreamUi("close", locale)} onClick={round === 1 ? onClose : onDone}><X size={22} /></button>
        <div className="dream-board-host">{nova("smile")}</div>
        <small className="dream-board-round">{free ? roundUi(liked.length ? "saved" : "free", locale) : roundUi("roundLabel", locale, { n: round })}</small>
        <h2 className="dream-finale-title">{liked.length ? dreamUi("boardTitle", locale) : dreamUi("empty", locale)}</h2>
        {liked.length ? <p className="dream-finale-say">{dreamUi("boardSay", locale)}</p> : null}
        <div className="dream-finale-list">
          {liked.map((item) => (
            <button key={item.card.id} type="button" className="dream-board-item" aria-pressed={item.card.id === mainItem?.card.id} disabled={saving} onClick={() => setMainId(item.card.id)}>
              {thumb(item.card)}
              <span className="dream-board-text">
                <b>{item.card.title}</b>
                <small>{levelText(item.card)}</small>
                {item.card.id === mainItem?.card.id && item.card.step ? <em>{dreamUi("firstStep", locale, { step: item.card.step })}</em> : null}
              </span>
            </button>
          ))}
        </div>
        <div className="dream-board-actions">
          {free ? (
            <>
              {deck.some((card) => !liked.some((item) => item.card.id === card.id)) ? <button type="button" className="dream-start" onClick={continueExploring}>{roundUi("more", locale)}</button> : null}
              <button type="button" className="dream-ghost" onClick={() => setPhase("map")}>{roundUi("myMap", locale)}</button>
            </>
          ) : liked.length === 0 ? <button className="dream-start" type="button" onClick={round === 1 ? onClose : onDone}>{dreamUi("close", locale)}</button>
            : round === 1 ? <button className="dream-start" type="button" disabled={saving} onClick={() => void claim()}>{saving ? dreamUi("saving", locale) : dreamUi("claim", locale)}</button>
            : <button className="dream-start" type="button" disabled={saving} onClick={() => void claimRound()}>{saving ? dreamUi("saving", locale) : roundUi("claimRound", locale)}</button>}
          {error ? <p className="dream-error" role="alert">{error}</p> : null}
        </div>
      </div>
    );
  }

  if (phase === "reward") {
    const userLevel = dreamLevelForCore(reward?.core ?? 1);
    return (
      <div key={phase} className="dream-feed dream-finale" role="dialog" aria-modal="true">
        <button className="dream-close" type="button" aria-label={dreamUi("close", locale)} onClick={onDone}><X size={22} /></button>
        {reward?.claimed ? <div className="dream-reward-burst" aria-hidden="true">✨</div> : null}
        <h2 className="dream-finale-title dream-reward-title">{dreamUi("rewardTitle", locale)}</h2>
        <p className="dream-finale-say">{reward?.claimed ? dreamUi("rewardSay", locale) : `${dreamUi("rewardSay", locale)} ${dreamUi("rewardLater", locale)}`}</p>
        <h3 className="dream-map-title">{roundUi("map", locale)}</h3>
        <WishMap stars={likedStars} userLevel={userLevel} locale={locale} stepFor={stepFor} onStep={chooseStep} />
        {stepChosen ? <p className="dream-map-say"><b>{roundUi("stepChosen", locale)}</b></p> : null}
        <p className="dream-map-say">{roundUi("mapSay", locale)}</p>
        {likedStars.length ? <button className="dream-start dream-share-trophy" type="button" onClick={() => setShareStars(likedStars)}>🏆 {roundUi("shareMap", locale, { year: wishMapYear(new Date()) })}</button> : null}
        {shareStars ? <WishMapShareSheet stars={shareStars} userLevel={userLevel} locale={locale} onClose={() => setShareStars(null)} /> : null}
        <div className="dream-task">
          <small>{dreamUi("taskTitle", locale)}</small>
          <button className="dream-start" type="button" onClick={openNotifyTask}><Bell size={18} /> {dreamUi("taskNotify", locale)}</button>
          <p>{dreamUi("taskNotifyHint", locale)}</p>
        </div>
        <button className="dream-ghost" type="button" onClick={talkToNova}>{dreamUi("talk", locale, { title: mainItem?.card.title ?? "" })}</button>
      </div>
    );
  }

  if (phase === "loading") {
    return (
      <div className="dream-feed dream-finale" role="dialog" aria-modal="true">
        <button className="dream-close" type="button" aria-label={dreamUi("close", locale)} onClick={onDone}><X size={22} /></button>
        {nova("think")}
        <p className="dream-finale-say">{mapOnly ? roundUi("map", locale) : roundUi("thinking", locale)}</p>
      </div>
    );
  }

  if (phase === "map") {
    const userLevel = reward?.core != null ? dreamLevelForCore(reward.core) : loaded ? server.level : dreamLevelForCore(1);
    const unlocked = server.wishes.filter((wish) => unlockIds.includes(wish.id));
    const known = new Set(liked.map((item) => item.card.title.trim().toLowerCase()));
    const stars: WishMapStar[] = [
      ...server.wishes.filter((wish) => !known.has(wish.title.trim().toLowerCase())).map((wish) => ({ id: wish.id, title: wish.title, sphere: sphereOfCategory(wish.category), level: wish.level, price: wish.price })),
      ...likedStars
    ];
    const nextDef = dreamRoundDef(round + 1);
    return (
      <div key={phase} className="dream-feed dream-finale" role="dialog" aria-modal="true">
        <button className="dream-close" type="button" aria-label={dreamUi("close", locale)} onClick={onDone}><X size={22} /></button>
        {reward?.claimed ? <><div className="dream-reward-burst" aria-hidden="true">✨</div><h2 className="dream-finale-title dream-reward-title">{roundUi("rewardRound", locale)}</h2></> : null}
        {unlocked[0] ? (
          <>
            <div className="dream-reward-burst" aria-hidden="true">🌟</div>
            <h2 className="dream-finale-title dream-reward-title">{roundUi("unlockTitle", locale)}</h2>
            <p className="dream-finale-say">{roundUi("unlockSay", locale, { title: unlocked.map((wish) => wish.title).join("», «") })}</p>
            <button className="dream-start" type="button" onClick={() => { onDone(); window.dispatchEvent(new CustomEvent(OPEN_AI_PROMPT_EVENT, { detail: { text: dreamUnlockPrompt(unlocked[0].title, unlocked[0].price, server.level, locale) } })); }}>{roundUi("unlockAsk", locale, { title: unlocked[0].title })}</button>
          </>
        ) : null}
        <h3 className="dream-map-title">{roundUi(mapOnly ? "myMap" : "map", locale)}</h3>
        {mapStatus === "claim" && !reward ? (
          <button type="button" className="dream-start" disabled={saving} onClick={() => void collectPendingReward()}>
            {saving ? dreamUi("saving", locale) : roundUi("claim", locale)}
          </button>
        ) : null}
        {error ? <p className="dream-error" role="alert">{error}</p> : null}
        {mapStatus === "tomorrow" && def ? <p className="dream-map-say">{roundUi("nextTomorrow", locale, { n: round, title: def.title[locale === "ru" ? "ru" : "en"] })}</p> : null}
        {mapStatus === "done" || mapStatus === "locked" ? <p className="dream-map-say">{roundUi(mapStatus === "done" ? "seriesDone" : "locked", locale)}</p> : null}
        <WishMap stars={stars} userLevel={userLevel} locale={locale} burst={unlockIds} stepFor={stepFor} onStep={chooseStep} />
        {stepChosen ? <p className="dream-map-say"><b>{roundUi("stepChosen", locale)}</b></p> : null}
        <p className="dream-map-say">{roundUi("mapSay", locale)}</p>
        {stars.length ? <button className="dream-start dream-share-trophy" type="button" onClick={() => setShareStars(stars)}>🏆 {roundUi("shareMap", locale, { year: wishMapYear(new Date()) })}</button> : null}
        {shareStars ? <WishMapShareSheet stars={shareStars} userLevel={userLevel} locale={locale} onClose={() => setShareStars(null)} /> : null}
        {!mapOnly && !free ? <p className="dream-finale-say"><b>{nextDef ? roundUi("nextTomorrow", locale, { n: nextDef.round, title: nextDef.title[locale === "ru" ? "ru" : "en"] }) : roundUi("seriesDone", locale)}</b></p> : null}
        <div className="dream-final-actions">
          {free && index < deck.length ? <button className="dream-ghost" type="button" onClick={() => { setFinished(false); setPhase("swipe"); }}>{roundUi("more", locale)}</button> : null}
          {onExplore ? <button className="dream-ghost" type="button" onClick={onExplore}>{roundUi("free", locale)}</button> : null}
          {mainItem ? <button className="dream-start" type="button" onClick={talkToNova}>{dreamUi("talk", locale, { title: mainItem.card.title })}</button> : null}
          <button className={mainItem ? "dream-ghost" : "dream-start"} type="button" onClick={onDone}>{dreamUi("done", locale)}</button>
        </div>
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
        {def || free ? (
          <div className="dream-run">
            <div className="dream-run-bar"><i style={{ width: `${deck.length ? Math.min(100, (Math.max(0, index) / deck.length) * 100) : 0}%` }} /></div>
            <div className="dream-run-liked">
              {liked.slice(-4).map((item) => (item.card.imageUrl ? <img key={item.card.id} src={item.card.imageUrl} alt="" /> : <i key={item.card.id} className="dream-emoji-thumb" style={{ background: item.card.gradient }}>{item.card.emoji}</i>))}
              {free && !liked.length ? <button type="button" className="dream-run-done" disabled={saving || Boolean(leaving)} onClick={() => setPhase("map")}>{roundUi("myMap", locale)}</button> : null}
              {liked.length ? <button type="button" className="dream-run-done" disabled={saving || Boolean(leaving)} onClick={() => setFinished(true)}>{roundUi("finish", locale, { n: liked.length })}</button> : null}
            </div>
          </div>
        ) : (
        <div className="dream-slots" aria-label={dreamUi("progress", locale, { n: liked.length })}>
          {Array.from({ length: goal }, (_, slot) => (
            <span key={slot} className="dream-slot" data-on={slot < liked.length}>
              {liked[slot] ? (liked[slot].card.imageUrl ? <img src={liked[slot].card.imageUrl ?? ""} alt="" /> : <i className="dream-emoji-thumb" style={{ background: liked[slot].card.gradient }}>{liked[slot].card.emoji}</i>) : <Heart size={14} />}
            </span>
          ))}
        </div>
        )}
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
              {def ? <small className="dream-intro-round">{roundUi("roundLabel", locale, { n: round })}</small> : null}
              <h2>{free ? roundUi("free", locale) : def ? def.title[locale === "ru" ? "ru" : "en"] : dreamUi("introTitle", locale)}</h2>
              <p>{free ? roundUi("freeHint", locale) : def ? say || def.text[locale === "ru" ? "ru" : "en"] : dreamUi("introText", locale)}</p>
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

      {free && error ? <p role="alert" className="dream-error">{error}</p> : null}
      {index >= 0 && card ? (
        <div className="dream-actions">
          <button type="button" disabled={saving} className="dream-btn dream-btn-nope" aria-label={dreamUi("nope", locale)} onClick={() => decide("left")}><X size={28} /></button>
          <span className="dream-count">{saving ? dreamUi("saving", locale) : def || free ? roundUi("cardOf", locale, { i: Math.min(index + 1, deck.length), n: deck.length }) : dreamUi("progress", locale, { n: liked.length })}</span>
          <button type="button" disabled={saving} className="dream-btn dream-btn-like" aria-label={dreamUi("like", locale)} onClick={() => decide("right")}><Heart size={28} /></button>
        </div>
      ) : null}
    </div>
  );
}
