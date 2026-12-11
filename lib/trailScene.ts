/**
 * «Тропа роста» (components/TrailScene3D.tsx, docs/IMMERSIVE_SCENES_PLAN.md scene 1): the ladder of Core levels as the
 * terraces of a floating mountain. A terrace is one Core level and carries the stones of its quests; you walk freely on
 * a terrace, and a platform at its end lifts you to the next level once the Core has grown to that level's size. Pure
 * layout, walking and routing, so scripts/verify-trail-scene.mjs runs it directly. Which quest stands on which terrace
 * is lib/trailLadder.ts.
 */

import { coreForLevel } from "./wishPrice.ts";

/** done: lit; current: the quest the person is on now; open: can be taken or is already taken; ahead: locked for now. */
export type TrailStepState = "done" | "current" | "open" | "ahead";
/** path: a numbered step of the guided path; side: any other task. */
export type TrailStepKind = "path" | "side";
/** Why a stone is locked: the Core level, an earlier path step, a number of finished tasks, or something else. */
export type TrailLock = "level" | "step" | "tasks" | "other";
export type TrailStep = {
  id: string;
  title: string;
  reward: number | null;
  wallet: number | null;
  state: TrailStepState;
  kind: TrailStepKind;
  /** The terrace the stone stands on. */
  tier: number;
  /** 1-based number on the guided path (path stones only). */
  pathNo: number | null;
  /** The Core level the task belongs to. */
  level: number;
  /** Already taken. */
  taken: boolean;
  /** Not taken yet and the server lets the person take it now. */
  canTake: boolean;
  lock: TrailLock | null;
  /** A level lock: the level that opens the task. */
  needLevel: number | null;
  /** A step lock: the path step to start first. */
  needStep: number | null;
  /** A tasks lock: how many more finished tasks open it. */
  needTasks: number | null;
};
/** What the layout needs to know about a stone: the terrace and the row it goes to. */
export type StepSlot = Pick<TrailStep, "tier" | "kind">;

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

/** Terraces with stones in one chapter of the mountain; the summit with the gate stands on top of them. */
export const TIER_COUNT = 4;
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
  /** Which way the road of path stones runs along the terrace: it snakes up the mountain. */
  dir: 1 | -1;
  /** Indices of the steps standing here: the road (path) stones first, then the side stones. */
  steps: number[];
  stones: Spot[];
  /** How many of `stones` are on the road. */
  road: number;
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

const tierWidth = (index: number) => Math.max(7.8, 12 - index * 1.2);

function makeTier(index: number, count: number): Tier {
  const summit = index >= count;
  const front = 4.5 - index * STRIP;
  const a = summit ? Math.max(4.4, tierWidth(count - 1) - 1.6) : tierWidth(index);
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

/** How many stones fit a terrace: its road of path stones and its row of side stones. */
export function trailCapacity(): { road: number; side: number } {
  return { road: 6, side: 5 };
}

// Rows of a terrace, as distances behind its front edge: the arrival and the chest in front, the road, then the side
// stones with the platform at the back.
const FRONT_ROW = 0.95;
const ROAD_ROW = 2.75;
const SIDE_ROW = 4.8;

type Spec = { spot: Spot; r: number };
const apart = (spot: Spot, r: number, others: Spec[], gap: number) => others.every((other) => Math.hypot(other.spot.x - spot.x, other.spot.z - spot.z) >= other.r + r + gap);

/**
 * The layout of the mountain for the given stones (sorted by terrace, path stones first on each terrace). Every
 * terrace has a road of numbered path stones across its middle, side stones in a row behind it, the platform up at the
 * back, and in front the place you land, the platform down and the chest. All special places keep their distance, which
 * scripts/verify-trail-scene.mjs checks for every number of stones.
 */
export function trailLayout(slots: StepSlot[], tierCount = TIER_COUNT): TrailLayout {
  const count = tierCount;
  const tiers: TierLayout[] = [];
  const stepTier: number[] = slots.map((slot) => slot.tier);
  const stepSpot: Spot[] = slots.map(() => ({ x: 0, z: 0 }));
  const cap = trailCapacity();
  for (let index = 0; index <= count; index += 1) {
    const tier = makeTier(index, count);
    const next = index < count ? makeTier(index + 1, count) : null;
    const dir: 1 | -1 = index % 2 === 0 ? 1 : -1;
    const mine = tier.summit ? [] : slots.map((slot, i) => ({ slot, i })).filter(({ slot }) => slot.tier === index);
    const roadIds = mine.filter(({ slot }) => slot.kind === "path").map(({ i }) => i).slice(0, cap.road);
    const sideIds = mine.filter(({ slot }) => slot.kind !== "path").map(({ i }) => i).slice(0, cap.side);
    const a = tier.a;
    const front = tier.front;
    const m = roadIds.length;

    // The road runs from the arrival side to the platform side, centred on the terrace.
    const spacing = m > 1 ? Math.min(0.37 * a, (1.48 * a) / (m - 1)) : 0;
    const amp = spacing >= 2.6 ? 0.28 : spacing >= 2.1 ? 0.18 : 0;
    const roadStones: Spot[] = roadIds.map((_, j) => {
      const x = dir * (j - (m - 1) / 2) * spacing - dir * (m === 1 ? 0.12 * a : 0);
      return clampToTier(tier, next, x, front - ROAD_ROW + (j % 2 === 0 ? -amp : amp));
    });

    const prev = tiers[index - 1];
    const landRow = front - FRONT_ROW;
    // The side stones sit in a row at the back, on both sides of the platform; the platform leaves room for them.
    const sideSlotsFor = (padX: number | null): number[] => {
      const found: number[] = [];
      for (let n = 0; n <= 14; n += 1) {
        const x = (n % 2 === 0 ? 1 : -1) * Math.ceil(n / 2) * 2.0;
        if (Math.abs(x) > 0.88 * a) continue;
        if (padX !== null && Math.abs(x - padX) < 2.2) continue;
        found.push(x);
      }
      return found;
    };
    // The platform up: at the back, away from the road stones, and where the spot below the platform is clear too.
    let padUp: Spot | null = null;
    if (next) {
      // From the middle of the terrace outwards, preferring a platform a little behind the middle.
      const xs = roadStones.map((stone) => stone.x).sort((p, q) => p - q);
      const gaps = xs.slice(1).map((x, i) => (x + xs[i]) / 2).filter((x) => Math.abs(x) <= 0.52 * a);
      const fractions: number[] = [];
      for (let f = 0.06; f <= 0.5001; f += 0.02) fractions.push(dir * f * a);
      const candidates = [...gaps, ...fractions].sort((p, q) => Math.abs(p - dir * 0.3 * a) - Math.abs(q - dir * 0.3 * a));
      const place = (x: number) => clampToTier(tier, next, x, front - SIDE_ROW - 0.1);
      const clearOfRoad = (x: number) => {
        const spot = place(x);
        const below = clampToTier(tier, next, x, spot.z + 1.9);
        return roadStones.every((stone) => Math.hypot(stone.x - spot.x, stone.z - spot.z) >= 2.0 && Math.hypot(stone.x - below.x, stone.z - below.z) >= 1.24);
      };
      const x = candidates.find((value) => clearOfRoad(value) && sideSlotsFor(place(value).x).length >= sideIds.length)
        ?? candidates.find(clearOfRoad)
        ?? candidates[0];
      padUp = place(x);
    }

    // Where you land coming up (on terrace 0: where you start).
    const landUp = clampToTier(tier, next, prev?.padUp ? prev.padUp.x : -dir * 0.34 * a, landRow);
    if (prev?.padUp) prev.landDown = clampToTier(prev.tier, tier, prev.padUp.x, prev.padUp.z + 1.9);

    // The ones closest to the start side first, so the row grows from the arrival.
    const sideSpots: Spot[] = [];
    if (sideIds.length) {
      const startX = -dir * 0.3 * a;
      const slotsX = sideSlotsFor(padUp ? padUp.x : null).sort((p, q) => Math.abs(p - startX) - Math.abs(q - startX));
      const chosen = slotsX.slice(0, sideIds.length).sort((p, q) => dir * (p - q));
      chosen.forEach((x, j) => sideSpots.push(clampToTier(tier, next, x, front - SIDE_ROW + (j % 2 === 0 ? 0.15 : -0.15))));
    }

    const stones = [...roadStones, ...sideSpots];
    const steps = [...roadIds, ...sideIds];
    steps.forEach((step, j) => { stepSpot[step] = stones[j]; });

    // Front row: the platform down near the arrival, the chest at the far end, both clear of everything else.
    const placed: Spec[] = [
      ...stones.map((spot) => ({ spot, r: 0.62 })),
      ...(padUp ? [{ spot: padUp, r: 0.95 }] : []),
      { spot: landUp, r: 0.3 }
    ];
    const frontSpot = (x: number, r: number, others: Spec[]): Spot | null => {
      for (const dz of [0, 0.3, -0.3, 0.6]) {
        const spot = clampToTier(tier, next, x, landRow + dz);
        if (apart(spot, r, others, 0.5)) return spot;
      }
      return null;
    };
    let padDown: Spot | null = null;
    if (prev?.padUp) {
      const side = landUp.x < 0 ? -1 : 1;
      for (let offset = 2.4; offset <= 8.4 && !padDown; offset += 0.3) {
        padDown = frontSpot(landUp.x + side * offset, 0.95, placed) ?? frontSpot(landUp.x - side * offset, 0.95, placed);
      }
      padDown ??= clampToTier(tier, next, landUp.x + side * 2.8, landRow);
      placed.push({ spot: padDown, r: 0.95 });
    }
    // The chest at the far end, as far from the arrival as there is room.
    let chest: Spot | null = null;
    for (let f = 0.8; f >= 0.1 && !chest; f -= 0.04) chest = frontSpot(dir * f * a, 0.6, placed);
    chest ??= clampToTier(tier, next, dir * 0.78 * a, landRow);

    tiers.push({ tier, dir, steps, stones, road: m, padUp, padDown, landUp, landDown: null, chest, path: [] });
  }
  const summit = tiers[count];
  const gate = { x: summit.tier.cx, z: summit.tier.cz - summit.tier.b + 1.6, y: summit.tier.y };
  const gateStand = { x: gate.x, z: gate.z + 2.8 };
  for (const l of tiers) {
    l.path = l.tier.summit ? [l.landUp, gateStand] : [l.landUp, ...l.stones.slice(0, l.road), ...(l.padUp ? [l.padUp] : [])];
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

/** The terraces whose platform up works: the Core has grown to the level above (the summit has none). */
export function canGoUp(layout: TrailLayout, ready: boolean[], tier: number): boolean {
  return Boolean(layout.tiers[tier]?.padUp) && Boolean(ready[tier]);
}

export function launchLanding(layout: TrailLayout, from: number, to: number): Spot {
  const l = layout.tiers[to];
  return to > from ? l.landUp : l.landDown ?? l.landUp;
}

/**
 * The legs of a trip: walk to a platform, launch, walk to the next platform... and finally walk to the goal. A trip
 * upwards stops at the platform of a terrace whose platform is still asleep (`blockedAt`).
 */
export function planRoute(layout: TrailLayout, ready: boolean[], start: Pos, goal: Pos): { legs: Leg[]; blockedAt: number | null } {
  const legs: Leg[] = [];
  let tier = start.tier;
  const target = Math.max(0, Math.min(layout.tiers.length - 1, goal.tier));
  while (tier < target) {
    const l = layout.tiers[tier];
    if (!l.padUp) break;
    legs.push({ kind: "walk", tier, x: l.padUp.x, z: l.padUp.z });
    if (!canGoUp(layout, ready, tier)) return { legs, blockedAt: tier };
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

export type TourStop = Pos & { step?: number };

/**
 * A trip through several places in turn (the stones done since the last visit, then the place the hero ends at): the
 * legs of each stretch, and the last walk of a stop remembers its stone so the stone lights up when the hero arrives.
 */
export function planTour(layout: TrailLayout, ready: boolean[], from: Pos, stops: TourStop[]): Leg[] {
  const legs: Leg[] = [];
  let pos: Pos = from;
  for (const stop of stops) {
    const { legs: part } = planRoute(layout, ready, pos, stop);
    const last = part[part.length - 1];
    if (last?.kind === "walk" && stop.step !== undefined) last.step = stop.step;
    legs.push(...part);
    pos = stop;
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

/** What the gate on the summit says: the level behind it, the Core it takes and how far the Core has come. */
export function gateAt(input: { target: number; level: number; balance: number }): GateState {
  const target = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number.isFinite(input.target) ? input.target : 1)));
  const level = Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number.isFinite(input.level) ? input.level : 0)));
  const need = coreForLevel(target);
  const from = coreForLevel(target - 1);
  const have = Math.max(0, Number.isFinite(input.balance) ? input.balance : 0);
  const open = level >= target || (level >= MAX_LEVEL) || have >= need;
  const progress = open ? 1 : Math.max(0, Math.min(1, (have - from) / Math.max(1e-9, need - from)));
  return { level: target, need, have, progress, open };
}

/** The gate for the next Core level of someone at `level`. */
export function gateState(input: { level: number; balance: number }): GateState {
  const level = Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number.isFinite(input.level) ? input.level : 0)));
  return gateAt({ target: Math.min(MAX_LEVEL, level + 1), level, balance: input.balance });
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

export const TRAIL_SEEN_KEY = "oa.trail.seen2";
export const TRAIL_HINT_KEY = "oa.trail.hint";

const TEXT = {
  ru: {
    title: "Тропа роста",
    levelOf: "Уровень {n}",
    summit: "Вершина",
    coreNext: "Ядро {have} из {need}",
    coreMax: "Ядро {have} · высший уровень",
    chapter: "Уровни {a}–{b}",
    hint: "Тапни по земле, и герой пойдёт. Камни — задания, их можно взять тут же. Платформа поднимает выше, когда ядро дорастёт до уровня.",
    stepDone: "Шаг {n} · пройден",
    stepCurrent: "Шаг {n} · сейчас",
    stepOpen: "Шаг {n} · можно взять",
    stepTaken: "Шаг {n} · взят",
    stepAhead: "Шаг {n} · впереди",
    taskDone: "Задание · пройдено",
    taskCurrent: "Задание · сейчас",
    taskOpen: "Задание · можно взять",
    taskTaken: "Задание · взято",
    taskAhead: "Задание · впереди",
    lockLevel: "Откроется на уровне {n}: нужно ядро {need}, сейчас {have}.",
    lockStep: "Откроется, когда начнёшь шаг {n}.",
    lockTasks: "Откроется, когда выполнишь ещё заданий: {n}.",
    lockOther: "Пока закрыто. Условия написаны в самом задании.",
    reward: "+{amount} в ядро",
    walletReward: "+{amount} в кошелёк",
    take: "Взять задание",
    taking: "Беру…",
    taken: "Задание взято. Теперь оно в твоём списке.",
    takeFailed: "Не получилось взять задание. Открой его: там видно, что мешает.",
    open: "Открыть задание",
    allTasks: "Все задания",
    allTasksMore: "Все задания · ещё {n}",
    gate: "Врата · уровень {n}",
    gateSign: "Уровень {n}",
    gateSignNeed: "{have} из {need}",
    gateSignOpen: "Врата открыты",
    gateNeed: "Проход откроется, когда ядро дорастёт до {need}. Сейчас {have}. Ядро растёт от заданий, пополнений и дохода по дням.",
    gateOpenNote: "Ядро доросло до {need}, уровень {n} открыт. Новые задания ждут в списке.",
    gateEnter: "Ты уже на уровне {level}. За вратами следующая глава горы: уровни {a}–{b}.",
    enterChapter: "Войти в следующую главу",
    chapterBack: "К прошлой главе",
    chapterNow: "К текущей главе",
    openCore: "Открыть ядро",
    toCurrent: "К текущему шагу",
    close: "Закрыть",
    noGl: "Этот телефон не показывает 3D. Тропа есть на карте «Пути».",
    open3d: "Тропа роста",
    padSleepTitle: "Платформа спит",
    padSleepNote: "Она поднимает на уровень {n} и просыпается, когда ядро дорастёт до {need}. Сейчас {have}. Ядро растёт от заданий, пополнений и дохода по дням.",
    padTagLevel: "Ур. {n}",
    padTagReady: "открыта",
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
    levelOf: "Level {n}",
    summit: "The summit",
    coreNext: "Core {have} of {need}",
    coreMax: "Core {have} · top level",
    chapter: "Levels {a}–{b}",
    hint: "Tap the ground and the hero walks. Stones are tasks and you can take them right here. A platform lifts you higher once your Core reaches its level.",
    stepDone: "Step {n} · done",
    stepCurrent: "Step {n} · now",
    stepOpen: "Step {n} · can be taken",
    stepTaken: "Step {n} · taken",
    stepAhead: "Step {n} · ahead",
    taskDone: "Task · done",
    taskCurrent: "Task · now",
    taskOpen: "Task · can be taken",
    taskTaken: "Task · taken",
    taskAhead: "Task · ahead",
    lockLevel: "Opens at level {n}: needs a Core of {need}, now {have}.",
    lockStep: "Opens once you start step {n}.",
    lockTasks: "Opens after {n} more finished tasks.",
    lockOther: "Closed for now. The conditions are in the task itself.",
    reward: "+{amount} to Core",
    walletReward: "+{amount} to Wallet",
    take: "Take the task",
    taking: "Taking…",
    taken: "Task taken. It is in your list now.",
    takeFailed: "Could not take the task. Open it to see what is in the way.",
    open: "Open the task",
    allTasks: "All tasks",
    allTasksMore: "All tasks · {n} more",
    gate: "Gate · level {n}",
    gateSign: "Level {n}",
    gateSignNeed: "{have} of {need}",
    gateSignOpen: "The gate is open",
    gateNeed: "The passage opens when your Core grows to {need}. Now {have}. Core grows from tasks, top-ups and daily income.",
    gateOpenNote: "Your Core reached {need}: level {n} is open. New tasks wait in the list.",
    gateEnter: "You are already on level {level}. Behind the gate is the next chapter of the mountain: levels {a}–{b}.",
    enterChapter: "Enter the next chapter",
    chapterBack: "To the previous chapter",
    chapterNow: "To the current chapter",
    openCore: "Open the Core",
    toCurrent: "To the current step",
    close: "Close",
    noGl: "This phone can't show 3D. The trail is on the Path map.",
    open3d: "Growth trail",
    padSleepTitle: "The platform sleeps",
    padSleepNote: "It lifts you to level {n} and wakes when your Core grows to {need}. Now {have}. Core grows from tasks, top-ups and daily income.",
    padTagLevel: "Lv. {n}",
    padTagReady: "open",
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
