// «Тропа роста»: the monsters of the tasks. A task that is not done yet has a little monster by its stone (hearts over it, a card with
// what it is and what it takes to win it); the task done for real tames it: it goes into the journal and walks after the hero.
// Two supplies help to begin and never count a task: tea (ten minutes to begin) and a lantern (the task in small steps).
// Cosmetic and device-only (no migration): nothing here pays, opens or completes anything. Pure and tested in test:trail-scene.

import { creatureId } from "./trailJournal.ts";
import { biomeFor, trailTraits } from "./trailScene.ts";

export const huntKey = (owner: string) => `oa.trail.hunt:${owner}`;
export const MAX_HEARTS = 3;
export const TEA_MS = 10 * 60 * 1000;
export const SUPPLY_CAP = 9;

export type Supply = "tea" | "lantern";
export type Hunt = {
  /** Task id → creature id of the monster it tamed. */
  tamed: Record<string, string>;
  /** The order of taming, the last one walks with the hero. */
  order: string[];
  supplies: Record<Supply, number>;
  /** Task id → indexes of the small steps the person has ticked (lantern). */
  ticked: Record<string, number[]>;
  /** Tasks the lantern has been used on. */
  lit: string[];
  /** Task id → when the tea was poured (ms). */
  tea: Record<string, number>;
};

export const EMPTY_HUNT: Hunt = { tamed: {}, order: [], supplies: { tea: 1, lantern: 1 }, ticked: {}, lit: [], tea: {} };

const clampCount = (value: unknown) => Math.max(0, Math.min(SUPPLY_CAP, Math.floor(Number(value)) || 0));
const isId = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length < 80;

export function parseHunt(raw: string | null | undefined): Hunt {
  if (!raw) return EMPTY_HUNT;
  try {
    const value = JSON.parse(raw) as Partial<Hunt> | null;
    if (!value || typeof value !== "object") return EMPTY_HUNT;
    const tamed: Record<string, string> = {};
    for (const [id, creature] of Object.entries(value.tamed ?? {}).slice(0, 300)) if (isId(id) && isId(creature)) tamed[id] = creature;
    const ticked: Record<string, number[]> = {};
    for (const [id, list] of Object.entries(value.ticked ?? {}).slice(0, 100)) {
      if (isId(id) && Array.isArray(list)) ticked[id] = [...new Set(list.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < 6))];
    }
    const tea: Record<string, number> = {};
    for (const [id, at] of Object.entries(value.tea ?? {}).slice(0, 100)) if (isId(id) && Number.isFinite(Number(at))) tea[id] = Number(at);
    return {
      tamed,
      order: Array.isArray(value.order) ? value.order.filter((id): id is string => isId(id) && id in tamed).slice(-300) : Object.keys(tamed),
      supplies: { tea: clampCount(value.supplies?.tea), lantern: clampCount(value.supplies?.lantern) },
      ticked,
      lit: Array.isArray(value.lit) ? value.lit.filter(isId).slice(-100) : [],
      tea
    };
  } catch {
    return EMPTY_HUNT;
  }
}

/** The kind of the monster of a task: one of the 15 creatures of the journal, the same every time for the same person and task. */
export function monsterKind(owner: string, taskId: string, tier: number, count: number): string {
  return creatureId(trailTraits(owner, `task/${taskId}`).species, biomeFor(tier, tier >= count - 1).key);
}

/** Hearts left over a monster: all of them until the person ticks small steps (never the last one: only the task done for real wins). */
export function heartsLeft(ticked: number, steps: number): number {
  if (steps <= 0) return MAX_HEARTS;
  return Math.max(1, MAX_HEARTS - Math.round((Math.min(ticked, steps) / steps) * (MAX_HEARTS - 1)));
}

/** The task in small steps (the lantern): the quest's own lines when it has them, else three gentle ones. */
export function smallSteps(needs: string | undefined, about: string | undefined, locale: string): string[] {
  const text = (needs || about || "").replace(/\r/g, "\n");
  const parts = text.split(/\n+|(?<=[.!?])\s+/)
    .map((line) => line.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim())
    .filter((line) => line.length >= 6);
  const lines = parts.map((line) => (line.length > 110 ? `${line.slice(0, 109)}…` : line)).slice(0, 4);
  if (lines.length >= 2) return lines;
  return locale === "ru"
    ? ["Открой задание и прочитай, что нужно", "Сделай первые две минуты", "Сделай один маленький шаг до конца"]
    : ["Open the task and read what it needs", "Do the first two minutes", "Take one small step to the end"];
}

/** Every find gives a supply too; which one is the person's own luck of the id (deterministic). */
export function supplyFor(findId: string): Supply {
  let h = 2166136261;
  for (let i = 0; i < findId.length; i += 1) {
    h ^= findId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2 ? "tea" : "lantern";
}

export function addSupply(hunt: Hunt, kind: Supply): Hunt {
  return { ...hunt, supplies: { ...hunt.supplies, [kind]: Math.min(SUPPLY_CAP, hunt.supplies[kind] + 1) } };
}

/** The tasks done for real since the last look: their monsters are tamed (each into the journal and, the last one, to the hero's side). */
export function tameDone(hunt: Hunt, done: Array<{ id: string; kind: string }>): { next: Hunt; fresh: Array<{ id: string; kind: string }> } {
  const fresh = done.filter((item) => !(item.id in hunt.tamed));
  if (!fresh.length) return { next: hunt, fresh };
  const tamed = { ...hunt.tamed };
  for (const item of fresh) tamed[item.id] = item.kind;
  return { next: { ...hunt, tamed, order: [...hunt.order, ...fresh.map((item) => item.id)].slice(-300) }, fresh };
}

/** The creature that walks with the hero: the last one tamed. */
export const companionOf = (hunt: Hunt): string | null => {
  const id = hunt.order[hunt.order.length - 1];
  return id ? hunt.tamed[id] ?? null : null;
};

/** Pour tea: ten minutes begin for a task (one cup, only if there is one and none is brewing for it). */
export function pourTea(hunt: Hunt, taskId: string, now: number): Hunt {
  if (hunt.supplies.tea < 1 || (hunt.tea[taskId] && now - hunt.tea[taskId] < TEA_MS)) return hunt;
  return { ...hunt, supplies: { ...hunt.supplies, tea: hunt.supplies.tea - 1 }, tea: { ...hunt.tea, [taskId]: now } };
}

/** Light the lantern for a task: its small steps open (one lantern per task, once). */
export function lightLantern(hunt: Hunt, taskId: string): Hunt {
  if (hunt.lit.includes(taskId) || hunt.supplies.lantern < 1) return hunt;
  return { ...hunt, supplies: { ...hunt.supplies, lantern: hunt.supplies.lantern - 1 }, lit: [...hunt.lit, taskId] };
}

export function tickStep(hunt: Hunt, taskId: string, index: number): Hunt {
  if (!hunt.lit.includes(taskId)) return hunt;
  const now = hunt.ticked[taskId] ?? [];
  const next = now.includes(index) ? now.filter((i) => i !== index) : [...now, index];
  return { ...hunt, ticked: { ...hunt.ticked, [taskId]: next } };
}
