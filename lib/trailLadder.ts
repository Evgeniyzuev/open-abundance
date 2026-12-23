/**
 * The mountain behind «Тропа роста» (components/TrailScene3D.tsx, docs/IMMERSIVE_SCENES_PLAN.md scene 1): the person's
 * current Core level with its steps, which platforms work and which tasks stand where. Pure, so
 * scripts/verify-trail-scene.mjs runs it directly.
 *
 * - The mountain is one Core level. Level N has N steps (terraces; level 0 has one) and every step opens at its own size of
 *   the Core, from the size of the level to the size of the next one (`levelPlan`). When the Core reaches the next level
 *   the mountain is built again for it.
 * - The platform up from a step works when the Core has grown to the size of the step above (the last one: to the next
 *   level). The gate at the top names the next level.
 * - Tasks stand on the person's current step only: the one they are on, the ones taken, the ones that can be taken now
 *   (the guided path as numbered stones, others as crystals) and the ones finished lately, lit. When a new step opens the
 *   tasks stand on it. The rest is one tap away in the list of tasks.
 * Nothing here pays or opens anything: the server decides what can be taken, the scene only shows it.
 */

import { MAX_LEVEL, gateAt, levelPlan, padNeed, stepFor, trailCapacity, trailLevel, trailMoney, trailUi, type GateState, type StepSlot, type TrailStep, type TrailStepState } from "./trailScene.ts";
import { FOCUS_DAYS_LOGIC, HELP_NEWCOMER_LOGIC } from "./simpleQuests.ts";
import { coreForLevel } from "./wishPrice.ts";

export const groveKey = (owner: string) => "oa.trail.grove:" + owner;

export const BROOK_QUEST_ID = "87a8062d-21ce-4edb-a71f-320c68959da6";

export type TrailQuestRow = {
  logic?: string | null;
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
  about?: string;
  needs?: string;
};

/** A quest as /api/challenges sends it (only what the ladder reads). */
export type ApiQuest = {
  verification_logic?: string | null;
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
  description?: Record<string, string> | string | null;
  instructions?: Record<string, string> | string | null;
  requirements?: Record<string, string> | string | null;
};

const words = (value: ApiQuest["description"], locale: string): string => {
  const text = typeof value === "string" ? value : value?.[locale] ?? value?.en ?? "";
  return typeof text === "string" ? text.replace(/\s+/g, " ").trim().slice(0, 600) : "";
};

export function questRowsFromApi(rows: ApiQuest[], locale: string): TrailQuestRow[] {
  return rows.map((row) => ({
    id: row.id,
    logic: row.verification_logic,
    title: row.title?.[locale] ?? row.title?.en ?? "",
    status: row.user_challenge_status ?? null,
    active: Boolean(row.user_challenge_active),
    placement: row.quest_placement ?? (row.user_challenge_active ? "active" : null),
    difficulty: Number(row.difficulty_level ?? 1) || 1,
    pathOrder: row.path_order ?? null,
    sortOrder: Number(row.sort_order ?? 0) || 0,
    reward: row.core_reward_amount ?? null,
    wallet: Number(row.wallet_reward_amount ?? 0) || null,
    canAccept: row.can_accept ?? null,
    reasons: Array.isArray(row.access_reasons) ? row.access_reasons.map(String) : [],
    permanent: Boolean(row.is_permanent),
    missing: row.quests_missing ?? null,
    updatedAt: row.user_challenge_updated_at ?? null,
    about: words(row.description, locale) || undefined,
    needs: words(row.instructions, locale) || words(row.requirements, locale) || undefined
  }));
}

export type LadderPad = {
  /** The Core the platform up from this step needs: the next step's size, or the next level's for the last step. */
  need: number;
  ready: boolean;
  /** 0..1: how far the Core is on its way from this step to that size (only for the platform right above the hero). */
  progress: number;
};

export type Ladder = {
  brook: TrailStep | null;
  grove: TrailStep | null;
  /** The Core level the mountain shows. */
  level: number;
  /** Steps (terraces) on it: as many as the level number, level 0 has one. */
  count: number;
  /** The Core that opens each step. */
  needs: number[];
  /** The Core where the next level begins. */
  next: number;
  /** The last level: nothing behind the gate. */
  top: boolean;
  gate: GateState;
  /** Per terrace (the summit last, always false): the platform up works. */
  ready: boolean[];
  pads: LadderPad[];
  /** The step the Core stands on (0-based): where the person's tasks stand. */
  homeTier: number;
  /** The stones of that step, the path ones first. */
  steps: TrailStep[];
  /** Index of the task the person is on now, or -1. */
  current: number;
  /** Tasks the person could start that did not fit on the mountain. */
  hidden: number;
  /** Tasks of the next level, behind the gate and not done. */
  beyond: number;
  pathTotal: number;
  pathDone: number;
};

const RECENT_MS = 36 * 3600 * 1000;
const TAKEABLE_PLACEMENTS = ["path_next", "available", "more"];

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const isDone = (row: TrailQuestRow) => String(row.status ?? "").trim().toLowerCase() === "completed";
const isTaken = (row: TrailQuestRow) => ["accepted", "failed"].includes(String(row.status ?? "").trim().toLowerCase());
const finishedLately = (row: TrailQuestRow, now: number) => {
  const at = Date.parse(String(row.updatedAt ?? ""));
  return Number.isFinite(at) && now - at <= RECENT_MS;
};

/**
 * Builds the mountain of the person's current level and puts their tasks on the current step. `exact` keeps the level as
 * given even when the balance is already ahead of it (the farewell mountain of a level the person has just outgrown).
 */
export function buildLadder(input: { groveId?: string | null; quests: TrailQuestRow[]; level: number; balance: number; now?: number; exact?: boolean }): Ladder {
  const balance = Math.max(0, Number.isFinite(input.balance) ? input.balance : 0);
  const level = input.exact ? Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number.isFinite(input.level) ? input.level : 0))) : trailLevel(input.level, balance);
  const plan = levelPlan(level);
  const now = input.now ?? Date.now();
  const cap = trailCapacity();
  const homeTier = stepFor(plan, balance);
  const gate = gateAt({ target: Math.min(MAX_LEVEL, level + 1), level, balance });

  const ready = Array.from({ length: plan.count + 1 }, (_, step) => step < plan.count && (plan.top && step === plan.count - 1 ? true : balance + 1e-9 >= padNeed(plan, step)));
  const pads: LadderPad[] = plan.needs.map((from, step) => {
    const need = padNeed(plan, step);
    const progress = ready[step] ? 1 : step === homeTier ? clamp((balance - from) / Math.max(1e-9, need - from), 0, 1) : 0;
    return { need, ready: ready[step], progress };
  });

  const rows = input.quests.filter((row) => !row.permanent || row.placement === "active");
  const path = rows.filter((row) => row.pathOrder !== null).sort((a, b) => (a.pathOrder ?? 0) - (b.pathOrder ?? 0) || a.sortOrder - b.sortOrder);
  const sides = rows.filter((row) => row.pathOrder === null);

  const stateOf = (row: TrailQuestRow): TrailStepState => {
    if (isDone(row)) return "done";
    if (row.placement === "active") return "current";
    if (isTaken(row)) return "open";
    if (row.canAccept !== false && TAKEABLE_PLACEMENTS.includes(String(row.placement ?? ""))) return "open";
    return "ahead";
  };
  const make = (row: TrailQuestRow, state: TrailStepState, kind: TrailStep["kind"], pathNo: number | null): TrailStep => ({
    id: row.id,
    title: row.title,
    reward: row.reward,
    wallet: row.wallet,
    state,
    friend: row.logic === FOCUS_DAYS_LOGIC ? "bee" : row.logic === HELP_NEWCOMER_LOGIC ? "owl"
      : row.logic === "first_team_task_done" ? "teamOwl" : undefined,
    kind,
    tier: homeTier,
    pathNo,
    level: Math.max(1, Math.floor(row.difficulty || 1)),
    taken: isTaken(row) || row.placement === "active",
    canTake: !isDone(row) && !isTaken(row) && row.canAccept !== false && state !== "ahead",
    ...(row.about ? { about: row.about } : {}),
    ...(row.needs ? { needs: row.needs } : {})
  });

  // The guided path: the step the person is on, the next one that can be taken, and the last ones finished.
  const roadAll = path.map((row, index) => ({ row, index, state: stateOf(row) }));
  const roadLive = roadAll.filter(({ state }) => state === "current" || state === "open");
  const roadRecent = roadAll.filter(({ row, state }) => state === "done" && finishedLately(row, now)).slice(-2);
  // An explicitly selected quest may follow more accepted steps than the terrace can fit.
  roadLive.sort((a, b) => Number(b.state === "current") - Number(a.state === "current"));
  const road = [...roadLive.slice(0, cap.road), ...roadRecent].slice(0, cap.road).sort((a, b) => a.index - b.index).map(({ row, state, index }) => make(row, state, "path", index + 1));

  // Other tasks: the one the person is on, the taken ones, then the ones the server offers now.
  const rank = (row: TrailQuestRow) => (row.placement === "active" ? 0 : isTaken(row) ? 1 : row.placement === "path_next" ? 2 : 3);
  const sideAll = sides.map((row) => ({ row, state: stateOf(row) }));
  const sideLive = sideAll
    .filter(({ row, state }) => (state === "current" || state === "open") && (row.placement === "active" || isTaken(row) || row.placement === "path_next" || row.placement === "available"))
    .sort((a, b) => rank(a.row) - rank(b.row) || a.row.sortOrder - b.row.sortOrder || a.row.difficulty - b.row.difficulty);
  const sideRecent = sideAll.filter(({ row, state }) => state === "done" && finishedLately(row, now)).slice(0, 2);
  const side = [...sideLive, ...sideRecent].slice(0, cap.side).map(({ row, state }) => make(row, state, "side", null));

  const steps = [...road, ...side];
  const current = steps.findIndex((step) => step.state === "current");
  const pathDone = path.filter(isDone).length;
  // Tasks the person could start that did not fit: the list of tasks has them.
  const startable = rows.filter((row) => !isDone(row) && (row.placement === "active" || isTaken(row) || (row.canAccept !== false && TAKEABLE_PLACEMENTS.includes(String(row.placement ?? ""))))).length;
  const hidden = Math.max(0, startable - steps.filter((step) => step.state === "open" || step.state === "current").length);
  const beyond = plan.top ? 0 : rows.filter((row) => !isDone(row) && Math.floor(row.difficulty || 1) === level + 1).length;

  // Old completions and quests without a visible stone still affect the crossing.
  const source = input.quests.find(row => row.id === BROOK_QUEST_ID && (!row.logic || row.logic === "has_wish"))
    ?? input.quests.find(row => row.logic === "has_wish");
  const brook = source ? make(source, stateOf(source), source.pathOrder === null ? "side" : "path", source.pathOrder) : null;
  // Only pin a quest once the player visits. Look beyond the visible stones on return.
  const pinned = input.groveId && input.quests.find(row => row.id === input.groveId && row.id !== source?.id);
  const candidates = steps.filter(step => step.id !== source?.id && (step.state === "current" || step.state === "open"));
  const grove = pinned && stateOf(pinned) !== "ahead" && pinned.status !== "declined"
    ? make(pinned, stateOf(pinned), pinned.pathOrder === null ? "side" : "path", pinned.pathOrder)
    : candidates.find(step => step.state === "current") ?? candidates.find(step => step.taken) ?? candidates[0] ?? null;
  return { grove, brook, level, count: plan.count, needs: plan.needs, next: plan.to, top: plan.top, gate, ready, pads, homeTier, steps, current, hidden, beyond, pathTotal: path.length, pathDone };
}

/**
 * The mountain the hero leaves through its gate when the Core grows into a new level: the old level with every platform
 * awake, the hero on its top step and no tasks (they stand on the mountain of the new level).
 */
export function farewellLadder(from: number): Ladder {
  const level = Math.max(0, Math.min(MAX_LEVEL - 1, Math.floor(Number.isFinite(from) ? from : 0)));
  return buildLadder({ quests: [], level, balance: coreForLevel(level + 1), exact: true });
}

export function ladderSlots(ladder: Ladder): StepSlot[] {
  return ladder.steps.map((step) => ({ tier: step.tier, kind: step.kind }));
}

/** What the sign over each platform up says: the Core it needs (never a level number: levels are the gates). */
export type TrailPadTag = { ready: boolean; progress: number; title: string; sub: string };

export function padTagsFor(ladder: Ladder, locale: string, balance: number): TrailPadTag[] {
  const have = trailMoney(balance, "down");
  return ladder.pads.map((pad, step) => ({
    ready: pad.ready,
    progress: pad.progress,
    title: trailMoney(pad.need, "up"),
    sub: pad.ready ? trailUi("padTagReady", locale)
      : step === ladder.homeTier ? trailUi("padTagNow", locale, { have })
        : step === ladder.count - 1 ? trailUi("padTagGate", locale)
          : trailUi("padTagStep", locale, { k: step + 2 })
  }));
}

/**
 * What the scene shows of a mountain, as one string. A trail kept alive while the person is elsewhere is built again on
 * coming back when this has changed meanwhile (a task done, a step or a level reached, the chest opened), so the new stone
 * lights up and a new level is walked through its gate; when it is the same, the scene just goes on.
 */
export function ladderSignature(ladder: Ladder, chestOpenable: boolean): string {
  return JSON.stringify([
    ladder.level, ladder.count, ladder.homeTier, ladder.current, ladder.hidden, ladder.beyond,
    ladder.top, chestOpenable, ladder.ready, ladder.steps, ladder.brook, ladder.grove
  ]);
}

/** WebGL signs are baked on mount. A change to the displayed amount also invalidates them. */
export function trailSceneKey(ladder: Ladder, chestOpenable: boolean, balance: number, locale: string) {
  return `${locale}:${trailMoney(balance, "down")}:${ladderSignature(ladder, chestOpenable)}`;
}
