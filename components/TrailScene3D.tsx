"use client";

import { Mountain, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Look } from "@/components/trail/trailActors";
import { startTrailEngine, type TrailEngine, type TrailSelection } from "@/components/trail/trailEngine";
import { trackProductEvent } from "@/lib/productAnalytics";
import { TRAIL_HINT_KEY, gateState, trailMoney, trailTierCount, trailUi, type TrailStep } from "@/lib/trailScene";

/**
 * «Тропа роста»: the quest path as terraces of a floating mountain (docs/IMMERSIVE_SCENES_PLAN.md). Every three steps are
 * one terrace with glowing stones; walk freely on a terrace, and a platform lifts you to the next one once the steps of
 * the terrace are really done. The scene never pays: stones and platforms light up only from real completed quests, and
 * the chests and little slimes around are ornaments (the chest of the day opens the real one).
 */
export default function TrailScene3D({ steps, level, balance, look, userId, locale, chestOpenable, onOpenChallenge, onOpenChest, onOpenCore, onOpenNova, onClose }: {
  steps: TrailStep[];
  level: number;
  /** Core balance in dollars: the gate shows how far it has come toward the next level. */
  balance: number;
  look: Look;
  userId: string | null;
  locale: string;
  chestOpenable: boolean;
  onOpenChallenge: (id: string) => void;
  onOpenChest: () => void;
  onOpenCore: () => void;
  onOpenNova: () => void;
  onClose: () => void;
}) {
  const mount = useRef<HTMLDivElement | null>(null);
  const engine = useRef<TrailEngine | null>(null);
  const handlers = useRef({ onClose, onOpenNova });
  handlers.current = { onClose, onOpenNova };
  const [noGl, setNoGl] = useState(false);
  const [ready, setReady] = useState(false);
  const [selection, setSelection] = useState<TrailSelection>(null);
  const [tier, setTier] = useState(0);
  const [overview, setOverview] = useState(false);
  const [hint, setHint] = useState(true);
  const ui = (key: Parameters<typeof trailUi>[0], values?: Record<string, string | number>) => trailUi(key, locale, values);
  const count = steps.length;
  const tiers = trailTierCount(count);
  const doneCount = steps.filter((step) => step.state === "done").length;
  const currentIndex = steps.findIndex((step) => step.state === "current");
  const gate = gateState({ level, balance });
  const gateText = { need: trailMoney(gate.need), have: trailMoney(gate.have), n: gate.level };

  useEffect(() => {
    const host = mount.current;
    if (!host || !count) return;
    try { if (window.localStorage.getItem(TRAIL_HINT_KEY)) setHint(false); } catch { /* storage off */ }
    const started = startTrailEngine({
      host,
      steps,
      look,
      userId,
      chestOpenable,
      gate: {
        open: gate.open,
        progress: gate.progress,
        title: ui("gateSign", { n: gate.level }),
        sub: gate.open ? ui("gateSignOpen") : ui("gateSignNeed", { have: gateText.have, need: gateText.need })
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
      started.dispose();
      engine.current = null;
    };
    // The scene is built once per opening; steps come from the Path screen and do not change while it is open.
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

  const dismiss = (
    <button type="button" className="trail-scene-card-x" aria-label={ui("close")} onClick={() => setSelection(null)}><X size={16} /></button>
  );
  const step = selection?.kind === "stone" ? steps[selection.index] : null;
  const tierLabel = tier >= tiers ? ui("summit") : ui("tierOf", { n: tier + 1, m: tiers });

  return (
    <div className="trail-scene" role="dialog" aria-modal="true" aria-label={ui("title")}>
      <div ref={mount} className={`trail-scene-canvas${ready ? " is-ready" : ""}`} />
      <div className="trail-scene-top">
        <div>
          <small>{ui("title")}</small>
          <strong>{currentIndex >= 0 ? ui("stepOf", { n: currentIndex + 1, m: count }) : ui("allDone")}</strong>
          <span>{tierLabel}</span>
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
          {currentIndex >= 0 ? <button type="button" onClick={() => openTask(steps[currentIndex].id)}>{ui("open")}</button> : null}
        </div>
      ) : null}
      <div className="trail-scene-bottom">
        {hint && selection ? <p className="trail-scene-hint trail-scene-hint--above">{ui("hint")}</p> : null}
        {step && selection?.kind === "stone" ? (
          <div className={`trail-scene-card trail-scene-card--${step.state}`}>
            {dismiss}
            <small>{ui(step.state, { n: selection.index + 1 })}</small>
            <strong>{step.title}</strong>
            {step.state === "ahead" ? <span>{ui("aheadNote", { n: selection.index })}</span> : null}
            <div className="trail-scene-chips">
              {step.reward ? <em>{ui("reward", { amount: `$${step.reward}` })}</em> : null}
              {step.wallet ? <em className="wallet">{ui("walletReward", { amount: `$${step.wallet}` })}</em> : null}
            </div>
            {step.state === "current" ? <button type="button" onClick={() => openTask(step.id)}>{ui("open")}</button> : null}
          </div>
        ) : selection?.kind === "gate" ? (
          <div className="trail-scene-card">
            {dismiss}
            <small>{ui("gate", { n: gate.level })}</small>
            <span>{gate.open ? ui("gateOpenNote", gateText) : ui("gateNeed", gateText)}</span>
            <div className="trail-scene-chips"><em>{ui("gateSignNeed", { have: gateText.have, need: gateText.need })}</em></div>
            <button type="button" onClick={() => { trackProductEvent("trail_open_core", {}); onClose(); onOpenCore(); }}>{ui("openCore")}</button>
            {currentIndex >= 0 ? <button type="button" className="trail-scene-card-link" onClick={toCurrent}>{ui("toCurrent")}</button> : null}
          </div>
        ) : selection?.kind === "pad" ? (
          <div className="trail-scene-card">
            {dismiss}
            <small>{ui("padLockedTitle")}</small>
            <span>{ui("padLockedNote", { n: selection.left })}</span>
            {currentIndex >= 0 ? <button type="button" onClick={toCurrent}>{ui("toCurrent")}</button> : null}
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
