/**
 * The ladder behind «Тропа роста» (components/TrailScene3D.tsx, docs/IMMERSIVE_SCENES_PLAN.md scene 1): which quest
 * stands on which terrace, and which platforms work. Pure, so scripts/verify-trail-scene.mjs runs it directly.
 *
 * - A chapter of the mountain is four Core levels (0–3, 4–7, ...), one terrace each, with the gate to the next chapter on
 *   the summit. The platform up from a terrace works when the Core has grown to the size of the level above it, so it is
 *   the same rule that opens tasks by level (`difficulty_level <= level`).
 * - The guided path (path stones) stands where the person will be on their way: step by step along the Core growth the
 *   rewards bring, starting from $1. A path step that can be taken now always stands on a terrace the hero can reach.
 * - Other tasks stand on the terrace of their own level. Terrace N has room for N of them (at most five): the ones the
 *   person is on and the ones finished lately always stand there, the free places go to tasks that can be taken and then
 *   to locked ones to look forward to. The rest is one tap away in the list of tasks.
 * Nothing here pays or opens anything: the server decides what can be taken, the scene only shows it.
 */

import { coreForLevel, levelForCore } from "./wishPrice.ts";
import { MAX_LEVEL, TIER_COUNT, gateAt, trailCapacity, type GateState, type StepSlot, type TrailLock, type TrailStep, type TrailStepState } from "./trailScene.ts";

export type TrailQuestRow = {
  id: string;
  title: string;
  /** The person's status of the quest: accepted, completed, declined... */
  status: string | null;
  /** The quest the person is on now. */
  active: boolean;
  /** quest_placement of /api/challenges. */
  placement: string | null;
  difficulty: number;
  pathOrder: number | null;
  sortOrder: number;
  reward: number | null;
  wallet: number | null;
  canAccept: boolean | null;
  /** access_reasons of /api/challenges: core_level, prerequisite, humanity... */
  reasons: string[];
  permanent: boolean;
  /** quests_missing: finished tasks still needed to open a side quest. */
  missing: number | null;
  /** user_challenge_updated_at (ISO). */
  updatedAt: string | null;
};

/** A quest as /api/challenges sends it (only what the ladder reads). */
export type ApiQuest = {
  id: string;
  title?: Record<string, string> | null;
  difficulty_level?: number | null;
  sort_order?: number | null;
  path_order?: number | null;
  core_reward_amount?: number | null;
  wallet_reward_amount?: number | string | null;
  can_accept?: boolean | null;
  user_challenge_status?: string | null;
  user_challenge_active?: boolean | null;
  user_challenge_updated_at?: string | null;
  quest_placement?: string | null;
  access_reasons?: string[] | null;
  quests_missing?: number | null;
  is_permanent?: boolean | null;
};

export function questRowsFromApi(rows: ApiQuest[], locale: string): TrailQuestRow[] {
  return rows.map((row) => ({
    id: row.id,
    title: row.title?.[locale] ?? row.title?.en ?? "",
    status: row.user_challenge_status ?? null,
    active: Boolean(row.user_challenge_active),
    placement: row.quest_placement ?? null,
    difficulty: Number(row.difficulty_level ?? 1) || 1,
    pathOrder: row.path_order ?? null,
    sortOrder: Number(row.sort_order ?? 0) || 0,
    reward: row.core_reward_amount ?? null,
    wallet: Number(row.wallet_reward_amount ?? 0) || null,
    canAccept: row.can_accept ?? null,
    reasons: Array.isArray(row.access_reasons) ? row.access_reasons.map(String) : [],
    permanent: Boolean(row.is_permanent),
    missing: row.quests_missing ?? null,
    updatedAt: row.user_challenge_updated_at ?? null
  }));
}

export type LadderPad = {
  /** The level the platform leads to. */
  level: number;
  /** The Core that level takes. */
  need: number;
  ready: boolean;
  /** 0..1: how far the Core is on its way to that size (only for the platform right above the hero). */
  progress: number;
};

export type Ladder = {
  chapter: number;
  maxChapter: number;
  /** The level of terrace 0. */
  base: number;
  /** The Core level of each terrace. */
  levels: number[];
  gate: GateState;
  /** Per terrace (the summit last, always false): the platform up works. */
  ready: boolean[];
  pads: LadderPad[];
  /** The terrace of the person's Core level, TIER_COUNT when the gate is already open. */
  homeTier: number;
  /** The stones, sorted by terrace and with path stones first on each. */
  steps: TrailStep[];
  /** The stone the hero stands by at the start: the current task when it is on the home terrace, else -1. */
  focus: number;
  /** Index of the current task wherever it stands, or -1. */
  current: number;
  /** Tasks the person could start that did not fit on the mountain. */
  hidden: number;
  /** The gate is open and the person's level is already in a later chapter. */
  canEnter: boolean;
  pathTotal: number;
  pathDone: number;
};

const SIDE_MAX = 6;
const RECENT_MS = 36 * 3600 * 1000;
const TAKEABLE_PLACEMENTS = ["path_next", "available", "more"];

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const isDone = (row: TrailQuestRow) => String(row.status ?? "").trim().toLowerCase() === "completed";
const isTaken = (row: TrailQuestRow) => ["accepted", "failed"].includes(String(row.status ?? "").trim().toLowerCase());

export function chapterOfLevel(level: number): number {
  const safe = clamp(Math.floor(Number.isFinite(level) ? level : 0), 0, MAX_LEVEL);
  return Math.min(Math.floor(safe / TIER_COUNT), Math.floor((MAX_LEVEL - 1) / TIER_COUNT));
}

/** The Core level a person has when starting each path step, if they take the steps in order from $1 and every reward lands. */
export function pathNominalLevels(rewards: Array<number | null>, start = 1): number[] {
  let core = start;
  return rewards.map((reward) => {
    const level = levelForCore(core);
    core += Math.max(0, Number(reward) || 0);
    return level;
  });
}

type Draft = { step: TrailStep; order: number };

/** Builds the stones, platforms and gate of one chapter of the mountain from the quests of /api/challenges. */
export function buildLadder(input: { quests: TrailQuestRow[]; level: number; balance: number; chapter?: number | null; now?: number }): Ladder {
  const level = clamp(Math.floor(Number.isFinite(input.level) ? input.level : 0), 0, MAX_LEVEL);
  const balance = Math.max(0, Number.isFinite(input.balance) ? input.balance : 0);
  const now = input.now ?? Date.now();
  const maxChapter = chapterOfLevel(level);
  const chapter = clamp(Math.floor(input.chapter ?? maxChapter), 0, maxChapter);
  const base = chapter * TIER_COUNT;
  const levels = Array.from({ length: TIER_COUNT }, (_, t) => base + t);
  const homeTier = clamp(level - base, 0, TIER_COUNT);
  const reach = Math.min(homeTier, TIER_COUNT - 1);
  const cap = trailCapacity();

  const target = Math.min(MAX_LEVEL, base + TIER_COUNT);
  const gate = gateAt({ target, level, balance });
  const ready = Array.from({ length: TIER_COUNT + 1 }, (_, t) => t < TIER_COUNT && level >= base + t + 1);
  const pads: LadderPad[] = Array.from({ length: TIER_COUNT }, (_, t) => {
    const lvl = Math.min(MAX_LEVEL, base + t + 1);
    const need = coreForLevel(lvl);
    const from = coreForLevel(base + t);
    const isReady = ready[t];
    const progress = isReady ? 1 : t === homeTier ? clamp((balance - from) / Math.max(1e-9, need - from), 0, 1) : 0;
    return { level: lvl, need, ready: isReady, progress };
  });

  const rows = input.quests.filter((row) => !row.permanent);
  const path = rows.filter((row) => row.pathOrder !== null).sort((a, b) => (a.pathOrder ?? 0) - (b.pathOrder ?? 0) || a.sortOrder - b.sortOrder);
  const sides = rows.filter((row) => row.pathOrder === null);

  const stateOf = (row: TrailQuestRow): TrailStepState => {
    if (isDone(row)) return "done";
    if (row.placement === "active") return "current";
    if (isTaken(row)) return "open";
    if (row.canAccept !== false && TAKEABLE_PLACEMENTS.includes(String(row.placement ?? ""))) return "open";
    return "ahead";
  };
  const make = (row: TrailQuestRow, state: TrailStepState, kind: TrailStep["kind"], tier: number, pathNo: number | null, lock: { kind: TrailLock; level?: number; step?: number; tasks?: number } | null): TrailStep => ({
    id: row.id,
    title: row.title,
    reward: row.reward,
    wallet: row.wallet,
    state,
    kind,
    tier,
    pathNo,
    level: Math.max(1, Math.floor(row.difficulty || 1)),
    taken: isTaken(row) || row.placement === "active",
    canTake: !isDone(row) && !isTaken(row) && row.canAccept !== false && state !== "ahead",
    lock: state === "ahead" ? lock?.kind ?? "other" : null,
    needLevel: state === "ahead" ? lock?.level ?? null : null,
    needStep: state === "ahead" ? lock?.step ?? null : null,
    needTasks: state === "ahead" ? lock?.tasks ?? null : null
  });

  // The guided path, step by step up the mountain.
  const nominal = pathNominalLevels(path.map((row) => row.reward));
  const firstUnstarted = path.findIndex((row) => !row.status && !isDone(row));
  const roadDrafts: Draft[] = [];
  path.forEach((row, index) => {
    const state = stateOf(row);
    const nominalTier = nominal[index] - base;
    let tier: number;
    if (state === "ahead") {
      if (nominalTier >= TIER_COUNT) return;
      tier = Math.max(0, nominalTier);
    } else {
      if (state === "done" && (nominalTier < 0 || nominalTier >= TIER_COUNT)) return;
      tier = clamp(nominalTier, 0, reach);
    }
    const lock = state !== "ahead" ? null
      : row.reasons.includes("core_level") ? { kind: "level" as const, level: Math.max(1, row.difficulty) }
      : firstUnstarted >= 0 && firstUnstarted < index ? { kind: "step" as const, step: firstUnstarted + 1 }
      : { kind: "other" as const };
    roadDrafts.push({ step: make(row, state, "path", tier, index + 1, lock), order: index });
  });

  // Other tasks, on the terrace of their level.
  const rank = (row: TrailQuestRow) => (row.placement === "active" ? 0 : isTaken(row) ? 1 : row.placement === "available" ? 2 : 3);
  const bySort = (a: TrailQuestRow, b: TrailQuestRow) => rank(a) - rank(b) || a.sortOrder - b.sortOrder || a.difficulty - b.difficulty;
  const sideByTier: Array<{ live: Draft[]; recent: Draft[]; previews: Draft[] }> = Array.from({ length: TIER_COUNT }, () => ({ live: [], recent: [], previews: [] }));
  [...sides].sort(bySort).forEach((row, order) => {
    const state = stateOf(row);
    const tierRaw = Math.max(1, Math.floor(row.difficulty || 1)) - base;
    if (state === "done") {
      const at = Date.parse(String(row.updatedAt ?? ""));
      if (!Number.isFinite(at) || now - at > RECENT_MS) return;
      sideByTier[clamp(tierRaw, 0, reach)].recent.push({ step: make(row, state, "side", clamp(tierRaw, 0, reach), null, null), order });
      return;
    }
    if (state !== "ahead") {
      const tier = clamp(tierRaw, 0, reach);
      sideByTier[tier].live.push({ step: make(row, state, "side", tier, null, null), order });
      return;
    }
    // Locked: only the ones the person can look forward to (the next ones to open, or waiting on a level or a task).
    const levelLocked = row.reasons.includes("core_level");
    const preview = row.placement === "almost" || levelLocked || row.reasons.includes("prerequisite");
    if (!preview || tierRaw >= TIER_COUNT) return;
    const tier = clamp(tierRaw, 0, TIER_COUNT - 1);
    const lock = levelLocked ? { kind: "level" as const, level: Math.max(1, Math.floor(row.difficulty || 1)) }
      : row.placement === "almost" && row.missing ? { kind: "tasks" as const, tasks: row.missing }
      : { kind: "other" as const };
    sideByTier[tier].previews.push({ step: make(row, state, "side", tier, null, lock), order: order + (row.placement === "almost" ? -1000 : 0) });
  });

  const steps: TrailStep[] = [];
  for (let t = 0; t < TIER_COUNT; t += 1) {
    const road = roadDrafts.filter((draft) => draft.step.tier === t).map((draft) => draft.step);
    const bucket = sideByTier[t];
    // The terrace of level N has room for N tasks (at most cap.side). The ones the person is on and the ones finished
    // lately always stand there; the free places go to tasks that can be taken, then to locked ones to look forward to.
    // Whatever does not fit is in the list of tasks (`hidden`).
    const slots = Math.min(cap.side, Math.max(0, base + t));
    const mine = bucket.live.filter((draft) => draft.step.taken || draft.step.state === "current");
    const takeable = bucket.live.filter((draft) => !(draft.step.taken || draft.step.state === "current"));
    const shown: TrailStep[] = [...mine, ...bucket.recent.slice(0, 2)].map((draft) => draft.step).slice(0, cap.side);
    for (const draft of [...takeable, ...[...bucket.previews].sort((a, b) => a.order - b.order)]) {
      if (shown.length >= slots) break;
      shown.push(draft.step);
    }
    steps.push(...road.slice(0, cap.road), ...shown);
  }

  const current = steps.findIndex((step) => step.state === "current");
  const focus = current >= 0 && steps[current].tier === reach && homeTier < TIER_COUNT ? current : -1;
  const pathDone = path.filter(isDone).length;
  // Tasks the person could start that did not fit on the mountain: the list of tasks has them.
  const startable = rows.filter((row) => !isDone(row) && (row.placement === "active" || isTaken(row) || (row.canAccept !== false && TAKEABLE_PLACEMENTS.includes(String(row.placement ?? ""))))).length;
  const hidden = Math.max(0, startable - steps.filter((step) => step.state === "open" || step.state === "current").length);

  return { chapter, maxChapter, base, levels, gate, ready, pads, homeTier, steps, focus, current, hidden, canEnter: gate.open && chapter < maxChapter, pathTotal: path.length, pathDone };
}

export function ladderSlots(ladder: Ladder): StepSlot[] {
  return ladder.steps.map((step) => ({ tier: step.tier, kind: step.kind }));
}
