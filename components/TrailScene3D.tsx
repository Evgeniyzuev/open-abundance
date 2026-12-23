"use client";

import { Backpack, Leaf, ListChecks, Mountain, Volume2, VolumeX, Waves, X } from "lucide-react";
import { rememberTrailSound, startAmbience, trailSoundWanted, type Ambience } from "@/lib/trailAmbience";
import { useEffect, useRef, useState } from "react";
import TrailPack from "@/components/TrailPack";
import type { Look } from "@/components/trail/trailActors";
import { startTrailEngine, type TrailEngine, type TrailSelection } from "@/components/trail/trailEngine";
import { renderItemIcons } from "@/components/trail/trailItems";
import { useEdgeSwipeBack } from "@/lib/historyLayer";
import { trackProductEvent } from "@/lib/productAnalytics";
import { EMPTY_FORAGE, collectFind, emptyPack, catchFish, parseForage, pickMushroom, equipItem, itemName, loadoutOf, markSeen, parseTrailPack, planFinds, serializeTrailPack, takeOffAll, trailItem, trailPackKey, unseenCount, withRod, type TrailFind, type TrailForage, type TrailPack as PackState } from "@/lib/trailPack";
import { playUiSound } from "@/lib/ui/sound";
import { trailTraits, TRAIL_HINT_KEY, parseTrailSeen, trailFarewell, trailMoney, trailSeenKey, trailUi, type TrailStep, type TrailTextKey } from "@/lib/trailScene";
import { groveKey, farewellLadder, padTagsFor, type Ladder } from "@/lib/trailLadder";
import { coreForLevel } from "@/lib/wishPrice";
import { obstacleKey, obstacleName, parseObstacle, settleObstacle } from "@/lib/trailObstacle";
import { schedulePushTrailState } from "@/lib/trailSyncClient";
import { LIFE_STORAGE } from "@/lib/lifeChoices";
import { EMPTY_JOURNAL, creatureName, meet, parseJournal, type Journal } from "@/lib/trailJournal";
import { TEA_MS, addSupply, companionOf, heartsLeft, huntKey, lightLantern, monsterKind, parseHunt, pourTea, smallSteps, supplyFor, tameDone, tickStep, type Hunt } from "@/lib/trailHunt";

/**
 * «Тропа роста»: the person's current Core level as a floating mountain (docs/IMMERSIVE_SCENES_PLAN.md). The mountain has
 * as many steps as the level number, every step opens at its own size of the Core, and a platform lifts you to the next
 * one when the Core has grown to it; the gate at the top names the next level, and reaching it builds the mountain again.
 * The stones are the real tasks of the current step: the ones you can take are taken right here. The scene never pays:
 * stones light up only from real finished tasks, and the chests and little slimes around are ornaments (the chest of the
 * day opens the real one). After a level-up the scene first shows the mountain of the old level: the hero walks to its
 * gate, the gate opens, the hero goes in, and only then the mountain of the new level is built. Going on from the scene (to
 * Nova, a task, the Core page) does not close it: `onLeave` lets the host hide it and keep it alive (`shown` false), and
 * the system Back brings it back (lib/trailReturn.ts). The backpack (lib/trailPack.ts) is the cosmetic side of the scene:
 * things lie on the steps and wait in the little chests, the hero picks them up and puts them on or takes them in his hand.
 */
/** The sphere of the main wish from the life path (health, money, learning…); null when the person has not been through it. */
function lifeSphere(): string | null {
  try {
    const main = (JSON.parse(window.localStorage.getItem(LIFE_STORAGE.result) ?? "null") as { main?: { sphere?: unknown } } | null)?.main;
    return typeof main?.sphere === "string" ? main.sphere : null;
  } catch {
    return null;
  }
}

export default function TrailScene3D({ ladder, balance, wishTitle, lamps, doneAt, look, userId, locale, chestOpenable, shown = true, covered = false, onTake, onOpenChallenge, onOpenWishes, onOpenTasks, onOpenChest, onOpenCore, onOpenNova, onLeave, onBack, onClose }: {
  /** The mountain of the moment the scene opened; a task taken here is tracked inside the scene. */
  ladder: Ladder;
  /** The Core balance (dollars), live: the top line and the signs show how far the Core has come. */
  balance: number;
  wishTitle?: string;
  /** Days with a finished task lately: one lamp each on the trail. */
  lamps?: { lit: number; today: boolean };
  /** When the finished tasks were finished (ms): a task done after the obstacle appeared clears it. */
  doneAt?: number[];
  look: Look;
  userId: string | null;
  locale: string;
  chestOpenable: boolean;
  /** The scene is on screen. False while it waits hidden (the person is on Nova or the task list): no page lock, no Escape. */
  shown?: boolean;
  /** A sheet (the daily chest) is open over the scene: Escape closes that, not the scene. */
  covered?: boolean;
  /** Takes a task (POST /api/challenges/accept); true when it is taken. */
  onTake: (id: string) => Promise<boolean>;
  onOpenChallenge: (id: string) => void;
  /** The list of all tasks. */
  onOpenTasks: () => void;
  onOpenWishes: () => void;
  /** The daily chest: its sheet opens over the scene. */
  onOpenChest: () => void;
  onOpenCore: () => void;
  onOpenNova: () => void;
  /** The person goes on from the scene to something else (called right before the screen changes): the scene waits. */
  onLeave: () => void;
  /** A swipe from the left edge: what the system Back does (an installed iPhone app has no such gesture of its own). */
  onBack?: () => void;
  /** The scene is over (the cross, Escape, no graphics). */
  onClose: () => void;
}) {
  const mount = useRef<HTMLDivElement | null>(null);
  const engine = useRef<TrailEngine | null>(null);
  const alive = useRef(true);
  const handlers = useRef({ onClose, onOpenNova, onLeave, onOpenWishes });
  handlers.current = { onClose, onOpenNova, onLeave, onOpenWishes };
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const coveredRef = useRef(covered);
  coveredRef.current = covered;
  const edgeSwipe = useEdgeSwipeBack(() => onBack?.());
  // The host changes the React key when the mountain or its baked signs change.
  const main = ladder;
  // A level-up since the last visit: the mountain of the old level comes first (nothing to see for reduced motion).
  const [farewell] = useState<Ladder | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return null;
      const from = trailFarewell(parseTrailSeen(window.localStorage.getItem(trailSeenKey(userId))), ladder.level);
      return from === null ? null : farewellLadder(from);
    } catch {
      return null;
    }
  });
  const [phase, setPhase] = useState<"farewell" | "main">(farewell ? "farewell" : "main");
  const [flash, setFlash] = useState(false);
  const farewelling = phase === "farewell" && farewell !== null;
  const mountain = farewelling ? farewell : main;
  const { steps, brook, grove } = mountain;
  const [unrolled, setUnrolled] = useState(false);
  const finished = useRef(false);
  const swapTimer = useRef<number | null>(null);
  const [noGl, setNoGl] = useState(false);
  const [ready, setReady] = useState(false);
  const [selection, setSelection] = useState<TrailSelection>(null);
  const [tier, setTier] = useState(mountain.homeTier);
  const [overview, setOverview] = useState(false);
  const [hint, setHint] = useState(true);
  const [news, setNews] = useState<"level" | "step" | null>(null);
  const [takenIds, setTakenIds] = useState<ReadonlySet<string>>(() => new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const ui = (key: TrailTextKey, values?: Record<string, string | number>) => trailUi(key, locale, values);
  const brookName = ui((["brookMist", "brookMoss", "brookFin"] as const)[trailTraits(userId ?? "", "brook").species]);
  const have = trailMoney(balance, "down");
  const { gate } = mountain;
  const gateText = { need: trailMoney(gate.need, "up"), have, n: gate.level };
  // The level the person has reached: the farewell mountain's gate leads to it.
  const reached = main.level;

  // The backpack: what was found, what the hero holds and wears. It lives on this device; every change is written at once
  // (a find that lands while the scene closes must not be lost). What lies where on this mountain is decided once per opening.
  const [pack, setPack] = useState<PackState>(() => {
    if (typeof window === "undefined") return withRod(emptyPack());
    try { return withRod(parseTrailPack(window.localStorage.getItem(trailPackKey(userId)))); } catch { return withRod(emptyPack()); }
  });
  const packRef = useRef(pack);
  const commitPack = (next: PackState) => {
    packRef.current = next;
    setPack(next);
    try { window.localStorage.setItem(trailPackKey(userId), serializeTrailPack(next)); } catch { /* storage off */ }
    schedulePushTrailState(userId);
  };
  // The obstacle of the person on a little monster: decided once per opening and remembered on the device.
  const [obstacle] = useState(() => {
    try {
      const name = obstacleName(window.localStorage.getItem(LIFE_STORAGE.result), locale);
      const settled = settleObstacle(parseObstacle(window.localStorage.getItem(obstacleKey(userId))), name, doneAt ?? [], Date.now());
      window.localStorage.setItem(obstacleKey(userId), JSON.stringify(settled.state));
      return { label: trailUi(settled.beaten ? "obstacleGone" : "obstacleHere", locale, { name: settled.state.name }), beaten: settled.beaten, fresh: settled.fresh, name: settled.state.name };
    } catch {
      return null;
    }
  });
  // The monsters of the tasks (lib/trailHunt.ts): tamed by tasks done for real, helped by tea and a lantern. Device-only and cosmetic.
  const owner = userId ?? "";
  const [storedHunt, setHunt] = useState<Hunt>(() => {
    try { return parseHunt(window.localStorage.getItem(huntKey(owner || "guest"))); } catch { return parseHunt(null); }
  });
  const huntRef = useRef(storedHunt);
  // Tasks done for real are tamed as soon as the ladder says so (the first opening, or coming back from the task): decided while
  // drawing, so the scene that is built next already has the companion; announced in the effect below.
  const tamedQueue = useRef<Array<{ id: string; kind: string }>>([]);
  const doneList = main.steps.filter((step) => step.state === "done").map((step) => ({ id: step.id, kind: monsterKind(owner, step.id, step.tier, main.count) }));
  const tamedNow = tameDone(huntRef.current, doneList);
  if (tamedNow.fresh.length) {
    huntRef.current = tamedNow.next;
    tamedQueue.current.push(...tamedNow.fresh);
  }
  const hunt = huntRef.current;
  const doneKey = doneList.map((item) => item.id).join("|");
  const commitHunt = (next: Hunt) => {
    huntRef.current = next;
    setHunt(next);
    try { window.localStorage.setItem(huntKey(owner || "guest"), JSON.stringify(next)); } catch { /* storage off */ }
  };
  const leftOf = (step: TrailStep, h: Hunt) => heartsLeft((h.ticked[step.id] ?? []).length, h.lit.includes(step.id) ? smallSteps(step.needs, step.about, locale).length : 0);
  const [finds] = useState<TrailFind[]>(() => planFinds({ userId, level: main.level, count: main.count, pack: packRef.current, sphere: lifeSphere() ?? "general" }));
  const [packOpen, setPackOpen] = useState(false);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const [icons, setIcons] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);
  const worn = useRef("");

  // The farewell is over (the hero went in, or the person skipped it): a flash of light, then the mountain of the new level.
  const finishFarewell = (skipped: boolean) => {
    if (finished.current) return;
    finished.current = true;
    trackProductEvent("trail_farewell_done", { skipped, level: reached });
    setFlash(true);
    swapTimer.current = window.setTimeout(() => {
      setSelection(null);
      setReady(false);
      setPhase("main");
    }, 360);
  };
  const finish = useRef(finishFarewell);
  finish.current = finishFarewell;

  // The hero picked something up: it goes into the backpack, and into the hand or onto him when that place is free.
  const onFound = (find: TrailFind) => {
    const item = trailItem(find.item);
    if (!item) return;
    let next = collectFind(packRef.current, find);
    if (next[item.slot] === null) next = equipItem(next, item.key);
    commitPack(next);
    // Every find also leaves a supply: tea or a lantern (they help to begin a task and count nothing).
    const supply = supplyFor(find.id);
    commitHunt(addSupply(huntRef.current, supply));
    setToast(`${trailUi("packFound", locale, { name: itemName(item, locale) })} · ${trailUi("supplyGot", locale, { name: trailUi(supply === "tea" ? "supplyTea" : "supplyLantern", locale) })}`);
    trackProductEvent("trail_item_found", { item: item.key, kind: find.kind, level: main.level });
  };
  const foundRef = useRef(onFound);
  foundRef.current = onFound;

  useEffect(() => () => { if (swapTimer.current !== null) window.clearTimeout(swapTimer.current); }, []);

  useEffect(() => {
    const host = mount.current;
    if (!host) return;
    alive.current = true;
    try { if (window.localStorage.getItem(TRAIL_HINT_KEY)) setHint(false); } catch { /* storage off */ }
    const old = phase === "farewell" ? farewell : null;
    const shown = old ?? main;
    const shownGate = shown.gate;
    const started = startTrailEngine({
      host,
      steps: shown.steps,
      groveOpen: shown.grove ? shown.grove.state === "done" : undefined,
      brookOpen: shown.brook ? shown.brook.state === "done" : undefined,
      ready: shown.ready,
      pads: padTagsFor(shown, locale, balance),
      count: shown.count,
      homeTier: shown.homeTier,
      lamps,
      hunt: { left: Object.fromEntries(shown.steps.map((item) => [item.id, leftOf(item, huntRef.current)])), companion: companionOf(huntRef.current) },
      wishTitle: wishTitle ?? ui("beaconEmpty"),
      onBeacon: () => { handlers.current.onLeave(); handlers.current.onOpenWishes(); },
      obstacle: obstacle ?? undefined,
      current: shown.current,
      level: shown.level,
      look,
      userId,
      loadout: loadoutOf(packRef.current),
      finds: old ? [] : finds,
      onFound: (find) => foundRef.current(find),
      forage: { level: shown.level, taken: forageRef.current.taken },
      onForage: (id) => forageCb.current(id),
      onFish: () => fishCb.current(),
      onNeedRod: () => rodCb.current(),
      onMeet: (id) => meetCb.current(id),
      chestOpenable: old ? false : chestOpenable,
      gate: old
        // The gate of the old mountain starts locked and opens in front of the hero.
        ? { open: false, progress: 1, title: trailUi("gateSign", locale, { n: reached }), sub: trailUi("farewellGateSub", locale, { need: trailMoney(coreForLevel(reached), "up") }), subOpen: trailUi("gateSignOpen", locale) }
        : {
          open: shownGate.open,
          progress: shownGate.progress,
          title: trailUi("gateSign", locale, { n: shownGate.level }),
          sub: shown.top ? "" : shownGate.open ? trailUi("gateSignOpen", locale) : trailUi("gateSignNeed", locale, { have: trailMoney(balance, "down"), need: trailMoney(shownGate.need, "up") })
        },
      onSelect: setSelection,
      onTier: setTier,
      onNova: () => { handlers.current.onLeave(); handlers.current.onOpenNova(); },
      onFirstMove: () => {
        setHint(false);
        try { window.localStorage.setItem(TRAIL_HINT_KEY, "1"); } catch { /* storage off */ }
      },
      onReady: () => { setReady(true); if (!old) setFlash(false); },
      // The graphics were lost: on screen the person gets the plain card, a scene that waits hidden is simply dropped.
      onFatal: () => { if (old) finish.current(true); else if (!shownRef.current) handlers.current.onClose(); else setNoGl(true); },
      onNews: setNews,
      farewell: old ? { onDone: () => finish.current(false) } : undefined
    });
    if (!started) {
      if (old) setPhase("main");
      else setNoGl(true);
      return;
    }
    engine.current = started;
    const pr = packRef.current;
    worn.current = `${pr.hand}|${pr.top}|${pr.hat}`;
    return () => {
      alive.current = false;
      started.dispose();
      engine.current = null;
    };
    // The scene key covers all baked data. Only the farewell swaps mountains inside one mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // What the backpack says the hero holds and wears (the scene itself starts dressed already).
  useEffect(() => {
    const signature = `${pack.hand}|${pack.top}|${pack.hat}`;
    if (worn.current === signature) return;
    worn.current = signature;
    engine.current?.equip(loadoutOf(pack));
  }, [pack]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Pictures of the found things are drawn when the backpack is opened (once per thing).
  useEffect(() => {
    if (!packOpen) return;
    const missing = pack.found.filter((key) => !icons[key]);
    if (missing.length === 0) return;
    const timer = window.setTimeout(() => {
      const made = renderItemIcons(missing);
      if (Object.keys(made).length > 0) setIcons((current) => ({ ...current, ...made }));
    }, 80);
    return () => window.clearTimeout(timer);
  }, [packOpen, pack.found, icons]);

  const packOpenRef = useRef(packOpen);
  packOpenRef.current = packOpen;
  const openPack = () => {
    if (packOpenRef.current) return;
    engine.current?.leaveEncounter();
    setSelection(null);
    setOverview(false);
    setFresh(new Set(pack.found.filter((key) => !pack.seen.includes(key))));
    commitPack(markSeen(pack));
    setPackOpen(true);
    engine.current?.setDressing(true);
    trackProductEvent("trail_pack_open", { found: pack.found.length });
  };
  const [traveler, setTraveler] = useState(() => { try { return window.localStorage.getItem("oa.trail.hero") === "traveler"; } catch { return false; } });
  const toggleTraveler = () => {
    const next = !traveler;
    setTraveler(next);
    try { if (next) window.localStorage.setItem("oa.trail.hero", "traveler"); else window.localStorage.removeItem("oa.trail.hero"); } catch { /* storage off */ }
    engine.current?.setTraveler(next);
    trackProductEvent("trail_hero_look", { traveler: next });
  };
  const forageKey = `oa.trail.forage:${userId ?? "guest"}`;
  const [forage, setForage] = useState<TrailForage>(() => { try { return parseForage(window.localStorage.getItem(forageKey)); } catch { return EMPTY_FORAGE; } });
  const forageRef = useRef(forage);
  forageRef.current = forage;
  const saveForage = (next: TrailForage) => {
    forageRef.current = next;
    setForage(next);
    try { window.localStorage.setItem(forageKey, JSON.stringify(next)); } catch { /* storage off */ }
    schedulePushTrailState(userId);
  };
  const onForage = (id: string) => {
    const next = pickMushroom(forageRef.current, id);
    saveForage(next);
    setToast(trailUi("shroomFound", locale, { total: next.mushrooms }));
    trackProductEvent("trail_forage", { kind: "mushroom" });
  };
  const onFish = () => {
    const next = catchFish(forageRef.current);
    saveForage(next);
    setToast(trailUi("fishCaught", locale, { total: next.fish }));
    trackProductEvent("trail_forage", { kind: "fish" });
  };
  const journalKey = `oa.trail.journal:${userId ?? "guest"}`;
  const [journal, setJournal] = useState<Journal>(() => { try { return parseJournal(window.localStorage.getItem(journalKey)); } catch { return EMPTY_JOURNAL; } });
  const journalRef = useRef(journal);
  journalRef.current = journal;
  const onMeet = (id: string) => {
    const { next, isNew } = meet(journalRef.current, id);
    if (!isNew) return;
    journalRef.current = next;
    setJournal(next);
    try { window.localStorage.setItem(journalKey, JSON.stringify(next)); } catch { /* storage off */ }
    schedulePushTrailState(userId);
    setToast(trailUi("metNew", locale, { name: creatureName(id, locale) }));
    trackProductEvent("trail_creature_met", { id, total: next.met.length });
  };
  const meetCb = useRef(onMeet);
  meetCb.current = onMeet;
  // Tasks done for real since the last opening: their monsters are tamed (journal, a companion walks with the hero).
  useEffect(() => {
    const fresh = tamedQueue.current.splice(0);
    if (!fresh.length) return;
    commitHunt(huntRef.current);
    let met = journalRef.current;
    for (const item of fresh) met = meet(met, item.kind).next;
    if (met !== journalRef.current) {
      journalRef.current = met;
      setJournal(met);
      try { window.localStorage.setItem(journalKey, JSON.stringify(met)); } catch { /* storage off */ }
      schedulePushTrailState(userId);
    }
    const last = fresh[fresh.length - 1];
    setToast(fresh.length > 1 ? trailUi("tamedMany", locale, { n: fresh.length }) : trailUi("tamedNow", locale, { name: creatureName(last.kind, locale) }));
    trackProductEvent("trail_monster_tamed", { n: fresh.length });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneKey]);
  // The tea on the selected task: the card counts the minutes down (one tick a second, only while a cup is brewing).
  const [clock, setClock] = useState(() => Date.now());
  const selectedId = selection?.kind === "stone" ? steps[selection.index]?.id ?? null : null;
  const brewing = selectedId !== null && hunt.tea[selectedId] !== undefined && clock - hunt.tea[selectedId] < TEA_MS;
  useEffect(() => {
    if (!brewing) return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [brewing]);
  const teaAt = selectedId !== null ? hunt.tea[selectedId] : undefined;
  useEffect(() => {
    if (teaAt === undefined || clock - teaAt < TEA_MS || clock - teaAt > TEA_MS + 1500) return;
    setToast(trailUi("teaDone", locale));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock]);
  const onNeedRod = () => setToast(trailUi("needRod", locale));
  const fishCb = useRef(onFish);
  fishCb.current = onFish;
  const rodCb = useRef(onNeedRod);
  rodCb.current = onNeedRod;
  const forageCb = useRef(onForage);
  forageCb.current = onForage;
  const [soundOn, setSoundOn] = useState(false);
  const ambience = useRef<Ambience | null>(null);
  const setSound = (on: boolean, remember = true) => {
    ambience.current?.stop();
    ambience.current = on ? startAmbience() : null;
    setSoundOn(on && ambience.current !== null);
    if (remember) rememberTrailSound(on);
    trackProductEvent("trail_sound", { on });
  };
  // A remembered "on" needs one touch first: browsers keep sound silent until the person acts.
  useEffect(() => {
    if (!trailSoundWanted()) return undefined;
    const begin = () => { window.removeEventListener("pointerdown", begin); setSound(true, false); };
    window.addEventListener("pointerdown", begin, { once: true });
    return () => { window.removeEventListener("pointerdown", begin); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => { ambience.current?.stop(); ambience.current = null; }, []);
  // Waiting hidden (Nova, tasks): the brook goes quiet and comes back with the scene.
  useEffect(() => {
    if (shown) { ambience.current?.resume(); return undefined; }
    ambience.current?.pause();
    return undefined;
  }, [shown]);
  const closePack = () => {
    if (!packOpenRef.current) return;
    setPackOpen(false);
    engine.current?.setDressing(false);
  };
  const toggleItem = (key: string) => {
    const item = trailItem(key);
    if (!item) return;
    const next = equipItem(packRef.current, key);
    if (next === packRef.current) return;
    commitPack(next);
    playUiSound("action");
    trackProductEvent("trail_item_equip", { slot: item.slot, on: next[item.slot] === key });
  };

  // On screen the page behind does not scroll and Escape closes the scene (the backpack first); waiting hidden, it leaves both alone.
  useEffect(() => {
    if (!shown) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || coveredRef.current) return;
      if (packOpenRef.current) closePack();
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = previous; };
    // closePack only reads refs and the engine ref
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose, shown]);

  useEffect(() => {
    if (selection?.kind !== "decor") return;
    const timer = window.setTimeout(() => setSelection((current) => (current?.kind === "decor" ? null : current)), 4600);
    return () => window.clearTimeout(timer);
  }, [selection]);

  useEffect(() => {
    if (!news) return;
    const timer = window.setTimeout(() => setNews(null), 7000);
    return () => window.clearTimeout(timer);
  }, [news]);

  const openTask = (id: string) => {
    trackProductEvent("trail_open_task", {});
    onLeave();
    onOpenChallenge(id);
  };
  const toCurrent = () => engine.current?.goToCurrent();
  useEffect(() => {
    if (selection?.kind !== "brook" && selection?.kind !== "grove") {
      engine.current?.leaveEncounter();
      setUnrolled(false);
    } else setOverview(false);
  }, [selection]);

  useEffect(() => {
    if (!userId || !grove || !shown || !ready || farewelling || noGl) return;
    const key = groveKey(userId);
    try {
      if (selection?.kind === "grove") {
        window.localStorage.setItem(key, grove.id);
        if (grove.state !== "done") window.localStorage.setItem(key + ":return", grove.id);
      } else if (grove.state === "done" && window.localStorage.getItem(key + ":return") === grove.id) {
        window.localStorage.removeItem(key + ":return");
        engine.current?.visitGrove();
      }
    } catch { /* The quest itself still lives on the server. */ }
  }, [userId, grove, shown, ready, farewelling, noGl, selection]);

  const toggleOverview = () => {
    if (selection?.kind === "brook" || selection?.kind === "grove") {
      engine.current?.leaveEncounter();
      setSelection(null);
    }
    const next = !overview;
    setOverview(next);
    engine.current?.setOverview(next);
    trackProductEvent("trail_overview", { on: next });
  };
  const openList = () => {
    trackProductEvent("trail_open_tasks", { hidden: mountain.hidden });
    onLeave();
    onOpenTasks();
  };
  const take = async (step: TrailStep) => {
    const index = steps.findIndex(item => item.id === step.id);
    if (!step || busyId) return;
    setBusyId(step.id);
    setFailedId(null);
    trackProductEvent("trail_task_take", { kind: step.kind, level: step.level });
    let taken = false;
    try { taken = await onTake(step.id); } catch { taken = false; }
    if (!alive.current) return;
    setBusyId(null);
    if (taken) {
      setTakenIds((current) => new Set(current).add(step.id));
      if (index >= 0) engine.current?.markTaken(index);
      playUiSound("correct");
      trackProductEvent("trail_task_taken", { kind: step.kind, level: step.level });
    } else setFailedId(step.id);
  };

  const dismiss = (
    <button type="button" className="trail-scene-card-x" aria-label={ui("close")} onClick={() => setSelection(null)}><X size={16} /></button>
  );
  const step: TrailStep | null = selection?.kind === "stone" ? steps[selection.index] ?? null : null;
  const friendText = step?.friend === "bee" ? ui(step.state === "done" ? "beeWon" : "beeAsk")
    : step?.friend ? ui(step.state === "done" ? "owlWon" : step.friend === "teamOwl" ? "owlTeam" : "owlAsk") : null;
  const stoneTaken = (item: TrailStep) => item.taken || takenIds.has(item.id);
  const stoneLabel = (item: TrailStep) => {
    const part = item.state === "done" ? "Done" : item.state === "current" ? "Current" : stoneTaken(item) ? "Taken" : "Open";
    return ui(`${item.kind === "path" ? "step" : "task"}${part}` as TrailTextKey, { n: item.pathNo ?? 0 });
  };
  // The top line: the level and the step the hero stands on; under it where the person's Core stands.
  const homePad = mountain.pads[mountain.homeTier];
  const coreLine = mountain.top ? ui("coreMax", { have })
    : mountain.homeTier === mountain.count - 1 ? ui("coreLevel", { have, n: gate.level, need: trailMoney(homePad.need, "up") })
      : ui("coreNext", { have, need: trailMoney(homePad.need, "up") });
  const stepLine = tier >= mountain.count ? ui("summit") : ui("stepOf", { k: tier + 1, n: mountain.count });
  const pad = selection?.kind === "pad" ? mountain.pads[selection.tier] ?? null : null;
  const padNote = pad && selection?.kind === "pad"
    ? ui(selection.tier === mountain.count - 1 ? "padSleepGate" : "padSleepNote", { n: gate.level, need: trailMoney(pad.need, "up"), have })
    : "";
  const showToCurrent = mountain.current >= 0 || tier !== mountain.homeTier;

  return (
    <div className="trail-scene" role="dialog" aria-modal="true" aria-label={ui("title")} hidden={!shown} {...(onBack ? edgeSwipe : {})}>
      <div ref={mount} className={`trail-scene-canvas${ready ? " is-ready" : ""}`} />
      <div className="trail-scene-top">
        <div>
          <small>{farewelling ? ui("title") : <>{ui("title")} · {ui("levelOf", { n: mountain.level })}</>}</small>
          <strong>{farewelling ? ui("farewellTitle", { n: reached }) : stepLine}</strong>
          <span>{farewelling ? ui("farewellSub") : coreLine}</span>
          {!farewelling ? (
            <div className="trail-scene-pills">
              <button type="button" className={`trail-scene-pill${mountain.hidden > 0 ? " is-hot" : ""}`} onClick={openList}>
                <ListChecks size={15} />{mountain.hidden > 0 ? ui("allTasksMore", { n: mountain.hidden }) : ui("allTasks")}
              </button>
              {grove && ready && !packOpen && !noGl ? (
                <button type="button" className="trail-scene-pill is-hot" onClick={() => engine.current?.visitGrove()}>
                  <Leaf size={16} />{ui("grove")}{grove.state === "done" ? " ✓" : ""}
                </button>
              ) : null}
              {brook && ready && !packOpen && !noGl ? (
                <button type="button" className={`trail-scene-pill${brook.state === "done" ? " is-hot" : ""}`} onClick={() => engine.current?.visitBrook()}>
                  <Waves size={16} />{ui("brook")}{brook.state === "done" ? " ✓" : ""}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="trail-scene-tools">
          <button type="button" className="trail-scene-close" aria-label={ui("close")} onClick={onClose}><X size={22} /></button>
          {!noGl && !farewelling ? (
            <button type="button" className={`trail-scene-close${overview ? " is-on" : ""}`} aria-label={overview ? ui("followHero") : ui("overview")} aria-pressed={overview} onClick={toggleOverview}><Mountain size={21} /></button>
          ) : null}
          {!noGl && !farewelling ? (
            <button type="button" className={`trail-scene-close${soundOn ? " is-on" : ""}`} aria-label={soundOn ? ui("soundOff") : ui("soundOn")} aria-pressed={soundOn} onClick={() => setSound(!soundOn)}>
              {soundOn ? <Volume2 size={21} /> : <VolumeX size={21} />}
            </button>
          ) : null}
          {!noGl && !farewelling && ready ? (
            <button type="button" className={`trail-scene-close${packOpen ? " is-on" : ""}`} aria-label={ui("pack")} aria-pressed={packOpen} onClick={packOpen ? closePack : openPack}>
              <Backpack size={21} />
              {unseenCount(pack) > 0 && !packOpen ? <i className="trail-scene-badge">{unseenCount(pack)}</i> : null}
            </button>
          ) : null}
        </div>
      </div>
      {news ? (
        <button type="button" className="trail-scene-news" onClick={() => setNews(null)}>
          {news === "level" ? ui("newLevel", { n: mountain.level, count: mountain.count }) : ui("newStep")}
        </button>
      ) : null}
      {noGl ? (
        <div className="trail-scene-nogl">
          <p>{ui("noGl")}</p>
          {mountain.current >= 0 ? <button type="button" onClick={() => openTask(steps[mountain.current].id)}>{ui("open")}</button> : null}
        </div>
      ) : null}
      {toast && !farewelling ? <p className="trail-scene-toast" role="status">{toast}</p> : null}
      {packOpen && !farewelling ? (
        <TrailPack locale={locale} pack={pack} level={main.level} fresh={fresh} icons={icons} traveler={traveler} onTraveler={toggleTraveler} forage={forage} journal={journal} onToggle={toggleItem} onTakeOff={() => commitPack(takeOffAll(packRef.current))} onClose={closePack} />
      ) : null}
      <div className="trail-scene-bottom" hidden={packOpen}>
        {farewelling ? (
          <button type="button" className="trail-scene-skip" onClick={() => finishFarewell(true)}>{ui("farewellSkip")}</button>
        ) : null}
        {hint && selection && !farewelling ? <p className="trail-scene-hint trail-scene-hint--above">{ui("hint")}</p> : null}
        {selection?.kind === "grove" && grove ? (
          <div className="trail-scene-card">
            {dismiss}
            <small>{ui("brookMoss")}</small>
            {grove.state === "done" ? (
              <>
                <strong>{ui("groveWin")}</strong>
                <span>{ui("groveHome")}</span>
                <button type="button" onClick={() => engine.current?.visitGrove(true)}>{ui("groveEnter")}</button>
              </>
            ) : (
              <>
                <strong>{grove.title}</strong>
                <span>{ui(stoneTaken(grove) ? "groveWait" : "groveAsk")}</span>
                {failedId === grove.id ? <span>{ui("takeFailed")}</span> : null}
                {grove.canTake && !stoneTaken(grove) && failedId !== grove.id ? (
                  <button type="button" disabled={!!busyId} onClick={() => void take(grove)}>{busyId === grove.id ? ui("taking") : ui("take")}</button>
                ) : (
                  <button type="button" onClick={() => openTask(grove.id)}>{ui("open")}</button>
                )}
              </>
            )}
          </div>
        ) : selection?.kind === "brook" && brook ? (
          <div className="trail-scene-card">
            {dismiss}
            <small>{brookName}</small>
            {brook.state === "done" ? (
              unrolled ? (
                <>
                  <strong>{ui("brookMap")}</strong>
                  <svg viewBox="0 0 300 68" width="100%" aria-hidden="true">
                    <rect width="300" height="68" rx="14" fill="#ffefc6"/>
                    <path d="M125 0Q180 40 122 68" fill="none" stroke="#77d7e8" strokeWidth="32"/>
                    <path d="M22 44Q68 -8 149 34T273 20" fill="none" stroke="#986144" strokeWidth="3" strokeDasharray="5 6"/>
                    {[125,147,169].map((cx,i)=><ellipse key={cx} cx={cx} cy={23+i*10} rx="10" ry="6" fill="#916f5e" stroke="white" strokeWidth="2"/>)}
                    <path d="M260 12l18 18m0 -18l-18 18" stroke="#db5540" strokeWidth="5" strokeLinecap="round"/>
                    <path d="M22 12L9 38h26zM56 30L41 58h30zM225 5l-12 24h24z" fill="#409669"/>
                  </svg>
                  <span>{wishTitle ? ui("brookGoal", { title: wishTitle }) : ui("brookNext")}</span>
                  <button type="button" onClick={() => { onLeave(); onOpenWishes(); }}>{ui(wishTitle ? "brookOpen" : "brookWishes")}</button>
                </>
              ) : (
                <>
                  <strong>{ui("brookCrossed")}</strong>
                  <span>{ui("brookFriend")}</span>
                  <button type="button" onClick={() => setUnrolled(true)}>{ui("brookUnroll")}</button>
                </>
              )
            ) : (
              <>
                <strong>{brook.title}</strong>
                <span>{ui(brook.state === "ahead" ? "brookLocked" : "brookAsk")}</span>
                {failedId === brook.id ? <span>{ui("takeFailed")}</span> : null}
                {brook.state === "ahead" ? (
                  <button type="button" onClick={openList}>{ui("allTasks")}</button>
                ) : brook.canTake && !stoneTaken(brook) && failedId !== brook.id ? (
                  <button type="button" disabled={!!busyId} onClick={() => void take(brook)}>{busyId === brook.id ? ui("taking") : ui("take")}</button>
                ) : (
                  <button type="button" onClick={() => openTask(brook.id)}>{ui("open")}</button>
                )}
              </>
            )}
          </div>
        ) : step && selection?.kind === "stone" ? (
          <div className={`trail-scene-card trail-scene-card--${step.state}`}>
            {dismiss}
            <small>{stoneLabel(step)}</small>
            <strong>{step.title}</strong>
            {friendText ? <span>{friendText}</span> : null}
            {takenIds.has(step.id) ? <span>{ui("taken")}</span> : null}
            {failedId === step.id ? <span>{ui("takeFailed")}</span> : null}
            <div className="trail-scene-chips">
              {step.reward ? <em>{ui("reward", { amount: `$${step.reward}` })}</em> : null}
              {step.wallet ? <em className="wallet">{ui("walletReward", { amount: `$${step.wallet}` })}</em> : null}
            </div>
            {step.state !== "done" && step.tier === mountain.homeTier && !farewelling ? (() => {
              const lit = hunt.lit.includes(step.id);
              const small = smallSteps(step.needs, step.about, locale);
              const ticked = hunt.ticked[step.id] ?? [];
              const left = leftOf(step, hunt);
              const cup = hunt.tea[step.id];
              const minutes = cup !== undefined ? Math.max(0, TEA_MS - (clock - cup)) : 0;
              const time = `${Math.floor(minutes / 60000)}:${String(Math.floor((minutes % 60000) / 1000)).padStart(2, "0")}`;
              return (
                <div className="trail-monster">
                  <b>{ui("monsterTitle", { name: creatureName(monsterKind(owner, step.id, step.tier, mountain.count), locale) })} <span aria-hidden="true" className="trail-monster-hearts" style={{ color: "#ff4d6d" }}>{"♥".repeat(left)}<i style={{ fontStyle: "normal", color: "rgba(120,110,150,0.35)" }}>{"♥".repeat(3 - left)}</i></span></b>
                  {step.about ? <span className="trail-monster-about">{step.about.length > 150 ? `${step.about.slice(0, 149)}…` : step.about}</span> : null}
                  <span>{ui("monsterWin", { text: step.needs ? (step.needs.length > 140 ? `${step.needs.slice(0, 139)}…` : step.needs) : ui("monsterWinDefault") })}</span>
                  {lit ? (
                    <div className="trail-monster-steps">
                      <span className="trail-monster-note">{ui("lanternSteps")}</span>
                      {small.map((text, index) => (
                        <label key={index}>
                          <input type="checkbox" checked={ticked.includes(index)} onChange={() => { const next = tickStep(huntRef.current, step.id, index); commitHunt(next); engine.current?.setHearts(step.id, leftOf(step, next)); }} />
                          <span>{text}</span>
                        </label>
                      ))}
                    </div>
                  ) : null}
                  <div className="trail-monster-supplies">
                    {cup !== undefined && minutes > 0 ? <em>{ui("teaBrewing", { time })}</em> : (
                      <button type="button" disabled={hunt.supplies.tea < 1} onClick={() => { commitHunt(pourTea(huntRef.current, step.id, Date.now())); setClock(Date.now()); trackProductEvent("trail_tea", {}); }}>{ui("teaPour", { n: hunt.supplies.tea })}</button>
                    )}
                    {!lit ? (
                      <button type="button" disabled={hunt.supplies.lantern < 1} onClick={() => { commitHunt(lightLantern(huntRef.current, step.id)); trackProductEvent("trail_lantern", {}); }}>{ui("lanternLight", { n: hunt.supplies.lantern })}</button>
                    ) : null}
                  </div>
                  <span className="trail-monster-note">{ui("monsterNote")}</span>
                </div>
              );
            })() : null}
            {step.state === "current" || (step.state === "open" && stoneTaken(step)) || (step.state === "open" && failedId === step.id) ? (
              <button type="button" onClick={() => openTask(step.id)}>{ui("open")}</button>
            ) : step.state === "open" && step.canTake ? (
              <button type="button" disabled={busyId === step.id} onClick={() => void take(step)}>{busyId === step.id ? ui("taking") : ui("take")}</button>
            ) : null}
          </div>
        ) : selection?.kind === "gate" ? (
          <div className="trail-scene-card">
            {dismiss}
            <small>{mountain.top ? ui("gateSignOpen") : ui("gate", { n: gate.level })}</small>
            <span>{mountain.top ? ui("gateTop") : gate.open ? ui("gateOpenNote", gateText) : ui("gateNeed", gateText)}</span>
            {mountain.beyond > 0 ? <span>{ui("gateBeyond", { n: mountain.beyond })}</span> : null}
            {!mountain.top ? <div className="trail-scene-chips"><em>{ui("gateSignNeed", { have, need: gateText.need })}</em></div> : null}
            <button type="button" onClick={() => { trackProductEvent("trail_open_core", {}); onLeave(); onOpenCore(); }}>{ui("openCore")}</button>
            {showToCurrent ? <button type="button" className="trail-scene-card-link" onClick={toCurrent}>{ui("toCurrent")}</button> : null}
          </div>
        ) : pad ? (
          <div className="trail-scene-card">
            {dismiss}
            <small>{ui("padSleepTitle")}</small>
            <span>{padNote}</span>
            <div className="trail-scene-chips"><em>{ui("gateSignNeed", { have, need: trailMoney(pad.need, "up") })}</em></div>
            <button type="button" onClick={() => { trackProductEvent("trail_open_core", {}); onLeave(); onOpenCore(); }}>{ui("openCore")}</button>
            {showToCurrent ? <button type="button" className="trail-scene-card-link" onClick={toCurrent}>{ui("toCurrent")}</button> : null}
          </div>
        ) : selection?.kind === "chest" ? (
          <div className="trail-scene-card trail-scene-card--chest">
            {dismiss}
            <small>{ui("chestTitle")}</small>
            <span>{ui("chestNote")}</span>
            <button type="button" onClick={() => { trackProductEvent("trail_chest_open", {}); onOpenChest(); }}>{ui("chestOpen")}</button>
          </div>
        ) : selection?.kind === "decor" ? (
          <div className="trail-scene-card">
            <small>{ui("chestDecorTitle")}</small>
            <span>{ui("chestDecorNote")}</span>
          </div>
        ) : hint && !farewelling ? <p className="trail-scene-hint">{ui("hint")}</p> : null}
      </div>
      <div className={`trail-scene-flash${flash ? " is-on" : ""}`} aria-hidden="true" />
    </div>
  );
}
