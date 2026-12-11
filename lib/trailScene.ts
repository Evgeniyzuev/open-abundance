/**
 * «Тропа роста» (components/TrailScene3D.tsx, docs/IMMERSIVE_SCENES_PLAN.md scene 1): the quest path as terraces of a
 * floating mountain. Every three steps are one terrace with its glowing stones; you walk freely on a terrace, and a
 * platform at its end lifts you to the next one once the terrace's steps are really done. Pure layout, walking and
 * routing, so scripts/verify-trail-scene.mjs runs it directly.
 */

import { coreForLevel } from "./wishPrice.ts";

export type TrailStepState = "done" | "current" | "ahead";
export type TrailStep = { id: string; title: string; reward: number | null; wallet: number | null; state: TrailStepState };
export type TrailQuestInput = { id: string; title: string; status: string | null; pathOrder: number | null; reward: number | null; wallet?: number | null };

const isDone = (status: string | null) => String(status ?? "").toLowerCase() === "completed";

/** Every path quest in order: done ones, then the first open one as «now», the rest ahead. */
export function trailSteps(quests: TrailQuestInput[]): TrailStep[] {
  const path = quests.filter((quest) => quest.pathOrder !== null).sort((a, b) => (a.pathOrder ?? 0) - (b.pathOrder ?? 0));
  let currentGiven = false;
  return path.map((quest) => {
    let state: TrailStepState = "ahead";
    if (isDone(quest.status)) state = "done";
    else if (!currentGiven) { state = "current"; currentGiven = true; }
    return { id: quest.id, title: quest.title, reward: quest.reward, wallet: quest.wallet ?? null, state };
  });
}

/** Index of the step the hero belongs to: the current step, or the last one when the whole path is done. */
export function trailHeroIndex(steps: TrailStep[]): number {
  const current = steps.findIndex((step) => step.state === "current");
  return current >= 0 ? current : steps.length - 1;
}

/**
 * Where the hero starts when the scene opens: on the stone it saw last time, so new steps done since then are walked
 * over in front of the person. First visit: right where it should be.
 */
export function trailHeroStart(seenIndex: number | null, heroIndex: number): number {
  if (seenIndex === null || !Number.isFinite(seenIndex)) return heroIndex;
  return Math.max(0, Math.min(heroIndex, Math.floor(seenIndex)));
}

// ---------------------------------------------------------------------------------------------------------------------
// Noise and randomness (seeded, so the world is the same every time it opens)

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash3(ix: number, iy: number, iz: number): number {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(iz | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

/** Smooth value noise in 0..1. */
export function vnoise(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const sz = fz * fz * (3 - 2 * fz);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(
    mix(mix(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), sx), mix(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), sx), sy),
    mix(mix(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), sx), mix(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), sx), sy),
    sz
  );
}

/** Fractal noise, about 0..0.94. */
export function fbm(x: number, y: number, z: number, octaves = 4): number {
  let sum = 0;
  let amplitude = 0.5;
  let frequency = 1;
  for (let octave = 0; octave < octaves; octave += 1) {
    sum += amplitude * vnoise(x * frequency, y * frequency, z * frequency);
    frequency *= 2;
    amplitude *= 0.5;
  }
  return sum;
}

// ---------------------------------------------------------------------------------------------------------------------
// Terraces

export const STONES_PER_TIER = 3;
/** Height between two terraces. */
export const RISE = 2.5;
/** Depth of the walkable strip of a terrace in front of the next one. */
export const STRIP = 6;
/** Roundness of a terrace outline: 2 is an ellipse, higher is boxier. */
export const SHAPE_N = 3.2;
export const EDGE_MARGIN = 0.55;
export const WALL_MARGIN = 0.8;
export const HERO_R = 0.3;
export const PAD_R = 0.95;
/** How close the hero must stand to a pad centre to count as «on» it. */
export const PAD_TRIGGER = 0.7;
export const STONE_TRIGGER = 0.95;

export type Spot = { x: number; z: number };
export type Circle = Spot & { r: number };
export type Tier = { index: number; summit: boolean; cx: number; cz: number; a: number; b: number; y: number; front: number };
export type TierLayout = {
  tier: Tier;
  /** Which way the stones run along the terrace: the path snakes up the mountain. */
  dir: 1 | -1;
  steps: number[];
  stones: Spot[];
  padUp: Spot | null;
  padDown: Spot | null;
  /** Where you land coming up from the terrace below (on terrace 0: where you start). */
  landUp: Spot;
  /** Where you land coming down from the terrace above. */
  landDown: Spot | null;
  /** The spot for the daily chest. */
  chest: Spot;
  /** The way the sand path runs: arrival, stones, platform. */
  path: Spot[];
};
export type TrailLayout = {
  tiers: TierLayout[];
  /** Terraces with stones; the summit is `tiers[count]`. */
  count: number;
  stepTier: number[];
  stepSpot: Spot[];
  gate: Spot & { y: number };
  gateStand: Spot;
};

export function trailTierCount(stepCount: number): number {
  return Math.max(1, Math.ceil(stepCount / STONES_PER_TIER));
}

const tierWidth = (index: number) => Math.max(6.8, 11.4 - index * 1.5);

function makeTier(index: number, count: number): Tier {
  const summit = index >= count;
  const front = 4.5 - index * STRIP;
  const a = summit ? Math.max(4.4, tierWidth(count - 1) - 1.4) : tierWidth(index);
  const b = summit ? 4.4 : 7;
  return { index, summit, cx: 0, cz: front - b, a, b, y: 1.6 + index * RISE, front };
}

/** Distance from the centre in terrace units: 1 is the outline. */
export function superR(dx: number, dz: number, a: number, b: number): number {
  return Math.pow(Math.pow(Math.abs(dx / a), SHAPE_N) + Math.pow(Math.abs(dz / b), SHAPE_N), 1 / SHAPE_N);
}

export const insideTier = (tier: Tier, x: number, z: number, delta = 0): boolean => superR(x - tier.cx, z - tier.cz, tier.a + delta, tier.b + delta) <= 1;

/** Where the front edge of a terrace lies at x (null beyond its width). */
export function tierEdgeZ(tier: Tier, x: number): number | null {
  const u = Math.abs((x - tier.cx) / tier.a);
  if (u >= 1) return null;
  return tier.cz + tier.b * Math.pow(1 - Math.pow(u, SHAPE_N), 1 / SHAPE_N);
}

/** Keeps a point on the walkable part of a terrace: inside its edge, out of the wall of the next terrace. */
export function clampToTier(tier: Tier, next: Tier | null, x: number, z: number): Spot {
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 4; pass += 1) {
    const outer = superR(px - tier.cx, pz - tier.cz, tier.a - EDGE_MARGIN, tier.b - EDGE_MARGIN);
    if (outer > 1) {
      px = tier.cx + (px - tier.cx) / outer;
      pz = tier.cz + (pz - tier.cz) / outer;
    }
    if (next) {
      const ra = next.a + WALL_MARGIN;
      const rb = next.b + WALL_MARGIN;
      const inner = superR(px - next.cx, pz - next.cz, ra, rb);
      if (inner < 1) {
        if (inner < 1e-4) pz = next.cz + rb;
        else {
          px = next.cx + (px - next.cx) / inner;
          pz = next.cz + (pz - next.cz) / inner;
        }
      }
    }
  }
  return { x: px, z: pz };
}

export function clampWalk(layout: TrailLayout, tier: number, x: number, z: number): Spot {
  return clampToTier(layout.tiers[tier].tier, layout.tiers[tier + 1]?.tier ?? null, x, z);
}

export function trailLayout(stepCount: number): TrailLayout {
  const count = trailTierCount(stepCount);
  const tiers: TierLayout[] = [];
  const stepTier: number[] = [];
  const stepSpot: Spot[] = [];
  for (let index = 0; index <= count; index += 1) {
    const tier = makeTier(index, count);
    const next = index < count ? makeTier(index + 1, count) : null;
    const dir: 1 | -1 = index % 2 === 0 ? 1 : -1;
    const from = index * STONES_PER_TIER;
    const m = tier.summit ? 0 : Math.max(0, Math.min(STONES_PER_TIER, stepCount - from));
    const fractions = m === 3 ? [-0.5, 0, 0.5] : m === 2 ? [-0.32, 0.32] : m === 1 ? [0] : [];
    const rowZ = tier.front - 3;
    const stones = fractions.map((fraction, j) => clampToTier(tier, next, dir * fraction * tier.a, rowZ + (j % 2 === 0 ? -0.35 : 0.35)));
    const steps = fractions.map((_, j) => from + j);
    const padFraction = m === 3 ? 0.26 : m === 2 ? 0 : 0.35;
    const padUp = next ? clampToTier(tier, next, dir * padFraction * tier.a, tier.front - STRIP + 1.4) : null;
    const prev = tiers[index - 1];
    let landUp: Spot;
    let padDown: Spot | null = null;
    if (prev?.padUp) {
      landUp = clampToTier(tier, next, prev.padUp.x, tier.front - 1.3);
      const side = landUp.x < 0 ? -1 : 1;
      const candidates = [2.8, 2.4, 2, -2.8, -2.4].map((offset) => clampToTier(tier, next, landUp.x + side * offset, tier.front - 1.5));
      const crowd: Circle[] = [...stones.map((spot) => ({ ...spot, r: 0.75 })), { ...landUp, r: 0.85 }];
      padDown = candidates.find((spot) => crowd.every((other) => Math.hypot(other.x - spot.x, other.z - spot.z) >= other.r + 1.1)) ?? candidates[0];
      prev.landDown = clampToTier(prev.tier, tier, prev.padUp.x, prev.padUp.z + 1.9);
    } else {
      landUp = clampToTier(tier, next, stones[0]?.x ?? 0, tier.front - 1.3);
    }
    const chest = clampToTier(tier, next, dir * 0.75 * tier.a, tier.front - 1.5);
    const layout: TierLayout = { tier, dir, steps, stones, padUp, padDown, landUp, landDown: null, chest, path: [] };
    tiers.push(layout);
    steps.forEach((step, j) => { stepTier[step] = index; stepSpot[step] = stones[j]; });
  }
  const summit = tiers[count];
  const gate = { x: summit.tier.cx, z: summit.tier.cz - summit.tier.b + 1.6, y: summit.tier.y };
  const gateStand = { x: gate.x, z: gate.z + 2.8 };
  for (const l of tiers) {
    l.path = l.tier.summit ? [l.landUp, gateStand] : [l.landUp, ...l.stones, ...(l.padUp ? [l.padUp] : [])];
  }
  return { tiers, count, stepTier, stepSpot, gate, gateStand };
}

// ---------------------------------------------------------------------------------------------------------------------
// Spots for decoration

/** Things that must stay clear: stones, platforms, arrivals and the chest. */
export function tierSpecials(l: TierLayout): Circle[] {
  const list: Circle[] = l.stones.map((spot) => ({ ...spot, r: 0.75 }));
  if (l.padUp) list.push({ ...l.padUp, r: 1.15 });
  if (l.padDown) list.push({ ...l.padDown, r: 1.15 });
  list.push({ ...l.landUp, r: 0.85 });
  if (l.landDown) list.push({ ...l.landDown, r: 0.85 });
  if (!l.tier.summit) list.push({ ...l.chest, r: 0.95 });
  // The gatehouse on the summit: stairs and braziers in front of the rock.
  if (l.tier.summit) list.push({ x: l.tier.cx, z: l.tier.cz - l.tier.b + 2.2, r: 3.3 });
  return list;
}

export function distToPath(path: Spot[], x: number, z: number): number {
  let best = Infinity;
  for (let index = 0; index < path.length - 1; index += 1) {
    const a = path[index];
    const b = path[index + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / length2));
    best = Math.min(best, Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)));
  }
  return best;
}

export type SpotZone = "any" | "back" | "sides" | "front";

/** Is a decoration of radius r fine at this point of a terrace: on the top, off the next wall, off the special places and the sand path. */
export function isFreeAt(layout: TrailLayout, tier: number, x: number, z: number, r: number, options: { edge?: number; pathGap?: number } = {}): boolean {
  const l = layout.tiers[tier];
  const t = l.tier;
  const next = layout.tiers[tier + 1]?.tier ?? null;
  if (!insideTier(t, x, z, -(options.edge ?? 0.7))) return false;
  if (next && insideTier(next, x, z, r + 0.5)) return false;
  if (tierSpecials(l).some((spot) => Math.hypot(spot.x - x, spot.z - z) < spot.r + r + 0.1)) return false;
  if (!t.summit && distToPath(l.path, x, z) < r + (options.pathGap ?? 0.9)) return false;
  return true;
}

/**
 * A random spot for a decoration of radius r on a terrace: free (see isFreeAt) and clear of whatever else is in `avoid`.
 * Null when nothing fits after some tries.
 */
export function freeSpot(layout: TrailLayout, tier: number, rng: () => number, options: { r: number; edge?: number; zone?: SpotZone; avoid?: Circle[]; tries?: number; pathGap?: number }): Spot | null {
  const t = layout.tiers[tier].tier;
  const zone = options.zone ?? "any";
  for (let attempt = 0; attempt < (options.tries ?? 60); attempt += 1) {
    const x = t.cx + (rng() * 2 - 1) * t.a;
    const z = t.cz - t.b + rng() * 2 * t.b;
    const side = Math.abs(x - t.cx) >= 0.62 * t.a;
    const back = z <= t.front - STRIP + 2.4;
    if (zone === "sides" && !side) continue;
    if (zone === "back" && !back && !side) continue;
    if (zone === "front" && z < t.front - 2.4) continue;
    if (!isFreeAt(layout, tier, x, z, options.r, { edge: options.edge, pathGap: options.pathGap })) continue;
    if (options.avoid?.some((spot) => Math.hypot(spot.x - x, spot.z - z) < spot.r + options.r)) continue;
    return { x, z };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Where you can go

export type Pos = { tier: number; x: number; z: number };
export type Leg = { kind: "walk"; tier: number; x: number; z: number; step?: number } | { kind: "launch"; from: number; to: number };

/** Per terrace: are all its steps done (a platform goes up only from such a terrace). */
export function tierDoneFlags(steps: TrailStep[], layout: TrailLayout): boolean[] {
  return layout.tiers.map((l) => l.steps.every((step) => steps[step]?.state === "done"));
}

/** The highest terrace you can stand on: the one of the current step, or the summit when everything is done. */
export function trailMaxTier(steps: TrailStep[], layout: TrailLayout): number {
  const current = steps.findIndex((step) => step.state === "current");
  return current >= 0 ? layout.stepTier[current] : layout.tiers.length - 1;
}

export function canGoUp(layout: TrailLayout, done: boolean[], tier: number): boolean {
  return Boolean(layout.tiers[tier]?.padUp) && Boolean(done[tier]);
}

export function launchLanding(layout: TrailLayout, from: number, to: number): Spot {
  const l = layout.tiers[to];
  return to > from ? l.landUp : l.landDown ?? l.landUp;
}

/**
 * The legs of a trip: walk to a platform, launch, walk to the next platform... and finally walk to the goal. A trip
 * upwards stops at the platform of a terrace that is not done yet (`blockedAt`), because that platform is asleep.
 */
export function planRoute(layout: TrailLayout, done: boolean[], start: Pos, goal: Pos): { legs: Leg[]; blockedAt: number | null } {
  const legs: Leg[] = [];
  let tier = start.tier;
  const target = Math.max(0, Math.min(layout.tiers.length - 1, goal.tier));
  while (tier < target) {
    const l = layout.tiers[tier];
    if (!l.padUp) break;
    legs.push({ kind: "walk", tier, x: l.padUp.x, z: l.padUp.z });
    if (!canGoUp(layout, done, tier)) return { legs, blockedAt: tier };
    legs.push({ kind: "launch", from: tier, to: tier + 1 });
    tier += 1;
  }
  while (tier > target) {
    const l = layout.tiers[tier];
    if (!l.padDown) break;
    legs.push({ kind: "walk", tier, x: l.padDown.x, z: l.padDown.z });
    legs.push({ kind: "launch", from: tier, to: tier - 1 });
    tier -= 1;
  }
  legs.push({ kind: "walk", tier, x: goal.x, z: goal.z });
  return { legs, blockedAt: null };
}

/** The trip that shows the steps done since the last visit: a walk over each stone in turn. */
export function planIntro(layout: TrailLayout, done: boolean[], fromStep: number, toStep: number): Leg[] {
  const legs: Leg[] = [];
  let pos: Pos = { tier: layout.stepTier[fromStep], x: layout.stepSpot[fromStep].x, z: layout.stepSpot[fromStep].z };
  for (let step = fromStep + 1; step <= toStep; step += 1) {
    const goal: Pos = { tier: layout.stepTier[step], x: layout.stepSpot[step].x, z: layout.stepSpot[step].z };
    const { legs: part } = planRoute(layout, done, pos, goal);
    const last = part[part.length - 1];
    if (last.kind === "walk") last.step = step;
    legs.push(...part);
    pos = goal;
  }
  return legs;
}

export type PadKind = "up" | "down";

export function padAt(l: TierLayout, x: number, z: number, radius = PAD_TRIGGER): PadKind | null {
  if (l.padUp && Math.hypot(l.padUp.x - x, l.padUp.z - z) <= radius) return "up";
  if (l.padDown && Math.hypot(l.padDown.x - x, l.padDown.z - z) <= radius) return "down";
  return null;
}

/** Step whose stone the point is on, or -1. */
export function stoneAt(l: TierLayout, x: number, z: number, radius = STONE_TRIGGER): number {
  for (let j = 0; j < l.stones.length; j += 1) {
    if (Math.hypot(l.stones[j].x - x, l.stones[j].z - z) <= radius) return l.steps[j];
  }
  return -1;
}

// ---------------------------------------------------------------------------------------------------------------------
// The gate: the next Core level

export const MAX_LEVEL = 40;

export type GateState = {
  /** The level behind the gate. */
  level: number;
  /** Core needed for that level. */
  need: number;
  /** Core the person has. */
  have: number;
  /** 0..1: how far the Core is from the previous level's size to the one behind the gate. */
  progress: number;
  open: boolean;
};

/** What the gate says: the next level, the Core it takes and how far the Core has come. */
export function gateState(input: { level: number; balance: number }): GateState {
  const level = Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number.isFinite(input.level) ? input.level : 0)));
  const target = Math.min(MAX_LEVEL, level + 1);
  const need = coreForLevel(target);
  const from = coreForLevel(level);
  const have = Math.max(0, Number.isFinite(input.balance) ? input.balance : 0);
  const open = level >= MAX_LEVEL || have >= need;
  const progress = open ? 1 : Math.max(0, Math.min(1, (have - from) / Math.max(1e-9, need - from)));
  return { level: target, need, have, progress, open };
}

/** A short money label for signs: $7.5, $16, $1.2K. */
export function trailMoney(value: number): string {
  const v = Math.max(0, Number.isFinite(value) ? value : 0);
  const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)));
  if (v >= 1e9) return "$" + trim(v / 1e9, 1) + "B";
  if (v >= 1e6) return "$" + trim(v / 1e6, 1) + "M";
  if (v >= 1e3) return "$" + trim(v / 1e3, 1) + "K";
  if (v >= 100) return "$" + Math.round(v);
  return "$" + trim(v, 2);
}

// ---------------------------------------------------------------------------------------------------------------------
// Looks

export type Biome = {
  key: "meadow" | "grove" | "highland" | "crystal" | "summit";
  grass: string;
  grassDry: string;
  rock: string;
  rockDark: string;
  path: string;
  /** Colours of the small slimes that live here. */
  slime: string[];
};

const BIOMES: Biome[] = [
  { key: "meadow", grass: "#7ccf5c", grassDry: "#b9d96a", rock: "#b3a898", rockDark: "#7d7468", path: "#ecd9a4", slime: ["#59d78a", "#7be0a0"] },
  { key: "grove", grass: "#4faf5a", grassDry: "#8fc65f", rock: "#a39a8e", rockDark: "#6c665c", path: "#e2cf9c", slime: ["#43c9b8", "#6ad7ff"] },
  { key: "highland", grass: "#b5c158", grassDry: "#dbc46a", rock: "#c2ab8c", rockDark: "#85705a", path: "#f0dcae", slime: ["#ffa94d", "#ffc16b"] },
  { key: "crystal", grass: "#7fd6c4", grassDry: "#bfeadf", rock: "#a9b4c8", rockDark: "#6d7a93", path: "#e3ecf4", slime: ["#b387ff", "#d3a8ff"] }
];
const SUMMIT_BIOME: Biome = { key: "summit", grass: "#9fe0a8", grassDry: "#e8efd0", rock: "#e4dfd4", rockDark: "#a8a196", path: "#fff3d0", slime: ["#ffd46b"] };

export function biomeFor(tier: number, summit: boolean): Biome {
  return summit ? SUMMIT_BIOME : BIOMES[tier % BIOMES.length];
}

const STOPS = ["#5b5cff", "#3f8cff", "#2fc4e0", "#2fd39a", "#55cf5a", "#ffb347", "#ff8a3d", "#ffd27a"];

/** Stone colour along the path: blue at the start, through green, to warm gold at the gate. */
export function trailColor(index: number, count: number): string {
  const t = count <= 1 ? 0 : index / (count - 1);
  const scaled = t * (STOPS.length - 1);
  const low = Math.floor(scaled);
  const high = Math.min(STOPS.length - 1, low + 1);
  const k = scaled - low;
  const parse = (hex: string) => [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
  const a = parse(STOPS[low]);
  const b = parse(STOPS[high]);
  return `#${a.map((value, channel) => Math.round(value + (b[channel] - value) * k).toString(16).padStart(2, "0")).join("")}`;
}

export const TRAIL_SEEN_KEY = "oa.trail.seen";
export const TRAIL_HINT_KEY = "oa.trail.hint";

const TEXT = {
  ru: {
    title: "Тропа роста",
    stepOf: "Шаг {n} из {m}",
    tierOf: "Терраса {n} из {m}",
    summit: "Вершина",
    allDone: "Путь пройден",
    hint: "Тапни по земле, и герой пойдёт. Светящаяся платформа поднимает на следующую террасу.",
    done: "Шаг {n} · пройден",
    current: "Шаг {n} · сейчас",
    ahead: "Шаг {n} · впереди",
    aheadNote: "Откроется, когда пройдёшь шаг {n}.",
    reward: "+{amount} в ядро",
    walletReward: "+{amount} в кошелёк",
    open: "Открыть задание",
    goHere: "Идти сюда",
    gate: "Врата · уровень {n}",
    gateNote: "Пройдено {done} из {total} шагов. Каждый шаг растит ядро и приближает следующий уровень.",
    gateDone: "Все шаги пройдены. Дальше новые задания на «Тропах».",
    gateSign: "Уровень {n}",
    gateSignNeed: "{have} из {need}",
    gateSignOpen: "Врата открыты",
    gateNeed: "Проход откроется, когда ядро дорастёт до {need}. Сейчас {have}. Ядро растёт от заданий, пополнений и дохода по дням.",
    gateOpenNote: "Ядро доросло до {need}, уровень {n} открыт. Новые задания ждут в списке.",
    openCore: "Открыть ядро",
    toCurrent: "К текущему шагу",
    close: "Закрыть",
    noGl: "Этот телефон не показывает 3D. Тропа есть на карте «Пути».",
    open3d: "Тропа роста",
    padLockedTitle: "Платформа спит",
    padLockedNote: "Осталось шагов на этой террасе: {n}. Пройди их, и платформа включится.",
    padReadyTitle: "Платформа готова",
    padReadyNote: "Постой на ней секунду, и она поднимет тебя выше.",
    padDownTitle: "Спуск вниз",
    padDownNote: "Постой на платформе, и вернёшься на террасу ниже.",
    chestTitle: "Сундук дня",
    chestNote: "Награда дня уже ждёт.",
    chestOpen: "Открыть сундук",
    chestDecorTitle: "Сундучок-украшение",
    chestDecorNote: "Внутри одни блёстки. Настоящие награды дают задания и сундук дня.",
    overview: "Вся гора",
    followHero: "К герою"
  },
  en: {
    title: "Growth trail",
    stepOf: "Step {n} of {m}",
    tierOf: "Terrace {n} of {m}",
    summit: "The summit",
    allDone: "Path complete",
    hint: "Tap the ground and the hero walks. A glowing platform lifts you to the next terrace.",
    done: "Step {n} · done",
    current: "Step {n} · now",
    ahead: "Step {n} · ahead",
    aheadNote: "Opens after step {n}.",
    reward: "+{amount} to Core",
    walletReward: "+{amount} to Wallet",
    open: "Open the task",
    goHere: "Walk here",
    gate: "Gate · level {n}",
    gateNote: "{done} of {total} steps done. Every step grows your Core and brings the next level closer.",
    gateDone: "All steps done. New tasks wait on «Trails».",
    gateSign: "Level {n}",
    gateSignNeed: "{have} of {need}",
    gateSignOpen: "The gate is open",
    gateNeed: "The passage opens when your Core grows to {need}. Now {have}. Core grows from tasks, top-ups and daily income.",
    gateOpenNote: "Your Core reached {need}: level {n} is open. New tasks wait in the list.",
    openCore: "Open the Core",
    toCurrent: "To the current step",
    close: "Close",
    noGl: "This phone can't show 3D. The trail is on the Path map.",
    open3d: "Growth trail",
    padLockedTitle: "The platform sleeps",
    padLockedNote: "Steps left on this terrace: {n}. Finish them and the platform wakes up.",
    padReadyTitle: "The platform is ready",
    padReadyNote: "Stand on it for a second and it lifts you higher.",
    padDownTitle: "Way down",
    padDownNote: "Stand on the platform to return to the terrace below.",
    chestTitle: "Chest of the day",
    chestNote: "Today's reward is waiting.",
    chestOpen: "Open the chest",
    chestDecorTitle: "A decorative chest",
    chestDecorNote: "Only sparkles inside. Real rewards come from tasks and the daily chest.",
    overview: "Whole mountain",
    followHero: "Back to the hero"
  }
} as const;

export type TrailTextKey = keyof (typeof TEXT)["ru"];

export function trailUi(key: TrailTextKey, locale: string, values: Record<string, string | number> = {}): string {
  const table = locale === "ru" ? TEXT.ru : TEXT.en;
  return Object.entries(values).reduce<string>((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), table[key]);
}
