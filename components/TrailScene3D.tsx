"use client";

import { ChevronLeft, ChevronRight, ListChecks, Mountain, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Look } from "@/components/trail/trailActors";
import { startTrailEngine, type TrailEngine, type TrailSelection } from "@/components/trail/trailEngine";
import type { PadTag } from "@/components/trail/trailProps";
import { trackProductEvent } from "@/lib/productAnalytics";
import { playUiSound } from "@/lib/ui/sound";
import { MAX_LEVEL, TIER_COUNT, TRAIL_HINT_KEY, trailMoney, trailUi, type TrailStep, type TrailTextKey } from "@/lib/trailScene";
import type { Ladder } from "@/lib/trailLadder";
import { coreForLevel } from "@/lib/wishPrice";

/**
 * «Тропа роста»: the ladder of Core levels as the terraces of a floating mountain (docs/IMMERSIVE_SCENES_PLAN.md). A
 * terrace is a Core level, a platform lifts you to the next one once the Core has grown to its size, and the stones are
 * the real tasks: the ones you can take are taken right here. The scene never pays: stones light up only from real
 * finished tasks, and the chests and little slimes around are ornaments (the chest of the day opens the real one).
 */
export default function TrailScene3D({ ladder, level, balance, look, userId, locale, chestOpenable, onTake, onOpenChallenge, onOpenTasks, onOpenChest, onOpenCore, onOpenNova, onChapter, onClose }: {
  /** The mountain of the moment the scene opened; a task taken here is tracked inside the scene. */
  ladder: Ladder;
  /** The Core level and balance (dollars), live: the top line and the platform signs show how far the Core has come. */
  level: number;
  balance: number;
  look: Look;
  userId: string | null;
  locale: string;
  chestOpenable: boolean;
  /** Takes a task (POST /api/challenges/accept); true when it is taken. */
  onTake: (id: string) => Promise<boolean>;
  onOpenChallenge: (id: string) => void;
  /** The list of all tasks. */
  onOpenTasks: () => void;
  onOpenChest: () => void;
  onOpenCore: () => void;
  onOpenNova: () => void;
  /** Another chapter of the mountain (four levels each). */
  onChapter: (chapter: number) => void;
  onClose: () => void;
}) {
  const mount = useRef<HTMLDivElement | null>(null);
  const engine = useRef<TrailEngine | null>(null);
  const alive = useRef(true);
  const handlers = useRef({ onClose, onOpenNova });
  handlers.current = { onClose, onOpenNova };
  // The scene is built once per opening, from the mountain of that moment: the indices of the stones stay put.
  const [mountain] = useState(() => ladder);
  const { steps } = mountain;
  const [noGl, setNoGl] = useState(false);
  const [ready, setReady] = useState(false);
  const [selection, setSelection] = useState<TrailSelection>(null);
  const [tier, setTier] = useState(mountain.homeTier);
  const [overview, setOverview] = useState(false);
  const [hint, setHint] = useState(true);
  const [takenIds, setTakenIds] = useState<ReadonlySet<string>>(() => new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const ui = (key: TrailTextKey, values?: Record<string, string | number>) => trailUi(key, locale, values);
  const have = trailMoney(balance);
  const nextNeed = level >= MAX_LEVEL ? null : trailMoney(coreForLevel(level + 1));
  const { gate } = mountain;
  const gateText = { need: trailMoney(gate.need), have, n: gate.level };
  const chapterRange = (chapter: number) => ({ a: chapter * TIER_COUNT, b: Math.min(MAX_LEVEL - 1, chapter * TIER_COUNT + TIER_COUNT - 1) });

  useEffect(() => {
    const host = mount.current;
    if (!host) return;
    alive.current = true;
    try { if (window.localStorage.getItem(TRAIL_HINT_KEY)) setHint(false); } catch { /* storage off */ }
    const money = trailMoney(balance);
    const pads: PadTag[] = mountain.pads.map((pad, index) => ({
      ready: pad.ready,
      progress: pad.progress,
      title: trailUi("padTagLevel", locale, { n: pad.level }),
      sub: pad.ready ? trailUi("padTagReady", locale) : index === mountain.homeTier ? trailUi("gateSignNeed", locale, { have: money, need: trailMoney(pad.need) }) : trailMoney(pad.need)
    }));
    const started = startTrailEngine({
      host,
      steps,
      ready: mountain.ready,
      pads,
      homeTier: mountain.homeTier,
      focus: mountain.focus,
      current: mountain.current,
      base: mountain.base,
      level,
      look,
      userId,
      chestOpenable,
      gate: {
        open: gate.open,
        progress: gate.progress,
        title: trailUi("gateSign", locale, { n: gate.level }),
        sub: gate.open ? trailUi("gateSignOpen", locale) : trailUi("gateSignNeed", locale, { have: money, need: trailMoney(gate.need) })
      },
      onSelect: setSelection,
      onTier: setTier,
      onNova: () => { handlers.current.onClose(); handlers.current.onOpenNova(); },
      onFirstMove: () => {
        setHint(false);
        try { window.localStorage.setItem(TRAIL_HINT_KEY, "1"); } catch { /* storage off */ }
      },
      onReady: () => setReady(true),
      onFatal: () => setNoGl(true)
    });
    if (!started) {
      setNoGl(true);
      return;
    }
    engine.current = started;
    return () => {
      alive.current = false;
      started.dispose();
      engine.current = null;
    };
    // The scene is built once per opening; the mountain does not change while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = previous; };
  }, [onClose]);

  useEffect(() => {
    if (selection?.kind !== "decor") return;
    const timer = window.setTimeout(() => setSelection((current) => (current?.kind === "decor" ? null : current)), 4600);
    return () => window.clearTimeout(timer);
  }, [selection]);

  const openTask = (id: string) => {
    trackProductEvent("trail_open_task", {});
    onClose();
    onOpenChallenge(id);
  };
  const toCurrent = () => engine.current?.goToCurrent();
  const toggleOverview = () => {
    const next = !overview;
    setOverview(next);
    engine.current?.setOverview(next);
    trackProductEvent("trail_overview", { on: next });
  };
  const openList = () => {
    trackProductEvent("trail_open_tasks", { hidden: mountain.hidden });
    onClose();
    onOpenTasks();
  };
  const goChapter = (chapter: number) => {
    trackProductEvent("trail_chapter", { to: chapter });
    onChapter(chapter);
  };
  const take = async (index: number) => {
    const step = steps[index];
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
      engine.current?.markTaken(index);
      playUiSound("correct");
      trackProductEvent("trail_task_taken", { kind: step.kind, level: step.level });
    } else setFailedId(step.id);
  };

  const dismiss = (
    <button type="button" className="trail-scene-card-x" aria-label={ui("close")} onClick={() => setSelection(null)}><X size={16} /></button>
  );
  const step: TrailStep | null = selection?.kind === "stone" ? steps[selection.index] ?? null : null;
  const stoneTaken = (item: TrailStep) => item.taken || takenIds.has(item.id);
  const stoneLabel = (item: TrailStep) => {
    const part = item.state === "done" ? "Done" : item.state === "current" ? "Current" : item.state === "ahead" ? "Ahead" : stoneTaken(item) ? "Taken" : "Open";
    return ui(`${item.kind === "path" ? "step" : "task"}${part}` as TrailTextKey, { n: item.pathNo ?? 0 });
  };
  const lockNote = (item: TrailStep) => {
    if (item.lock === "level") {
      const needed = item.needLevel ?? item.level;
      return ui("lockLevel", { n: needed, need: trailMoney(coreForLevel(needed)), have });
    }
    if (item.lock === "step") return ui("lockStep", { n: item.needStep ?? 1 });
    if (item.lock === "tasks") return ui("lockTasks", { n: item.needTasks ?? 1 });
    return ui("lockOther");
  };
  const levelLabel = tier >= TIER_COUNT ? ui("summit") : ui("levelOf", { n: mountain.base + tier });
  const coreLine = nextNeed === null ? ui("coreMax", { have }) : ui("coreNext", { have, need: nextNeed });
  const range = chapterRange(mountain.chapter);
  const nextRange = chapterRange(mountain.chapter + 1);
  const pad = selection?.kind === "pad" ? mountain.pads[selection.tier] ?? null : null;
  const padNote = pad ? ui("padSleepNote", { n: pad.level, need: trailMoney(pad.need), have }) : "";

  return (
    <div className="trail-scene" role="dialog" aria-modal="true" aria-label={ui("title")}>
      <div ref={mount} className={`trail-scene-canvas${ready ? " is-ready" : ""}`} />
      <div className="trail-scene-top">
        <div>
          <small>{ui("title")} · {ui("chapter", range)}</small>
          <strong>{levelLabel}</strong>
          <span>{coreLine}</span>
          <div className="trail-scene-pills">
            {mountain.chapter > 0 ? (
              <button type="button" className="trail-scene-pill" aria-label={ui("chapterBack")} onClick={() => goChapter(mountain.chapter - 1)}><ChevronLeft size={15} />{chapterRange(mountain.chapter - 1).a}–{chapterRange(mountain.chapter - 1).b}</button>
            ) : null}
            <button type="button" className={`trail-scene-pill${mountain.hidden > 0 ? " is-hot" : ""}`} onClick={openList}>
              <ListChecks size={15} />{mountain.hidden > 0 ? ui("allTasksMore", { n: mountain.hidden }) : ui("allTasks")}
            </button>
            {mountain.chapter < mountain.maxChapter ? (
              <button type="button" className="trail-scene-pill" aria-label={ui("chapterNow")} onClick={() => goChapter(mountain.chapter + 1)}>{nextRange.a}–{nextRange.b}<ChevronRight size={15} /></button>
            ) : null}
          </div>
        </div>
        <div className="trail-scene-tools">
          <button type="button" className="trail-scene-close" aria-label={ui("close")} onClick={onClose}><X size={22} /></button>
          {!noGl ? (
            <button type="button" className={`trail-scene-close${overview ? " is-on" : ""}`} aria-label={overview ? ui("followHero") : ui("overview")} aria-pressed={overview} onClick={toggleOverview}><Mountain size={21} /></button>
          ) : null}
        </div>
      </div>
      {noGl ? (
        <div className="trail-scene-nogl">
          <p>{ui("noGl")}</p>
          {mountain.current >= 0 ? <button type="button" onClick={() => openTask(steps[mountain.current].id)}>{ui("open")}</button> : null}
        </div>
      ) : null}
      <div className="trail-scene-bottom">
        {hint && selection ? <p className="trail-scene-hint trail-scene-hint--above">{ui("hint")}</p> : null}
        {step && selection?.kind === "stone" ? (
          <div className={`trail-scene-card trail-scene-card--${step.state}`}>
            {dismiss}
            <small>{stoneLabel(step)}</small>
            <strong>{step.title}</strong>
            {step.state === "ahead" ? <span>{lockNote(step)}</span> : null}
            {takenIds.has(step.id) ? <span>{ui("taken")}</span> : null}
            {failedId === step.id ? <span>{ui("takeFailed")}</span> : null}
            <div className="trail-scene-chips">
              {step.reward ? <em>{ui("reward", { amount: `$${step.reward}` })}</em> : null}
              {step.wallet ? <em className="wallet">{ui("walletReward", { amount: `$${step.wallet}` })}</em> : null}
            </div>
            {step.state === "current" || (step.state === "open" && stoneTaken(step)) || (step.state === "ahead" && step.lock === "other") || (step.state === "open" && failedId === step.id) ? (
              <button type="button" onClick={() => openTask(step.id)}>{ui("open")}</button>
            ) : step.state === "open" && step.canTake ? (
              <button type="button" disabled={busyId === step.id} onClick={() => void take(selection.index)}>{busyId === step.id ? ui("taking") : ui("take")}</button>
            ) : null}
            {step.state === "ahead" && step.lock !== "other" ? <button type="button" className="trail-scene-card-link" onClick={openList}>{ui("allTasks")}</button> : null}
          </div>
        ) : selection?.kind === "gate" ? (
          <div className="trail-scene-card">
            {dismiss}
            {gate.open && mountain.canEnter ? (
              <>
                <small>{ui("gateSignOpen")}</small>
                <span>{ui("gateEnter", { level, a: nextRange.a, b: nextRange.b })}</span>
                <button type="button" onClick={() => goChapter(mountain.chapter + 1)}>{ui("enterChapter")}</button>
              </>
            ) : (
              <>
                <small>{ui("gate", { n: gate.level })}</small>
                <span>{gate.open ? ui("gateOpenNote", gateText) : ui("gateNeed", gateText)}</span>
                <div className="trail-scene-chips"><em>{ui("gateSignNeed", { have, need: gateText.need })}</em></div>
                <button type="button" onClick={() => { trackProductEvent("trail_open_core", {}); onClose(); onOpenCore(); }}>{ui("openCore")}</button>
                {mountain.current >= 0 ? <button type="button" className="trail-scene-card-link" onClick={toCurrent}>{ui("toCurrent")}</button> : null}
              </>
            )}
          </div>
        ) : pad ? (
          <div className="trail-scene-card">
            {dismiss}
            <small>{ui("padSleepTitle")}</small>
            <span>{padNote}</span>
            <div className="trail-scene-chips"><em>{ui("gateSignNeed", { have, need: trailMoney(pad.need) })}</em></div>
            <button type="button" onClick={() => { trackProductEvent("trail_open_core", {}); onClose(); onOpenCore(); }}>{ui("openCore")}</button>
            {mountain.current >= 0 || mountain.focus >= 0 ? <button type="button" className="trail-scene-card-link" onClick={toCurrent}>{ui("toCurrent")}</button> : null}
          </div>
        ) : selection?.kind === "chest" ? (
          <div className="trail-scene-card trail-scene-card--chest">
            {dismiss}
            <small>{ui("chestTitle")}</small>
            <span>{ui("chestNote")}</span>
            <button type="button" onClick={() => { trackProductEvent("trail_chest_open", {}); onClose(); onOpenChest(); }}>{ui("chestOpen")}</button>
          </div>
        ) : selection?.kind === "decor" ? (
          <div className="trail-scene-card">
            <small>{ui("chestDecorTitle")}</small>
            <span>{ui("chestDecorNote")}</span>
          </div>
        ) : hint ? <p className="trail-scene-hint">{ui("hint")}</p> : null}
      </div>
    </div>
  );
}
