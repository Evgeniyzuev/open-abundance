/**
 * «Тропа роста» (components/TrailScene3D.tsx, docs/IMMERSIVE_SCENES_PLAN.md scene 1): the person's current Core level as
 * a floating mountain. The mountain has as many terraces (steps) as the level number (level 1: one, level 10: ten); the
 * Core grows from the size of the level to the size of the next one, and each step opens at its own size, every one
 * the same number of times bigger than the one before (`levelPlan`). You walk freely on a terrace, and a platform at its
 * end lifts you to the next step once the Core has grown to its size; the last platform leads to the gate of the next
 * level, and when the Core reaches it the whole mountain is built again for the new level. Pure layout, walking and
 * routing, so scripts/verify-trail-scene.mjs runs it directly. Which quest stands on the terrace is lib/trailLadder.ts.
 */

import { coreForLevel, levelForCore } from "./wishPrice.ts";

/** done: lit; current: the quest the person is on now; open: can be taken or is already taken; ahead: locked (the mountain shows none: only what can be done now). */
export type TrailStepState = "done" | "current" | "open" | "ahead";
/** path: a numbered step of the guided path; side: any other task. */
export type TrailStepKind = "path" | "side";
export type TrailStep = {
  friend?: "bee" | "owl" | "teamOwl";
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
  /** What the task is about and what it asks for (the quest's own words, clipped): the card of its monster says so. */
  about?: string;
  needs?: string;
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

/** The default number of terraces of a layout (the mountain of level 4); the summit with the gate stands on top of them. */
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
  /** Where you land coming up from the terrace below (on terrace 0: where you start). */
  landUp: Spot;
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

// Grow the explorable banks with both Core level and height. Saturate on tall
// mountains so the extra walk never dwarfs the original trail.
const tierWidth = (index: number, count: number) =>
  14 + 4 * (count - 1) / (count + 5) + 5 * index / (index + 5);

export function groveSpot(tier: Tier): Spot {
  return { x: -9.4, z: tier.front - 3.2 };
}

export function brookSpot(tier: Tier): Spot {
  return { x: tier.a - 3.25, z: tier.front - 3.7 };
}

// Same companion across visits and devices. Other residents vary by terrace.
export function trailTraits(owner: string, place: string) {
  let seed = 2166136261;
  for (const char of owner + "/" + place) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  const random = mulberry32(seed);
  return { species: Math.floor(random() * 3), hue: random(), size: 0.9 + random() * 0.2 };
}

function makeTier(index: number, count: number): Tier {
  const summit = index >= count;
  const front = 4.5 - index * STRIP;
  const a = summit ? tierWidth(count - 1, count) - 1.6 : tierWidth(index, count);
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
    // A compact centre keeps tasks within reach. Leave both wings for exploration.
    const a = Math.min(tier.a, 9.5);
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

    // Front row: the arrival and the chest at the far end, clear of everything else (there is no platform down: going down
    // is a jump off any edge, see dropSpots).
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
    // The chest at the far end, as far from the arrival as there is room.
    let chest: Spot | null = null;
    for (let f = 0.8; f >= 0.1 && !chest; f -= 0.04) chest = frontSpot(dir * f * a, 0.6, placed);
    chest ??= clampToTier(tier, next, dir * 0.78 * a, landRow);

    tiers.push({ tier, dir, steps, stones, road: m, padUp, landUp, chest, path: [] });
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
  list.push({ ...l.landUp, r: 0.85 });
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
export type Leg =
  | { kind: "walk"; tier: number; x: number; z: number; step?: number }
  | { kind: "launch"; from: number; to: number }
  /** A jump off the edge of a terrace onto the one below it, landing at x, z. */
  | { kind: "drop"; from: number; to: number; x: number; z: number };

/** The terraces whose platform up works: the Core has grown to the level above (the summit has none). */
export function canGoUp(layout: TrailLayout, ready: boolean[], tier: number): boolean {
  return Boolean(layout.tiers[tier]?.padUp) && Boolean(ready[tier]);
}

/** Where a platform puts you down: the arrival spot of the terrace above. */
export function launchLanding(layout: TrailLayout, to: number): Spot {
  return layout.tiers[to].landUp;
}

/** How far in front of the edge of a terrace the hero comes down on the one below. */
export const DROP_REACH = 1.7;
const DROP_SIDE = 0.88;

/**
 * Going down needs no platform: the hero jumps off the front edge of a terrace anywhere, at the place nearest to where he
 * is going, and lands on the strip of the terrace below. `edge` is the walkable edge point at `x` (kept off the corners of
 * the outline), `land` the walkable spot below it, a little in front of the wall.
 */
export function dropSpots(layout: TrailLayout, from: number, x: number, fromZ?: number): { edge: Spot; land: Spot } {
  const l = layout.tiers[from];
  const t = l.tier;
  const a = t.a - EDGE_MARGIN;
  const b = t.b - EDGE_MARGIN;
  const dx = Math.max(-DROP_SIDE * a, Math.min(DROP_SIDE * a, x - t.cx));
  const u = Math.abs(dx) / a;
  const edge = clampToTier(t, layout.tiers[from + 1]?.tier ?? null, t.cx + dx, t.cz + b * Math.pow(Math.max(0, 1 - Math.pow(u, SHAPE_N)), 1 / SHAPE_N));
  // A hero who stopped short of the edge (something in his way) still comes down in front of where he stands.
  const z = fromZ === undefined ? edge.z : Math.max(edge.z, fromZ);
  const land = clampToTier(layout.tiers[from - 1].tier, t, edge.x, z + DROP_REACH);
  return { edge, land };
}

/**
 * The legs of a trip: walk to a platform, launch, walk to the next platform... and finally walk to the goal. A trip
 * upwards stops at the platform of a terrace whose platform is still asleep (`blockedAt`). A trip downwards walks to the
 * edge nearest to the goal and drops onto the terrace below, as many times as it takes.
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
  // Down is always allowed: off the edge at the place nearest to the goal, onto the terrace below, and so on.
  while (tier > target) {
    const { edge, land } = dropSpots(layout, tier, goal.x);
    legs.push({ kind: "walk", tier, x: edge.x, z: edge.z });
    legs.push({ kind: "drop", from: tier, to: tier - 1, x: land.x, z: land.z });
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

export type PadKind = "up";

export function padAt(l: TierLayout, x: number, z: number, radius = PAD_TRIGGER): PadKind | null {
  return l.padUp && Math.hypot(l.padUp.x - x, l.padUp.z - z) <= radius ? "up" : null;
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

// ---------------------------------------------------------------------------------------------------------------------
// The steps of a level

/** The Core level the mountain shows: the server's level, or the balance's own when the balance is already ahead. */
export function trailLevel(level: number, balance: number): number {
  const given = Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number.isFinite(level) ? level : 0)));
  return Math.max(given, levelForCore(Math.max(0, Number.isFinite(balance) ? balance : 0)));
}

/** Never construct a personal scene from an unresolved profile or another account's snapshot. */
export function worldCore(userId: string | null, core: { user_id: string; balance: number | string; level: number | string } | null) {
  if (!userId || core?.user_id !== userId || core.balance == null || String(core.balance).trim() === "") return null;
  const balance = Number(core.balance);
  if (!Number.isFinite(balance) || balance < 0) return null;
  return { level: trailLevel(Number(core.level), balance), balance };
}

export type LevelPlan = {
  /** The Core level the mountain stands for. */
  level: number;
  /** Steps (terraces) on it: as many as the level number, level 0 has one. */
  count: number;
  /** The Core where the level begins. */
  from: number;
  /** The Core where the next level begins (the last level has nothing above and just doubles). */
  to: number;
  /** How many times bigger each step is than the one before: (to / from) ^ (1 / count). */
  ratio: number;
  /** The Core that opens each step: the first at the size of the level, every next one `ratio` times bigger. */
  needs: number[];
  /** The last level: there is no gate behind it. */
  top: boolean;
};

/**
 * The steps of a Core level. Level N has N steps; the Core grows from the size of the level to the size of the next one
 * (level 10: $1000 to $2000), and the steps divide that growth into equal multiples: for ten steps 2 ^ (1 / 10) = 1.0718
 * times each, so $1000, $1072, $1149, $1231, $1320, $1414, $1516, $1625, $1741, $1866 and the next level at $2000.
 */
export function levelPlan(levelInput: number): LevelPlan {
  const level = Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number.isFinite(levelInput) ? levelInput : 0)));
  const count = Math.max(1, level);
  const from = coreForLevel(level);
  const top = level >= MAX_LEVEL;
  const to = top ? from * 2 : coreForLevel(level + 1);
  // Level 0 begins at nothing: its only step is open from the start.
  const ratio = from > 0 ? Math.pow(to / from, 1 / count) : 1;
  const needs = Array.from({ length: count }, (_, index) => (from > 0 ? from * Math.pow(ratio, index) : 0));
  return { level, count, from, to, ratio, needs, top };
}

/** The Core the platform up from a step needs: the next step's size, and for the last step the size of the next level. */
export function padNeed(plan: LevelPlan, step: number): number {
  return step + 1 < plan.count ? plan.needs[step + 1] : plan.to;
}

/** The step the Core stands on: the highest one it has opened (0-based). */
export function stepFor(plan: LevelPlan, balance: number): number {
  const have = Math.max(0, Number.isFinite(balance) ? balance : 0);
  let step = 0;
  plan.needs.forEach((need, index) => { if (have + 1e-9 >= need) step = index; });
  return step;
}

export type TrailProgress = {
  plan: LevelPlan;
  /** The person's step, 0-based. */
  step: number;
  /** The Core the next platform needs. */
  nextNeed: number;
  /** The next platform leads to the gate of the next level (the person is on the last step). */
  toGate: boolean;
};

export function trailProgress(input: { level: number; balance: number }): TrailProgress {
  const plan = levelPlan(trailLevel(input.level, input.balance));
  const step = stepFor(plan, input.balance);
  return { plan, step, nextNeed: padNeed(plan, step), toGate: step === plan.count - 1 };
}

/** What a visit last saw: the tasks done, the level and the step the person stood on. */
export type TrailSeen = { done: string[]; level: number; step: number | null };

export const trailSeenKey = (userId: string | null | undefined) => `${TRAIL_SEEN_KEY}:${userId ?? "guest"}`;

export function parseTrailSeen(raw: string | null): TrailSeen | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { done?: unknown; level?: unknown; step?: unknown } | null;
    if (!parsed || !Array.isArray(parsed.done) || !Number.isFinite(Number(parsed.level))) return null;
    const step = parsed.step === undefined || parsed.step === null ? Number.NaN : Number(parsed.step);
    return { done: parsed.done.map(String), level: Number(parsed.level), step: Number.isFinite(step) ? Math.max(0, Math.floor(step)) : null };
  } catch {
    return null;
  }
}

/** What is new since the last visit: a new level (the mountain is built again), or a new step on the same level. */
export function trailNews(seen: TrailSeen | null, level: number, step: number): "level" | "step" | null {
  if (!seen) return null;
  if (seen.level < level) return "level";
  // A record from before steps were kept has no step: it counts as seen up to where the person is.
  if (seen.level === level && seen.step !== null && seen.step < step) return "step";
  return null;
}

/**
 * A level-up since the last visit: the level of the mountain that visit saw (or null when there is none). The scene shows
 * that mountain once more, walks the hero through its gate and only then builds the mountain of the new level.
 */
export function trailFarewell(seen: TrailSeen | null, level: number): number | null {
  if (!seen || !Number.isFinite(seen.level) || !Number.isFinite(level)) return null;
  const from = Math.max(0, Math.floor(seen.level));
  return from < level && from < MAX_LEVEL ? from : null;
}

export type TrailRounding = "nearest" | "up" | "down";

/** A short money label for signs: $7.5, $16, $1,072, $125K, $1.2M. Needs round up and balances down, so a sign never promises more. */
export function trailMoney(value: number, rounding: TrailRounding = "nearest"): string {
  const v = Math.max(0, Number.isFinite(value) ? value : 0);
  const fix = (n: number, digits: number) => {
    const k = 10 ** digits;
    const scaled = n * k;
    return (rounding === "up" ? Math.ceil(scaled - 1e-9) : rounding === "down" ? Math.floor(scaled + 1e-9) : Math.round(scaled)) / k;
  };
  const trim = (n: number, digits: number) => String(Number(fix(n, digits).toFixed(digits)));
  if (v >= 1e12) return "$" + trim(v / 1e12, 1) + "T";
  if (v >= 1e9) return "$" + trim(v / 1e9, 1) + "B";
  if (v >= 1e6) return "$" + trim(v / 1e6, 1) + "M";
  if (v >= 1e5) return "$" + trim(v / 1e3, 0) + "K";
  if (v >= 100) return "$" + fix(v, 0).toLocaleString("en-US");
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
    beeAsk: "Жужа ищет нектар. Выполняй задания в три разных дня, можно с перерывами.",
    beeWon: "У Жужи расцвёл цветок!",
    owlAsk: "Совёнок ждёт, когда ты поможешь новичку. После принятия задания новичку нужно завершить свою задачу.",
    owlTeam: "Помоги совёнку поднять флаг. Заверши первое командное задание.",
    owlWon: "Совёнок поднял флаг команды!",
    grove: "Роща",
    groveAsk: "Корни закрыли мой дом. Выполни задание, и тропинка откроется!",
    groveWait: "Я подожду здесь. Возвращайся, когда завершишь задание.",
    groveWin: "Ты спас Мохлика!",
    groveHome: "Корни расступились. Теперь мы друзья! Загляни ко мне под крону.",
    groveEnter: "Зайти в гости",
    brook: "К ручью",
    brookMist: "Туманчик",
    brookMoss: "Мохлик",
    brookFin: "Булька",
    brookAsk: "Выбери первое желание и заверши задание. Тогда из воды покажутся камни и мы доберёмся до свитка!",
    brookLocked: "Чтобы перейти ручей, сначала пройди предыдущие задания на Тропе.",
    brookFriend: "Первое желание выбрано! Твой новый друг нашёл свиток за ручьём.",
    brookUnroll: "Развернуть свиток",
    brookMap: "Тропа за ручьём",
    brookGoal: "Какой шаг к желанию «{title}» сделаешь сегодня?",
    brookNext: "Какой маленький шаг к желанию ты сделаешь сегодня?",
    brookOpen: "Открыть желание",
    brookWishes: "К желаниям",
    brookCrossed: "Переправа открыта",
    title: "Тропа роста",
    levelOf: "Уровень {n}",
    stepOf: "Ступенька {k}\u00A0из\u00A0{n}",
    summit: "Врата",
    coreNext: "Ядро {have}\u00A0· следующая ступенька с\u00A0{need}",
    coreLevel: "Ядро {have}\u00A0· уровень {n} с\u00A0{need}",
    coreMax: "Ядро {have}\u00A0· высший уровень",
    hint: "Тапни по земле, и герой пойдёт. Камни — задания, их можно взять тут же. Платформа поднимает на следующую ступеньку, когда ядро дорастёт до её порога.",
    stepDone: "Шаг {n} · пройден",
    stepCurrent: "Шаг {n} · сейчас",
    stepOpen: "Шаг {n} · можно взять",
    stepTaken: "Шаг {n} · взят",
    taskDone: "Задание · пройдено",
    taskCurrent: "Задание · сейчас",
    taskOpen: "Задание · можно взять",
    taskTaken: "Задание · взято",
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
    gateTop: "Это высший уровень. Выше только вершина.",
    gateBeyond: "За вратами откроется заданий: {n}.",
    openCore: "Открыть ядро",
    toCurrent: "К текущему шагу",
    close: "Закрыть",
    noGl: "Этот телефон не показывает 3D. Тропа есть на карте «Пути».",
    open3d: "Тропа роста",
    padSleepTitle: "Платформа спит",
    padSleepNote: "Она поднимает на следующую ступеньку и просыпается, когда ядро дорастёт до {need}. Сейчас {have}. Ядро растёт от заданий, пополнений и дохода по дням.",
    padSleepGate: "Она ведёт к вратам уровня {n} и просыпается, когда ядро дорастёт до {need}. Сейчас {have}. Ядро растёт от заданий, пополнений и дохода по дням.",
    padTagNow: "сейчас {have}",
    padTagStep: "ступенька {k}",
    padTagGate: "к вратам",
    padTagReady: "открыта",
    newLevel: "Новый уровень {n}! Гора обновилась: ступенек на ней теперь {count}.",
    newStep: "Открылась новая ступенька. Герой поднимается.",
    farewellTitle: "Уровень {n} открыт!",
    farewellSub: "Герой идёт к вратам. Потом гора обновится.",
    farewellGateSub: "ядро доросло до {need}",
    farewellSkip: "Пропустить",
    entryEyebrow: "Тропа роста · 3D",
    entryLine: "Уровень {n}\u00A0· ступенька {k}\u00A0из\u00A0{m}",
    entrySub: "Ядро {have}\u00A0· следующая ступенька с\u00A0{need}",
    entrySubGate: "Ядро {have}\u00A0· уровень {n} с\u00A0{need}",
    entryNewStep: "Новая ступенька!",
    entryNewLevel: "Новый уровень!",
    entryGo: "Открыть",
    entryLoading: "Открываю…",
    retry: "Повторить",
    entryFailed: "Не получилось открыть тропу. Попробуй ещё раз.",
    chestTitle: "Сундук дня",
    chestNote: "Награда дня уже ждёт.",
    chestOpen: "Открыть сундук",
    chestDecorTitle: "Сундучок-украшение",
    chestDecorNote: "Тут пусто, только блёстки. В других сундучках бывают вещи для рюкзака, а настоящие награды дают задания и сундук дня.",
    overview: "Вся гора",
    followHero: "К герою",
    pack: "Рюкзак",
    packCount: "Найдено {n} из\u00A0{m}",
    packTabHand: "В руки",
    packTabWear: "Одежда",
    packTip: "Нажми на вещь, чтобы взять или надеть. Нажми ещё раз, чтобы убрать.",
    packEmpty: "Пока пусто. Загляни на ступеньки и в сундучки: там лежат вещи.",
    packMore: "Новые находки откроются на следующих уровнях.",
    packOff: "Снять всё",
    heroTraveler: "Герой: путешественник",
    soundOn: "Включить звуки природы",
    shroomFound: "Гриб в рюкзаке. Всего: {total}",
    fishCaught: "Рыба поймана! Всего: {total}",
    needRod: "Для рыбалки возьми удочку в руки (рюкзак)",
    mushroomsName: "Грибы",
    fishName: "Рыба",
    soundOff: "Выключить звуки природы",
    packFound: "Найдено: {name}",
    metTitle: "Встречи",
    metNew: "Новая встреча: {name}",
    obstacleHere: "Преграда: {name}",
    obstacleGone: "Преграда ушла: {name}",
    beaconEmpty: "Загадай главное желание",
    tamedNow: "Приручён: {name}",
    tamedMany: "Приручено монстров: {n}",
    supplyGot: "расходник: {name}",
    supplyTea: "чай",
    supplyLantern: "фонарик",
    monsterTitle: "Монстр: {name}",
    monsterWin: "Чтобы победить: {text}",
    monsterWinDefault: "сделай задание по-настоящему, и монстр станет твоим",
    monsterNote: "Приручает только настоящее выполнение. Чай и фонарик ничего не засчитывают.",
    teaPour: "Налить чай ({n})",
    teaBrewing: "Чай ещё горячий: {time}. Самое время начать",
    teaDone: "Чай остыл. Начни прямо сейчас, хотя бы с двух минут",
    lanternLight: "Фонарик ({n})",
    lanternSteps: "Маленькие шаги (отметки только для тебя)",
    huntBag: "Чай: {tea} · Фонарик: {lantern}",
    packUnknown: "Ещё не найдено"
  },
  en: {
    beeAsk: "Buzz needs nectar. Complete tasks on three different days. Gaps are fine.",
    beeWon: "Buzz has a new flower!",
    owlAsk: "Help the owlet guide a newcomer. The newcomer needs to finish a task after you accept this quest.",
    owlTeam: "Help the owlet raise the flag. Complete your first team task.",
    owlWon: "The owlet raised the team flag!",
    grove: "Grove",
    groveAsk: "Roots are blocking my home. Finish this quest to clear the path!",
    groveWait: "I’ll wait here. Come back when you finish the quest.",
    groveWin: "Mossy is free!",
    groveHome: "The roots are gone. We’re friends now! Come under the canopy.",
    groveEnter: "Visit Mossy",
    brook: "Brook",
    brookMist: "Misty",
    brookMoss: "Mossy",
    brookFin: "Bubbles",
    brookAsk: "Choose your first wish and finish the quest. Stepping stones will rise from the water and we can reach the scroll!",
    brookLocked: "Complete the earlier quests on the trail to unlock this crossing.",
    brookFriend: "First wish chosen! Your new friend found a scroll across the brook.",
    brookUnroll: "Unroll scroll",
    brookMap: "Beyond the brook",
    brookGoal: "What step towards “{title}” will you take today?",
    brookNext: "What small step towards your wish will you take today?",
    brookOpen: "Open wish",
    brookWishes: "View wishes",
    brookCrossed: "Crossing open",
    title: "Growth trail",
    levelOf: "Level {n}",
    stepOf: "Step {k} of\u00A0{n}",
    summit: "The gate",
    coreNext: "Core {have}\u00A0· next step at\u00A0{need}",
    coreLevel: "Core {have}\u00A0· level {n} at\u00A0{need}",
    coreMax: "Core {have}\u00A0· top level",
    hint: "Tap the ground and the hero walks. Stones are tasks and you can take them right here. A platform lifts you to the next step once your Core reaches its size.",
    stepDone: "Step {n} · done",
    stepCurrent: "Step {n} · now",
    stepOpen: "Step {n} · can be taken",
    stepTaken: "Step {n} · taken",
    taskDone: "Task · done",
    taskCurrent: "Task · now",
    taskOpen: "Task · can be taken",
    taskTaken: "Task · taken",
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
    gateTop: "This is the top level. Only the summit is above.",
    gateBeyond: "Tasks that open behind the gate: {n}.",
    openCore: "Open the Core",
    toCurrent: "To the current step",
    close: "Close",
    noGl: "This phone can't show 3D. The trail is on the Path map.",
    open3d: "Growth trail",
    padSleepTitle: "The platform sleeps",
    padSleepNote: "It lifts you to the next step and wakes when your Core grows to {need}. Now {have}. Core grows from tasks, top-ups and daily income.",
    padSleepGate: "It leads to the gate of level {n} and wakes when your Core grows to {need}. Now {have}. Core grows from tasks, top-ups and daily income.",
    padTagNow: "now {have}",
    padTagStep: "step {k}",
    padTagGate: "to the gate",
    padTagReady: "open",
    newLevel: "New level {n}! The mountain is rebuilt: it has {count} steps now.",
    newStep: "A new step opened. The hero climbs up.",
    farewellTitle: "Level {n} unlocked!",
    farewellSub: "The hero walks to the gate. Then the mountain is rebuilt.",
    farewellGateSub: "Core reached {need}",
    farewellSkip: "Skip",
    entryEyebrow: "Growth trail · 3D",
    entryLine: "Level {n}\u00A0· step {k} of\u00A0{m}",
    entrySub: "Core {have}\u00A0· next step at\u00A0{need}",
    entrySubGate: "Core {have}\u00A0· level {n} at\u00A0{need}",
    entryNewStep: "A new step!",
    entryNewLevel: "A new level!",
    entryGo: "Open",
    entryLoading: "Opening…",
    retry: "Retry",
    entryFailed: "Could not open the trail. Try again.",
    chestTitle: "Chest of the day",
    chestNote: "Today's reward is waiting.",
    chestOpen: "Open the chest",
    chestDecorTitle: "A decorative chest",
    chestDecorNote: "Nothing in this one but sparkles. Other little chests may hold things for the backpack; real rewards come from tasks and the daily chest.",
    overview: "Whole mountain",
    followHero: "Back to the hero",
    pack: "Backpack",
    packCount: "Found {n} of\u00A0{m}",
    packTabHand: "In hand",
    packTabWear: "Clothes",
    packTip: "Tap a thing to take it or put it on. Tap again to put it away.",
    packEmpty: "Nothing yet. Look around the steps and in the little chests: things lie there.",
    packMore: "New finds open on the next levels.",
    packOff: "Take everything off",
    heroTraveler: "Hero: traveler",
    soundOn: "Turn nature sounds on",
    shroomFound: "Mushroom in the backpack. In all: {total}",
    fishCaught: "Fish caught! In all: {total}",
    needRod: "Take the fishing rod in hand to fish (backpack)",
    mushroomsName: "Mushrooms",
    fishName: "Fish",
    soundOff: "Turn nature sounds off",
    packFound: "Found: {name}",
    metTitle: "Meetings",
    metNew: "New meeting: {name}",
    obstacleHere: "Obstacle: {name}",
    obstacleGone: "Obstacle gone: {name}",
    beaconEmpty: "Make your main wish",
    tamedNow: "Tamed: {name}",
    tamedMany: "Monsters tamed: {n}",
    supplyGot: "supply: {name}",
    supplyTea: "tea",
    supplyLantern: "lantern",
    monsterTitle: "Monster: {name}",
    monsterWin: "To win: {text}",
    monsterWinDefault: "do the task for real and the monster will be yours",
    monsterNote: "Only really doing the task tames it. Tea and the lantern count nothing.",
    teaPour: "Pour tea ({n})",
    teaBrewing: "The tea is still hot: {time}. A good time to begin",
    teaDone: "The tea has cooled. Start right now, even with two minutes",
    lanternLight: "Lantern ({n})",
    lanternSteps: "Small steps (ticks are just for you)",
    huntBag: "Tea: {tea} · Lantern: {lantern}",
    packUnknown: "Not found yet"
  }
} as const;

export type TrailTextKey = keyof (typeof TEXT)["ru"];

export function trailUi(key: TrailTextKey, locale: string, values: Record<string, string | number> = {}): string {
  const table = locale === "ru" ? TEXT.ru : TEXT.en;
  return Object.entries(values).reduce<string>((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), table[key]);
}
