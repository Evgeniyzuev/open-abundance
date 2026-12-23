// pnpm test:trail-scene — «Тропа роста»: terraces, platforms, routes (lib/trailScene.ts) and the mountain of the current Core level (lib/trailLadder.ts).
import assert from "node:assert/strict";
import {
  groveSpot, brookSpot, trailTraits, DROP_REACH, MAX_LEVEL, TIER_COUNT, biomeFor, canGoUp, clampToTier, clampWalk, distToPath, dropSpots, freeSpot, gateAt, gateState, insideTier, launchLanding, levelPlan, mulberry32, padAt, padNeed, parseTrailSeen,
  planRoute, planTour, stepFor, stoneAt, tierEdgeZ, trailCapacity, trailColor, trailFarewell, trailLayout, trailLevel, trailMoney, trailNews, trailProgress, trailSeenKey, trailUi, vnoise, worldCore
} from "../lib/trailScene.ts";
import { BROOK_QUEST_ID, questRowsFromApi, buildLadder, farewellLadder, ladderSignature, ladderSlots, padTagsFor, trailSceneKey } from "../lib/trailLadder.ts";
import { TRAIL_MARK_KEY, TRAIL_PARK_LIMIT_MS, decideTrail, newTrailId, readTrailMark, trailMarked } from "../lib/trailReturn.ts";
import { bloomOf, bloomStage } from "../lib/wishBloom.ts";
import { islandPoints } from "../lib/islandPoints.ts";
import { CLEARED_DAYS, obstacleName, parseObstacle, settleObstacle } from "../lib/trailObstacle.ts";
import { EMPTY_TRAIL_STATE, cleanTrailState, mergeTrailState, sameTrailState } from "../lib/trailSync.ts";
import { TRAIL_ITEMS } from "../lib/trailPack.ts";
import { CREATURE_IDS, creatureId, creatureName, meet, parseJournal } from "../lib/trailJournal.ts";
import { lampDays } from "../lib/trailLamps.ts";
import { EMPTY_HUNT, SUPPLY_CAP, TEA_MS, addSupply, companionOf, heartsLeft, lightLantern, monsterKind, parseHunt, pourTea, smallSteps, supplyFor, tameDone, tickStep } from "../lib/trailHunt.ts";
import { SLOW_MS, SMOOTH_MS, SMOOTH_WINDOWS, TRAIL_PERF_TTL_MS, judgeWindow, lifeTier, parseTrailPerf } from "../lib/trailPerf.ts";
import { coreForLevel, levelForCore } from "../lib/wishPrice.ts";

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const cap = trailCapacity();

// ---------------------------------------------------------------------------------------------------------------------
// Layout: any number of stones on any terrace, every special place walkable and apart from the others.
const slotsFor = (counts) => counts.flatMap((c, tier) => [
  ...Array.from({ length: c.road }, () => ({ tier, kind: "path" })),
  ...Array.from({ length: c.side }, () => ({ tier, kind: "side" }))
]);
const checkLayout = (counts, label, tierCount = TIER_COUNT) => {
  const layout = trailLayout(slotsFor(counts), tierCount);
  assert.equal(layout.tiers.length, tierCount + 1, "terraces and the summit");
  assert.equal(layout.count, tierCount);
  layout.tiers.forEach((l, index) => {
    const next = layout.tiers[index + 1]?.tier ?? null;
    const specials = [
      ...l.stones.map((spot, j) => ({ name: `stone ${l.steps[j]}`, spot, r: 0.62 })),
      ...(l.padUp ? [{ name: "padUp", spot: l.padUp, r: 0.95 }] : []),
      { name: "landUp", spot: l.landUp, r: 0.3 },
      ...(l.tier.summit ? [] : [{ name: "chest", spot: l.chest, r: 0.6 }])
    ];
    specials.forEach(({ name, spot }) => {
      const fixed = clampToTier(l.tier, next, spot.x, spot.z);
      assert.ok(dist(fixed, spot) < 0.02, `${label} tier ${index}: ${name} is walkable (${spot.x.toFixed(2)}, ${spot.z.toFixed(2)})`);
      assert.ok(insideTier(l.tier, spot.x, spot.z), `${label} tier ${index}: ${name} on the terrace`);
    });
    for (let i = 0; i < specials.length; i += 1) {
      for (let j = i + 1; j < specials.length; j += 1) {
        const gap = dist(specials[i].spot, specials[j].spot) - specials[i].r - specials[j].r;
        assert.ok(gap > 0.3, `${label} tier ${index}: ${specials[i].name} / ${specials[j].name} apart (${gap.toFixed(2)})`);
      }
    }
    assert.equal(l.padUp === null, index === layout.count, "only the summit has no way up");
    assert.ok(!("padDown" in l) && !("landDown" in l), "no platform down: going down is a jump off any edge");
    assert.ok(l.path.length >= 2);
    assert.equal(l.steps.length, l.stones.length);
  });
  layout.stepTier.forEach((tier, step) => assert.ok(layout.tiers[tier].steps.includes(step), "step belongs to its terrace"));
  for (let index = 1; index < layout.tiers.length; index += 1) {
    const from = layout.tiers[index - 1];
    const jump = dist(from.padUp, layout.tiers[index].landUp);
    assert.ok(jump > 1.5 && jump < 4.8, `${label}: jump ${index - 1}→${index} is ${jump.toFixed(2)}`);
    assert.ok(Math.abs(layout.tiers[index].landUp.x - from.padUp.x) < 1.2, `${label}: lands above where it launched (${index})`);
  }
  assert.ok(insideTier(layout.tiers[layout.count].tier, layout.gate.x, layout.gate.z), "the gate stands on the summit");
  return layout;
};
for (let road = 0; road <= cap.road; road += 1) {
  for (let side = 0; side <= cap.side; side += 1) {
    // The same load on every terrace, and on one terrace at a time.
    checkLayout(Array.from({ length: TIER_COUNT }, () => ({ road, side })), `all ${road}/${side}`);
    for (let tier = 0; tier < TIER_COUNT; tier += 1) {
      checkLayout(Array.from({ length: TIER_COUNT }, (_, t) => (t === tier ? { road, side } : { road: 1, side: 1 })), `tier ${tier} ${road}/${side}`);
    }
  }
}
// The layout of a typical new person and of a busy one.
const typical = checkLayout([{ road: 1, side: 0 }, { road: 1, side: 1 }, { road: 5, side: 2 }, { road: 5, side: 3 }], "typical");
assert.equal(typical.tiers[2].road, 5);
assert.equal(typical.stepSpot.length, 1 + 2 + 7 + 8);
assert.equal(trailLayout([]).tiers.length, TIER_COUNT + 1, "an empty mountain is still a mountain");
// A mountain of any height: one step, ten, forty, with the person's tasks on any one terrace.
for (const count of [1, 2, 3, 7, 10, 12, 20, MAX_LEVEL]) {
  for (const home of new Set([0, Math.floor(count / 2), count - 1])) {
    checkLayout(Array.from({ length: count }, (_, t) => (t === home ? { road: 3, side: 4 } : { road: 0, side: 0 })), `${count} steps, tasks on ${home}`, count);
  }
}

// Walking is kept on the terrace and out of the next wall.
{
  const layout = typical;
  const t0 = layout.tiers[0].tier;
  const t1 = layout.tiers[1].tier;
  const out = clampWalk(layout, 0, 40, 40);
  assert.ok(insideTier(t0, out.x, out.z), "pushed back inside the edge");
  const wall = clampWalk(layout, 0, 0, t1.front - 1);
  assert.ok(!insideTier(t1, wall.x, wall.z), "not inside the next terrace");
  assert.ok(tierEdgeZ(t1, 0) > tierEdgeZ(t1, 8), "the edge curves back at the sides");
  assert.equal(tierEdgeZ(t1, 99), null);
}

// Platforms and routes follow the Core: ready[t] means the platform up from terrace t works.
{
  const layout = typical;
  const ready = [true, true, false, false, false];
  assert.ok(canGoUp(layout, ready, 0) && canGoUp(layout, ready, 1) && !canGoUp(layout, ready, 2) && !canGoUp(layout, ready, layout.count), "up only where the Core has grown enough");
  const start = { tier: 0, x: layout.stepSpot[0].x, z: layout.stepSpot[0].z };
  const toCurrent = planRoute(layout, ready, start, { tier: 1, x: layout.stepSpot[1].x, z: layout.stepSpot[1].z });
  assert.deepEqual(toCurrent.legs.map((leg) => leg.kind), ["walk", "launch", "walk"], "walk to the platform, launch, walk to the stone");
  assert.equal(toCurrent.blockedAt, null);
  const blocked = planRoute(layout, ready, { tier: 1, x: 0, z: layout.tiers[1].tier.front - 2 }, { tier: 3, x: 0, z: 0 });
  assert.equal(blocked.blockedAt, 2, "the platform of terrace 2 is asleep");
  assert.equal(blocked.legs.at(-1).kind, "walk", "the trip ends at that platform");
  assert.deepEqual(blocked.legs.map((leg) => leg.kind), ["walk", "launch", "walk"]);
  const down = planRoute(layout, ready, { tier: 2, x: 0, z: layout.tiers[2].tier.front - 2 }, { tier: 0, x: layout.stepSpot[0].x, z: layout.stepSpot[0].z });
  assert.deepEqual(down.legs.map((leg) => leg.kind), ["walk", "drop", "walk", "drop", "walk"], "down is always allowed: to the edge, off it, and again");
  assert.deepEqual(down.legs.filter((leg) => leg.kind === "drop").map((leg) => [leg.from, leg.to]), [[2, 1], [1, 0]]);
  assert.deepEqual(planRoute(layout, ready, start, { tier: 0, x: 1, z: 1 }).legs.map((leg) => leg.kind), ["walk"]);
  const tour = planTour(layout, ready, { tier: 0, x: layout.tiers[0].landUp.x, z: layout.tiers[0].landUp.z }, [
    { tier: 0, x: layout.stepSpot[0].x, z: layout.stepSpot[0].z, step: 0 },
    { tier: 1, x: layout.stepSpot[1].x, z: layout.stepSpot[1].z, step: 1 }
  ]);
  assert.deepEqual(tour.filter((leg) => leg.kind === "walk" && leg.step !== undefined).map((leg) => leg.step), [0, 1], "a tour lights each stone it visits");
  assert.ok(tour.some((leg) => leg.kind === "launch"), "and rides the platform between them");
  const l0 = layout.tiers[0];
  assert.equal(padAt(l0, l0.padUp.x + 0.2, l0.padUp.z), "up");
  assert.equal(padAt(l0, 0, l0.tier.front + 5), null);
  assert.equal(stoneAt(l0, l0.stones[0].x + 0.3, l0.stones[0].z), 0);
  assert.equal(stoneAt(l0, 0, l0.tier.front - 0.2), -1);
  assert.deepEqual(launchLanding(layout, 1), layout.tiers[1].landUp);
}

// Going down: a jump off the front edge of a terrace anywhere, onto the strip of the terrace below it.
for (const [label, layout] of [["typical", typical], ["tall", checkLayout(Array.from({ length: 12 }, (_, t) => (t === 6 ? { road: 3, side: 4 } : { road: 0, side: 0 })), "drops", 12)]]) {
  for (let from = 1; from < layout.tiers.length; from += 1) {
    const upper = layout.tiers[from].tier;
    const lower = layout.tiers[from - 1];
    for (let step = -12; step <= 12; step += 1) {
      const x = upper.cx + (step / 12) * (upper.a + 1);
      const { edge, land } = dropSpots(layout, from, x);
      const where = `${label}: terrace ${from}, x ${x.toFixed(1)}`;
      // Takes off on the walkable part of the upper terrace, at its front edge, near the place asked for.
      assert.ok(dist(clampWalk(layout, from, edge.x, edge.z), edge) < 0.02, `${where}: takes off from a walkable spot`);
      assert.ok(tierEdgeZ(upper, edge.x) - edge.z < 1.2, `${where}: takes off at the edge (${(tierEdgeZ(upper, edge.x) - edge.z).toFixed(2)} from it)`);
      assert.ok(Math.abs(edge.x - x) < 0.14 * upper.a + Math.max(0, Math.abs(x - upper.cx) - upper.a) + 1e-6 || Math.abs(x - upper.cx) > 0.8 * upper.a, `${where}: near the place asked for`);
      // Lands on the walkable strip of the terrace below, in front of the wall.
      assert.ok(dist(clampWalk(layout, from - 1, land.x, land.z), land) < 0.02, `${where}: lands on walkable ground`);
      assert.ok(insideTier(lower.tier, land.x, land.z), `${where}: lands on the lower terrace`);
      assert.ok(!insideTier(upper, land.x, land.z), `${where}: not under the upper terrace`);
      assert.ok(land.z > edge.z + 0.8, `${where}: lands in front of the edge (${(land.z - edge.z).toFixed(2)})`);
      const hop = dist(edge, land);
      assert.ok(hop >= 1.0 && hop <= DROP_REACH + 2.6, `${where}: the hop is ${hop.toFixed(2)} long`);
    }
    // Stopped short of the edge, the hero still comes down in front of where he stands.
    const edge = dropSpots(layout, from, 0).edge;
    const short = dropSpots(layout, from, 0, edge.z - 1.0);
    assert.ok(Math.abs(short.land.z - dropSpots(layout, from, 0).land.z) < 1e-9, "the landing does not depend on where short of the edge he stopped");
    const past = dropSpots(layout, from, 0, edge.z + 0.4);
    assert.ok(past.land.z >= edge.z + 0.4 + 0.8, "a hero at the lip comes down in front of him");
  }
}
// A trip down several terraces: edge, drop, walk to the next edge, drop, and the walk to the goal at the end.
{
  const layout = typical;
  const ready = [true, true, true, true, true];
  const goal = { tier: 0, x: -3, z: layout.tiers[0].tier.front - 1.5 };
  const trip = planRoute(layout, ready, { tier: 3, x: 5, z: layout.tiers[3].tier.front - 3 }, goal);
  assert.deepEqual(trip.legs.map((leg) => leg.kind), ["walk", "drop", "walk", "drop", "walk", "drop", "walk"]);
  assert.equal(trip.blockedAt, null);
  trip.legs.forEach((leg, i) => {
    if (leg.kind !== "drop") return;
    assert.equal(trip.legs[i - 1].kind, "walk", "every drop follows a walk to the edge");
    assert.equal(trip.legs[i - 1].tier, leg.from, "the walk before a drop is on the terrace he jumps from");
    assert.ok(trip.legs[i + 1].kind === "walk" && trip.legs[i + 1].tier === leg.to, "and a walk on the terrace he lands on comes after it");
  });
  assert.deepEqual(trip.legs.at(-1), { kind: "walk", tier: 0, x: goal.x, z: goal.z });
}

// Decoration spots stay off the walking spots and the path.
{
  const layout = typical;
  const rng = mulberry32(7);
  for (let tier = 0; tier <= layout.count; tier += 1) {
    const avoid = [];
    for (let i = 0; i < 14; i += 1) {
      const spot = freeSpot(layout, tier, rng, { r: 0.5, avoid, zone: i % 2 ? "sides" : "any" });
      if (!spot) continue;
      avoid.push({ ...spot, r: 0.5 });
      const l = layout.tiers[tier];
      assert.ok(insideTier(l.tier, spot.x, spot.z), "decoration on the terrace");
      if (!l.tier.summit) assert.ok(distToPath(l.path, spot.x, spot.z) >= 1.4 - 1e-9, "off the sand path");
    }
    assert.ok(avoid.length >= 4, `terrace ${tier} has room for decoration (${avoid.length})`);
  }
  const a = mulberry32(3);
  const b = mulberry32(3);
  assert.equal(a(), b(), "seeded");
  const n = vnoise(1.3, 2.1, 0.4);
  assert.ok(n >= 0 && n <= 1);
}

// ---------------------------------------------------------------------------------------------------------------------
// The gate says which level is behind it and how far the Core has come.
{
  const fresh = gateState({ level: 0, balance: 1 });
  assert.deepEqual([fresh.level, fresh.need, fresh.open], [1, 2, false], "a new account: level 1 costs $2");
  assert.equal(fresh.progress, 0.5, "$1 of $2");
  const mid = gateState({ level: 3, balance: 11 });
  assert.deepEqual([mid.level, mid.need], [4, 16], "level 3 → the gate leads to level 4 at $16");
  assert.equal(mid.progress, 0.375, "between $8 and $16, at $11");
  const reached = gateState({ level: 3, balance: 16 });
  assert.ok(reached.open && reached.progress === 1, "open at the threshold");
  assert.ok(!gateState({ level: 3, balance: 15.99 }).open);
  assert.equal(gateState({ level: 2, balance: 3 }).progress, 0, "never below the level's own threshold");
  assert.ok(gateState({ level: MAX_LEVEL, balance: 1 }).open, "the last level has nothing behind the gate");
  assert.equal(gateState({ level: 7, balance: Number.NaN }).progress, 0, "a missing balance is just zero");
  assert.equal(gateState({ level: -3, balance: 0 }).level, 1);
  const farGate = gateAt({ target: 4, level: 1, balance: 3 });
  assert.deepEqual([farGate.level, farGate.need, farGate.open], [4, 16, false], "a gate stays at its own level");
  assert.equal(farGate.progress, 0, "$3 is below the size of level 3");
  assert.deepEqual([trailMoney(7.5), trailMoney(16), trailMoney(0.5), trailMoney(1234), trailMoney(250), trailMoney(2000000)], ["$7.5", "$16", "$0.5", "$1,234", "$250", "$2M"]);
  assert.deepEqual([trailMoney(3.4e9), trailMoney(1e12), trailMoney(1.5e12)], ["$3.4B", "$1T", "$1.5T"], "billions and trillions");
  assert.deepEqual([trailMoney(1071.77, "up"), trailMoney(1071.77, "down"), trailMoney(1071.77), trailMoney(99.999, "down"), trailMoney(5.651, "up"), trailMoney(123456), trailMoney(2000, "up")], ["$1,072", "$1,071", "$1,072", "$99.99", "$5.66", "$123K", "$2,000"], "needs round up, balances down");
  assert.equal(trailUi("gateSignNeed", "ru", { have: "$11", need: "$16" }), "$11 из $16");
  assert.equal(trailUi("gateSign", "en", { n: 4 }), "Level 4");
}

// ---------------------------------------------------------------------------------------------------------------------
// The steps of a level: level N has N steps, every one the same number of times bigger than the one before.
{
  const ten = levelPlan(10);
  assert.deepEqual([ten.level, ten.count, ten.from, ten.to, ten.top], [10, 10, 1000, 2000, false], "level 10: ten steps from $1000 to $2000");
  assert.ok(Math.abs(ten.ratio - 2 ** (1 / 10)) < 1e-12, "each step is 2^(1/10) = 7.18% bigger");
  assert.equal(ten.needs.length, 10);
  assert.deepEqual(ten.needs.map((need) => Math.round(need * 10) / 10), [1000, 1071.8, 1148.7, 1231.1, 1319.5, 1414.2, 1515.7, 1624.5, 1741.1, 1866.1], "the thresholds Evgen's formula gives");
  ten.needs.forEach((need, index) => { if (index > 0) assert.ok(Math.abs(need / ten.needs[index - 1] - ten.ratio) < 1e-9, "geometric"); });
  assert.ok(Math.abs(ten.needs[9] * ten.ratio - 2000) < 1e-6, "the last step times the ratio is the next level");
  assert.equal(padNeed(ten, 0), ten.needs[1], "the platform up from a step needs the next step's size");
  assert.equal(padNeed(ten, 9), 2000, "the platform up from the last step leads to the next level's gate");

  // Every level has as many steps as its number; level 0 has one; the sizes of the levels are the real ones, not exact doublings.
  for (let level = 0; level <= MAX_LEVEL; level += 1) {
    const plan = levelPlan(level);
    assert.equal(plan.count, Math.max(1, level), `level ${level} has ${Math.max(1, level)} steps`);
    assert.equal(plan.needs[0], coreForLevel(level), "the first step opens with the level");
    assert.ok(plan.needs.every((need, index) => index === 0 || need > plan.needs[index - 1]) || level <= 1, "steps grow");
    assert.ok(plan.needs.at(-1) < plan.to, "and all of them are below the next level");
    assert.equal(plan.top, level === MAX_LEVEL);
    if (level > 1 && level < MAX_LEVEL) assert.ok(Math.abs(plan.needs.at(-1) * plan.ratio - coreForLevel(level + 1)) < 1e-6 * plan.to, "the ratio takes the last step to the next level");
  }
  assert.deepEqual(levelPlan(0).needs, [0], "a new account's only step is open from the start");
  assert.equal(levelPlan(0).to, 2);
  assert.deepEqual(levelPlan(1).needs, [2]);
  assert.deepEqual(levelPlan(2).needs.map((need) => Math.round(need * 100) / 100), [4, 5.66]);
  assert.equal(levelPlan(8).from, 250, "level 8 begins at $250, not $256: the real thresholds are used");
  assert.ok(Math.abs(levelPlan(8).ratio - 2 ** (1 / 8)) < 1e-12);
  assert.ok(Math.abs(levelPlan(7).ratio - (250 / 128) ** (1 / 7)) < 1e-12);
  assert.equal(levelPlan(MAX_LEVEL).to, coreForLevel(MAX_LEVEL) * 2, "the last level just doubles");
  assert.deepEqual([levelPlan(Number.NaN).level, levelPlan(-4).level, levelPlan(99).level], [0, 0, MAX_LEVEL]);

  // The step the Core stands on.
  assert.deepEqual([1000, 1071.7, 1071.8, 1500, 1866.2, 1999.99].map((balance) => stepFor(ten, balance)), [0, 0, 1, 5, 9, 9]);
  assert.equal(stepFor(levelPlan(0), 1), 0);
  assert.equal(stepFor(ten, Number.NaN), 0);
  assert.equal(stepFor(ten, 10), 0, "a balance below the level still stands on the first step");

  // The level shown is the one the Core is at.
  assert.equal(trailLevel(3, 100), levelForCore(100), "the balance is ahead of the server's level: the balance wins");
  assert.equal(trailLevel(9, 3), 9, "the server's level is ahead: it stays");
  assert.equal(trailLevel(Number.NaN, Number.NaN), 0);
  const progress = trailProgress({ level: 10, balance: 1150 });
  assert.deepEqual([progress.plan.level, progress.step, progress.toGate], [10, 2, false]);
  assert.ok(Math.abs(progress.nextNeed - ten.needs[3]) < 1e-9);
  const last = trailProgress({ level: 10, balance: 1900 });
  assert.deepEqual([last.step, last.toGate, last.nextNeed], [9, true, 2000]);
  assert.deepEqual([trailProgress({ level: 0, balance: 1 }).step, trailProgress({ level: 0, balance: 1 }).nextNeed, trailProgress({ level: 0, balance: 1 }).toGate], [0, 2, true], "level 0: one step, then the gate of level 1");

  // What a visit last saw, and what is new since.
  assert.equal(trailSeenKey("u1"), "oa.trail.seen2:u1");
  assert.equal(trailSeenKey(null), "oa.trail.seen2:guest");
  assert.deepEqual(parseTrailSeen('{"done":["a"],"level":3,"step":1}'), { done: ["a"], level: 3, step: 1 });
  assert.deepEqual(parseTrailSeen('{"done":[],"level":3}'), { done: [], level: 3, step: null }, "an older record has no step");
  assert.equal(parseTrailSeen("nope"), null);
  assert.equal(parseTrailSeen(null), null);
  assert.equal(parseTrailSeen('{"done":"x","level":1}'), null);
  const seen = (level, step) => ({ done: [], level, step });
  assert.equal(trailNews(null, 3, 2), null, "the first visit has no news");
  assert.equal(trailNews(seen(2, 1), 3, 0), "level", "a new level builds the mountain again");
  assert.equal(trailNews(seen(3, 0), 3, 2), "step", "a new step on the same level");
  assert.equal(trailNews(seen(3, 2), 3, 2), null);
  assert.equal(trailNews(seen(3, null), 3, 2), null, "a record from before steps counts as seen");

  // A level-up since the last visit is walked through the gate of the old mountain first.
  assert.equal(trailFarewell(null, 3), null, "the first visit has no farewell");
  assert.equal(trailFarewell(seen(2, 1), 3), 2, "the mountain of the old level");
  assert.equal(trailFarewell(seen(0, null), 1), 0, "the first level-up: from level 0");
  assert.equal(trailFarewell(seen(1, 0), 4), 1, "several levels at once: the mountain the visit saw");
  assert.equal(trailFarewell(seen(3, 0), 3), null, "the same level: only steps are new");
  assert.equal(trailFarewell(seen(5, 0), 3), null, "a record ahead of the level is not a level-up");
  assert.equal(trailFarewell(seen(MAX_LEVEL, 0), MAX_LEVEL), null);
  assert.equal(trailFarewell(seen(Number.NaN, 0), 3), null);
  for (const text of ["farewellTitle", "farewellSub", "farewellGateSub", "farewellSkip"]) {
    for (const locale of ["ru", "en"]) assert.ok(trailUi(text, locale, { n: 4, need: "$16" }).length > 3 && !/[{}]/.test(trailUi(text, locale, { n: 4, need: "$16" })), `${text} ${locale}`);
  }
  assert.equal(trailUi("farewellTitle", "ru", { n: 4 }), "Уровень 4 открыт!");
}

// ---------------------------------------------------------------------------------------------------------------------
// The mountain: one level, tasks on the current step, platforms by the size of the Core.
const PATH_REWARDS = [1, 2, 0.9, 2, 0.1, 0.5, 1, 1, 1, 3, 1, 1];
const row = (id, over = {}) => ({
  id, title: id, status: null, active: false, placement: "hidden", difficulty: 1, pathOrder: null, sortOrder: 100, reward: 1, wallet: null,
  canAccept: true, reasons: [], permanent: false, missing: null, updatedAt: null, ...over
});
const hoursAgo = (hours) => new Date(Date.now() - hours * 3600_000).toISOString();
// Every path step is a level-1 task: before level 1 only the first step (which is level-free) can be taken.
const pathRows = (done = 0, level = 1, extra = {}) => PATH_REWARDS.map((reward, i) => {
  const can = level >= 1 || i === 0;
  return row(`p${i + 1}`, {
    pathOrder: i + 1, sortOrder: i + 1, reward,
    status: i < done ? "completed" : null,
    placement: i < done ? "completed" : i === done ? "active" : i === done + 1 && can ? "path_next" : "hidden",
    canAccept: can, reasons: can ? [] : ["core_level"],
    // the last step finished is finished lately; the older ones are not
    updatedAt: i === done - 1 ? hoursAgo(2) : i < done ? hoursAgo(300) : null,
    ...(extra[i] ?? {})
  });
});
const sideRows = (level) => [
  ...["s1a", "s1b", "s1c"].map((id, i) => row(id, { sortOrder: 5 + i, placement: level >= 1 ? "available" : "hidden", canAccept: level >= 1, reasons: level >= 1 ? [] : ["core_level"] })),
  ...Array.from({ length: 6 }, (_, i) => row(`s2-${i}`, { difficulty: 2, sortOrder: 20 + i, canAccept: level >= 2, reasons: level >= 2 ? [] : ["core_level"], placement: level >= 2 ? "available" : i === 0 ? "almost" : "hidden" })),
  ...Array.from({ length: 5 }, (_, i) => row(`s3-${i}`, { difficulty: 3, sortOrder: 30 + i, canAccept: level >= 3, reasons: level >= 3 ? [] : ["core_level"], placement: level >= 3 ? "more" : "hidden" })),
  ...Array.from({ length: 5 }, (_, i) => row(`s4-${i}`, { difficulty: 4, sortOrder: 40 + i, canAccept: false, reasons: i < 2 ? ["core_level"] : ["core_level", "prerequisite"] })),
  row("perm", { permanent: true, placement: "permanent" }),
  row("hid", { placement: "hidden", reasons: [] })
];
const ladderFor = (level, balance, done, over = {}) => buildLadder({ quests: [...pathRows(done, level), ...sideRows(level)], level, balance, ...over });
const ids = (ladder) => ladder.steps.map((step) => step.id);

{
  // A new person: Core $1, level 0 — one step, the first task, the gate of level 1 at $2.
  const fresh = ladderFor(0, 1, 0);
  assert.deepEqual([fresh.level, fresh.count, fresh.homeTier], [0, 1, 0]);
  assert.deepEqual(fresh.needs, [0]);
  assert.deepEqual(fresh.ready, [false, false], "no platform works yet");
  assert.deepEqual([fresh.gate.level, fresh.gate.need, fresh.gate.open], [1, 2, false]);
  assert.deepEqual([fresh.pads[0].need, fresh.pads[0].progress, fresh.pads[0].ready], [2, 0.5, false], "the only platform leads to the gate at $2; the Core has $1 of it");
  assert.deepEqual(ids(fresh), ["p1"], "only the first task can be taken");
  assert.equal(fresh.steps[0].state, "current");
  assert.equal(fresh.current, 0);
  assert.equal(fresh.hidden, 0);
  assert.equal(fresh.beyond, 16, "behind the gate wait the tasks of level 1: the other path steps and the side tasks");
  assert.equal(fresh.pathTotal, 12);

  // Level 1, $2: one step; the task is on it, the next path step and the side tasks next to it.
  const one = ladderFor(1, 2, 1);
  assert.deepEqual([one.level, one.count, one.homeTier], [1, 1, 0]);
  assert.deepEqual([one.gate.level, one.gate.need], [2, 4]);
  assert.deepEqual(ids(one), ["p1", "p2", "p3", "s1a", "s1b", "s1c"], "the step finished lately, the current one, the next one and the side tasks");
  assert.equal(one.steps[0].state, "done");
  assert.equal(one.steps[1].state, "current");
  assert.ok(one.steps[2].canTake && one.steps[2].state === "open", "the next step can be taken from the trail");
  assert.equal(one.current, 1);
  assert.equal(one.hidden, 0);
  assert.equal(one.beyond, 6, "level 2 tasks wait behind the gate");
  assert.ok(one.steps.every((step) => step.tier === 0), "everything stands on the one step");

  // Level 3: three steps from $8 to $16; at $12 the Core stands on step 2, and the tasks stand there.
  const three = ladderFor(3, 12, 12);
  assert.deepEqual([three.level, three.count, three.homeTier], [3, 3, 1]);
  assert.deepEqual(three.needs.map((need) => Math.round(need * 100) / 100), [8, 10.08, 12.7]);
  assert.deepEqual(three.ready, [true, false, false, false], "the platform from step 1 works (the Core passed $10.08); the others sleep");
  assert.ok(three.steps.length > 0 && three.steps.every((step) => step.tier === 1), "all tasks stand on the current step");
  assert.ok(Math.abs(three.pads[1].progress - (12 - three.needs[1]) / (three.needs[2] - three.needs[1])) < 1e-12, "the platform above the hero charges between the two sizes");
  assert.equal(three.pads[0].progress, 1);
  assert.equal(three.pads[2].progress, 0);
  assert.equal(three.pads[2].need, 16, "the last platform leads to the gate of level 4 at $16");
  assert.deepEqual([three.gate.level, three.gate.need, three.gate.open], [4, 16, false]);
  assert.ok(Math.abs(three.gate.progress - (12 - 8) / 8) < 1e-12, "the gate arc covers the whole level, $8 to $16");
  assert.equal(three.steps.filter((step) => step.kind === "side").length, cap.side, "five side tasks fit, the rest is in the list");
  assert.equal(three.hidden, 9, "9 more tasks can be taken: they are one tap away");
  assert.equal(three.pathDone, 12);
  assert.equal(three.current, -1, "no current task: everything on the path is done");

  // When the next step opens the same tasks move onto it.
  const moved = ladderFor(3, 12.8, 12);
  assert.equal(moved.homeTier, 2);
  assert.deepEqual(ids(moved), ids(three), "the same tasks");
  assert.ok(moved.steps.every((step) => step.tier === 2), "now on the new step");
  assert.deepEqual(moved.ready, [true, true, false, false]);

  // Reaching the next level builds the mountain again: level 4 has four steps.
  const four = ladderFor(4, 16, 12);
  assert.deepEqual([four.level, four.count, four.homeTier], [4, 4, 0]);
  assert.deepEqual([four.gate.level, four.gate.need], [5, 32]);
  assert.deepEqual(four.ready, [false, false, false, false, false]);
  assert.equal(four.pads.length, 4);
  assert.ok(four.steps.every((step) => step.tier === 0), "and the tasks stand on its first step");

  // The balance ahead of the level: the mountain is the one the Core is at.
  assert.equal(buildLadder({ quests: pathRows(0, 1), level: 3, balance: 100 }).level, levelForCore(100));
  // The top level: no gate behind it, the last platform works.
  const top = buildLadder({ quests: [], level: MAX_LEVEL, balance: coreForLevel(MAX_LEVEL) });
  assert.deepEqual([top.count, top.top, top.gate.open, top.ready[top.count - 1], top.beyond], [MAX_LEVEL, true, true, true, 0]);

  // Taken and finished side tasks.
  const busy = buildLadder({
    quests: [
      ...pathRows(12, 3),
      row("taken", { status: "accepted", placement: "accepted", difficulty: 2, sortOrder: 1 }),
      row("recent", { status: "completed", placement: "completed", difficulty: 2, sortOrder: 2, updatedAt: hoursAgo(1) }),
      row("old", { status: "completed", placement: "completed", difficulty: 2, sortOrder: 3, updatedAt: hoursAgo(9 * 24) }),
      row("easy", { placement: "available", difficulty: 1, sortOrder: 4 })
    ],
    level: 3, balance: 12
  });
  const byId = (id) => busy.steps.find((step) => step.id === id);
  assert.equal(byId("taken").state, "open");
  assert.ok(byId("taken").taken && !byId("taken").canTake, "a taken task is opened, not taken again");
  assert.equal(byId("recent").state, "done", "a task finished today still shows, lit");
  assert.equal(byId("old"), undefined, "an old finished task is not shown");
  assert.ok(byId("easy").canTake, "an available task of any level stands on the current step");
  assert.ok(busy.steps.every((step) => step.tier === busy.homeTier));
  assert.ok(ids(busy).indexOf("taken") < ids(busy).indexOf("easy"), "the taken task comes before the free ones");

  // Taken tasks come first, and what does not fit is counted.
  const crowded = buildLadder({
    quests: [...pathRows(12, 1), ...Array.from({ length: 7 }, (_, i) => row(`t${i}`, { status: "accepted", placement: "accepted", sortOrder: i })), row("free", { placement: "available", sortOrder: 50 })],
    level: 1, balance: 2
  });
  assert.equal(crowded.steps.filter((step) => step.kind === "side").length, cap.side);
  assert.ok(crowded.steps.filter((step) => step.kind === "side").every((step) => step.taken), "taken tasks go first");
  assert.equal(crowded.hidden, 3, "two taken and the free one wait in the list");

  // The task the server marks active is the current one, wherever it comes from.
  const side = buildLadder({ quests: [...pathRows(12, 3), row("act", { placement: "active", active: true, status: "accepted", sortOrder: 9 })], level: 3, balance: 9 });
  assert.equal(side.steps[side.current].id, "act");
  assert.equal(side.steps[side.current].state, "current");

  // The signs over the platforms: money, never a level number.
  for (const ladder of [fresh, one, three, moved, four]) {
    for (const locale of ["ru", "en"]) {
      const tags = padTagsFor(ladder, locale, 12);
      assert.equal(tags.length, ladder.count);
      tags.forEach((tag, index) => {
        assert.ok(!/Ур\.|Lv\.|Level|Уровень/.test(`${tag.title} ${tag.sub}`), `no level on the sign (${tag.title} / ${tag.sub})`);
        assert.ok(/^\$[\d.,]+[KMB]?$/.test(tag.title), `the title is the Core it needs: ${tag.title}`);
        assert.equal(tag.ready, ladder.pads[index].ready);
      });
    }
  }
  const signs = padTagsFor(three, "ru", 12);
  assert.deepEqual(signs.map((tag) => tag.title), ["$10.08", "$12.7", "$16"].map((value) => trailMoney(Number(value.slice(1)), "up")));
  assert.deepEqual(signs.map((tag) => tag.sub), ["открыта", "сейчас $12", "к вратам"]);
  assert.equal(padTagsFor(ladderFor(5, 33, 12), "en", 33)[1].sub, "step 3", "a platform further up says which step it leads to");

  // Order and shape: path stones first, every stone in the layout slots, any level.
  for (const ladder of [fresh, one, three, moved, four, busy, crowded]) {
    const slots = ladderSlots(ladder);
    slots.forEach((slot, index) => {
      if (index === 0) return;
      assert.ok(!(slots[index - 1].kind === "side" && slot.kind === "path"), "path stones first");
    });
    assert.ok(ladder.steps.every((step) => step.tier === ladder.homeTier && step.tier < ladder.count));
    checkLayout(Array.from({ length: ladder.count }, (_, t) => ({ road: slots.filter((s) => s.tier === t && s.kind === "path").length, side: slots.filter((s) => s.tier === t && s.kind === "side").length })), "ladder", ladder.count);
    assert.ok(new Set(ids(ladder)).size === ladder.steps.length, "no task twice");
    assert.equal(ladder.ready.length, ladder.count + 1);
    assert.equal(ladder.ready[ladder.count], false, "nobody stands on the summit");
  }
  // Every level of the catalog builds a mountain of its own size, with the person on a valid step.
  for (let level = 0; level <= MAX_LEVEL; level += 1) {
    const plan = levelPlan(level);
    for (const balance of [plan.from, (plan.from + plan.to) / 2, plan.to * 0.999]) {
      const ladder = buildLadder({ quests: [...pathRows(3, Math.max(level, 1)), ...sideRows(level)], level, balance });
      assert.equal(ladder.level, level);
      assert.equal(ladder.count, Math.max(1, level));
      assert.ok(ladder.homeTier >= 0 && ladder.homeTier < ladder.count);
      assert.equal(ladder.pads.length, ladder.count);
      assert.ok(ladder.pads.every((pad, step) => pad.ready === (step < ladder.homeTier || (ladder.top && step === ladder.count - 1))), `level ${level}: platforms below the Core's step work`);
      assert.ok(ladder.steps.length <= cap.road + cap.side);
    }
  }
  assert.equal(buildLadder({ quests: [], level: 0, balance: 1 }).steps.length, 0);
  assert.equal(buildLadder({ quests: pathRows(0), level: Number.NaN, balance: Number.NaN }).homeTier, 0, "missing numbers are zero");
}

// The mountain the hero leaves through its gate: the level just outgrown, every platform awake, nobody's tasks, the hero on top.
for (let from = 0; from < MAX_LEVEL; from += 1) {
  const old = farewellLadder(from);
  assert.equal(old.level, from, `farewell mountain of level ${from} keeps its level although the Core is ahead`);
  assert.equal(old.count, Math.max(1, from));
  assert.equal(old.homeTier, old.count - 1, "the hero starts on the top step");
  assert.equal(old.steps.length, 0, "no tasks on the farewell mountain");
  assert.equal(old.current, -1);
  assert.deepEqual(old.ready, [...Array.from({ length: old.count }, () => true), false], "every platform works, the summit has none");
  assert.deepEqual([old.gate.level, old.gate.need, old.gate.open], [from + 1, coreForLevel(from + 1), true]);
  assert.equal(old.pads.length, old.count);
  assert.ok(old.pads.every((pad) => pad.ready && pad.progress === 1));
  const layout = trailLayout([], old.count);
  const route = planRoute(layout, old.ready, { tier: old.homeTier, ...layout.tiers[old.homeTier].landUp }, { tier: layout.count, ...layout.gateStand });
  assert.equal(route.blockedAt, null, `level ${from}: the hero can walk from the top step to the gate`);
  assert.deepEqual(route.legs.map((leg) => leg.kind), ["walk", "launch", "walk"], "to the platform, up, to the gate");
}
assert.equal(farewellLadder(Number.NaN).level, 0);
assert.equal(farewellLadder(99).level, MAX_LEVEL - 1, "the top level has no gate to leave through");
assert.equal(buildLadder({ quests: [], level: 2, balance: 100 }).level, levelForCore(100), "without exact the balance still lifts the level");
assert.equal(buildLadder({ quests: [], level: 2, balance: 100, exact: true }).level, 2, "exact keeps it");

assert.match(trailColor(0, 12), /^#[0-9a-f]{6}$/);
assert.notEqual(trailColor(0, 12), trailColor(11, 12));
assert.equal(biomeFor(0, false).key, "meadow");
assert.equal(biomeFor(4, false).key, "meadow", "biomes repeat on tall mountains");
assert.equal(biomeFor(3, true).key, "summit");
assert.equal(trailUi("levelOf", "en", { n: 3 }), "Level 3");
assert.equal(trailUi("levelOf", "ru", { n: 3 }), "Уровень 3");
assert.equal(trailUi("stepOf", "ru", { k: 3, n: 10 }), "Ступенька 3\u00A0из\u00A010");
assert.equal(trailUi("stepOf", "en", { k: 1, n: 1 }), "Step 1 of\u00A01");
assert.equal(trailUi("coreNext", "ru", { have: "$2", need: "$4" }), "Ядро $2\u00A0· следующая ступенька с\u00A0$4");
assert.equal(trailUi("padTagNow", "ru", { have: "$1,030" }), "сейчас $1,030");
// ---------------------------------------------------------------------------------------------------------------------
// Coming back to the trail with Back (lib/trailReturn.ts): what it does on each history entry, and when it is rebuilt.
{
  const id = newTrailId();
  assert.notEqual(id, newTrailId(), "every opening has its own id");
  assert.equal(readTrailMark(null), null);
  assert.equal(readTrailMark({}), null);
  assert.equal(readTrailMark({ [TRAIL_MARK_KEY]: "scene" }), null, "only a real mark is read");
  assert.equal(readTrailMark({ [TRAIL_MARK_KEY]: { id, at: "elsewhere" } }), null);
  assert.equal(readTrailMark({ [TRAIL_MARK_KEY]: { id: "", at: "scene" } }), null);
  const mark = trailMarked({ openAbundanceLayers: 2, view: "home" }, id, "scene");
  assert.deepEqual(readTrailMark(mark), { id, at: "scene" });
  assert.deepEqual([mark.openAbundanceLayers, mark.view], [2, "home"], "the app's own keys stay in the state");
  assert.deepEqual(readTrailMark(trailMarked(null, id, "exit")), { id, at: "exit" });
  assert.deepEqual(readTrailMark(trailMarked(mark, id, "exit")), { id, at: "exit" }, "a mark is replaced, not stacked");

  // home -> trail (scene entry) -> Nova (another screen) -> Back -> Back
  assert.equal(decideTrail({ id, at: "scene" }, id, true), "show", "its own entry shows it");
  assert.equal(decideTrail({ id, at: "scene" }, id, false), "show");
  assert.equal(decideTrail(null, id, false), "park", "on Nova, a tab away, it waits");
  assert.equal(decideTrail({ id, at: "exit" }, id, true), "park", "on the tasks list of its own screen, it waits");
  assert.equal(decideTrail({ id, at: "exit" }, id, false), "park");
  assert.equal(decideTrail(null, id, true), "close", "Back below the trail, or home by the tab bar, closes it");
  assert.equal(decideTrail({ id: "older-trail", at: "scene" }, id, true), "close", "another opening's entry is not its own");
  assert.equal(decideTrail({ id: "older-trail", at: "exit" }, id, false), "park");
  assert.equal(TRAIL_PARK_LIMIT_MS, 12 * 60 * 1000, "a parked trail is kept for twelve minutes");

  // The scene is rebuilt on return only when something it shows has changed.
  const before = ladderFor(2, 40, 3);
  const same = ladderFor(2, 40, 3);
  assert.equal(ladderSignature(before, false), ladderSignature(same, false), "the same state, the same scene");
  assert.equal(ladderSignature(before, false), ladderSignature(ladderFor(2, 40.9, 3), false), "a Core tick inside the step changes nothing");
  assert.notEqual(ladderSignature(before, false), ladderSignature(ladderFor(2, 40, 4), false), "a task done is news");
  assert.notEqual(ladderSignature(before, false), ladderSignature(ladderFor(3, 40, 3), false), "a new level is news");
  const early = ladderFor(2, 5, 3, { exact: true });
  assert.notEqual(ladderSignature(early, false), ladderSignature(ladderFor(2, 8, 3, { exact: true }), false), "a platform that starts working is news");
  assert.notEqual(ladderSignature(before, false), ladderSignature(before, true), "the daily chest becoming openable is news");
}

console.log("trail scene ok");

// A wider mountain still has a compact road, a walkable approach and space for the spring.
for (let count = 1; count <= MAX_LEVEL; count++) {
  const mountain = trailLayout(slotsFor(Array.from({ length: count }, () => cap)), count);
  for (let i = 0; i < count; i++) {
    const row = mountain.tiers[i];
    if (i) assert.ok(row.tier.a > mountain.tiers[i - 1].tier.a);
    const grove = groveSpot(row.tier);
    for (const point of [...row.stones, row.landUp, row.chest, row.padUp]) {
      assert.ok(dist(grove, point) > 2, "grove does not cover tasks");
    }
    assert.ok(dist(grove, clampWalk(mountain, i, grove.x, grove.z)) < 0.01);
    const spot = brookSpot(row.tier);
    for (const point of [...row.stones, row.landUp, row.chest, row.padUp]) {
      assert.ok(dist(spot, point) > 2.6, "the brook leaves the trail clear");
    }
    const stand = { x: spot.x - 2.45, z: spot.z + 0.7 };
    assert.ok(dist(stand, clampWalk(mountain, i, stand.x, stand.z)) < 0.01);
  }
}
assert.deepEqual(trailTraits("user", "brook"), trailTraits("user", "brook"));
assert.equal(new Set(Array.from({ length: 60 }, (_, i) => trailTraits("guest" + i, "brook").species)).size, 3);

{
  const quest = { id: BROOK_QUEST_ID, verification_logic: "has_wish", title: {ru:"Первое желание"}, quest_placement:"available" };
  const make = rows => buildLadder({quests:questRowsFromApi(rows, "ru"),level:1,balance:2});
  assert.equal(make([]).brook, null);
  assert.equal(make([{...quest, verification_logic:"other"}]).brook, null);
  assert.equal(make([quest]).brook.canTake, true);
  assert.equal(make([{...quest, can_accept:false}]).brook.state, "ahead");
  assert.equal(make([{...quest, user_challenge_status:"accepted"}]).brook.taken, true);
  const old = {...quest, user_challenge_updated_at:"2020-01-01",user_challenge_status:"completed"};
  const done = make([old]);
  assert.equal(done.steps.length, 0);
  assert.equal(done.brook.state, "done");
  const waiting = make([{...quest,can_accept:false}]);
  assert.notEqual(ladderSignature(waiting,false),ladderSignature(done,false));
  assert.equal(make([{...old,id:"another",verification_logic:"other"}]).brook,null);
}
console.log("Brook encounters and expanded terraces ok");

// A slow context used to leave a $0 mountain under a $76.38 header.
{
  const owner = "viewer";
  assert.equal(worldCore(owner, null), null);
  assert.equal(worldCore(owner, { user_id: "other", level: 2, balance: 5 }), null);
  assert.equal(worldCore(owner, { user_id: owner, level: 0, balance: "" }), null);
  const empty = worldCore(owner, { user_id: owner, level: 0, balance: 0 });
  assert.deepEqual(empty, { level: 0, balance: 0 });
  const live = worldCore(owner, { user_id: owner, level: 0, balance: "76.38" });
  assert.deepEqual(live, { level: 6, balance: 76.38 });
  const quests = Array.from({ length: 10 }, (_, i) => row(String(i), {
    pathOrder: i + 1, status: "accepted", placement: i === 9 ? "active" : "accepted"
  }));
  const ladder = buildLadder({ ...live, quests });
  assert.equal(ladder.steps[ladder.current].id, "9", "the active task always fits");
  assert.deepEqual([ladder.level, ladder.homeTier, ladder.count, ladder.gate.level, ladder.gate.need], [6, 1, 6, 7, 128]);
  const tags = padTagsFor(ladder, "ru", live.balance);
  assert.equal(tags[0].ready, true);
  assert.equal(tags[1].title, "$80.64");
  assert.ok(tags[1].sub.includes("$76.38"));
  const key = (data, tasks = quests) => trailSceneKey(buildLadder({ ...data, quests: tasks }), false, data.balance, "ru");
  assert.notEqual(key(empty), key(live));
  assert.equal(key(live), key({ ...live, balance: 76.381 }));
  assert.notEqual(key(live), key({ ...live, balance: 76.39 }));
  assert.notEqual(key(live), key(live, quests.slice(0, -1)));
  assert.notEqual(key(live), key(live, quests.map(q => ({...q, reward: 9}))));
}
console.log("Live Core, signs and crowded quest terraces OK");

{
  const quest = { id:"a", title:{ru:"Шаг"}, quest_placement:"available" };
  const active = {...quest,id:"b",quest_placement:"active"};
  const build = (rows, groveId) => buildLadder({quests:questRowsFromApi(rows,"ru"),level:3,balance:15,groveId});
  assert.equal(build([]).grove,null);
  assert.equal(build([{...quest,verification_logic:"has_wish"}]).grove,null);
  assert.equal(build([quest,active]).grove.id,"b");
  assert.equal(build([quest,active],"a").grove.id,"a");
  assert.equal(build([{...quest,can_accept:false}],"a").grove,null);
  const old = {...quest,user_challenge_status:"completed",user_challenge_updated_at:"2020-01-01"};
  assert.equal(build([old],"a").grove.state,"done");
  assert.equal(build([old]).grove,null);
  assert.notEqual(ladderSignature(build([old],"a"),false),ladderSignature(build([old]),false));
  assert.equal(build([{...quest,user_challenge_status:"accepted"}],"a").grove.state,"open");
  console.log("Grove selection, pinning and confirmed rescue OK");
}

{
  const now = Date.parse("2026-12-13T10:00:00Z");
  const challenge = (logic, status) => buildLadder({
    quests: questRowsFromApi([{id: "friend", title: {ru: "Испытание"}, verification_logic: logic,
      quest_placement: "available", user_challenge_status: status, user_challenge_updated_at: new Date(now).toISOString()}], "ru"),
    level: 2, balance: 4, now
  });
  for (const [logic, species] of [["three_day_focus","bee"],["team_task_help_completed","owl"],["first_team_task_done","teamOwl"]]) {
    const active = challenge(logic,"accepted");
    const done = challenge(logic,"completed");
    assert.equal(active.steps[0].friend,species);
    assert.equal(active.steps[0].state,"open");
    assert.equal(done.steps[0].friend,species);
    assert.equal(done.steps[0].state,"done");
    assert.equal(done.steps[0].canTake,false);
    assert.notEqual(ladderSignature(active,false),ladderSignature(done,false));
  }
  assert.equal(challenge("unknown","accepted").steps[0].friend,undefined);
  console.log("Task-specific friends and confirmed trophies OK");
}
{
  const { daylightFor, trailHour } = await import("../lib/trailDaylight.ts");
  const noon = daylightFor(12);
  assert.equal(noon.night, 0);
  assert.equal(daylightFor(13).sky, undefined);
  assert.ok(daylightFor(23).night === 1 && daylightFor(2).night === 1, "night is night");
  assert.ok(daylightFor(18.5).sunHeight < noon.sunHeight, "the sun is low at sunset");
  assert.ok(daylightFor(23).sunIntensity < noon.sunIntensity);
  for (let h = 0; h <= 24; h += 0.25) {
    const look = daylightFor(h);
    for (const value of [look.top, look.mid, look.horizon, look.below, look.fog, look.cloud, look.sunLight]) assert.match(value, /^#[0-9a-f]{6}$/, `hour ${h}`);
    assert.ok(look.fogNear < look.fogFar && look.night >= 0 && look.night <= 1);
  }
  assert.deepEqual(daylightFor(0), daylightFor(24));
  assert.deepEqual(daylightFor(Number.NaN), daylightFor(12), "a broken clock gives the day");
  assert.equal(trailHour(new Date(2026, 11, 13, 21, 30)), 21.5);
  assert.equal(trailHour(new Date(2026, 11, 13, 21, 30), "7"), 7);
  assert.equal(trailHour(new Date(2026, 11, 13, 21, 30), "nope"), 21.5);
  console.log("Daylight OK");
}

{
  // The device remembers a smooth run: only a «mid» phone is lifted, a rough run takes the lift back, old and broken notes are ignored.
  const now = Date.UTC(2026, 11, 23);
  const smooth = parseTrailPerf(JSON.stringify({ smooth: true, at: now - 1000 }), now);
  assert.equal(lifeTier("mid", smooth), "high");
  assert.equal(lifeTier("low", smooth), "low", "a weak or saving phone is never lifted");
  assert.equal(lifeTier("high", smooth), "high");
  assert.equal(lifeTier("mid", parseTrailPerf(JSON.stringify({ smooth: false, at: now - 1000 }), now)), "mid");
  assert.equal(lifeTier("mid", null), "mid");
  assert.equal(parseTrailPerf(JSON.stringify({ smooth: true, at: now - TRAIL_PERF_TTL_MS - 1 }), now), null);
  assert.equal(parseTrailPerf(JSON.stringify({ smooth: true, at: now + 3_600_000 }), now), null);
  for (const raw of ["", "nope", "{}", '{"smooth":"yes","at":1}', null, undefined]) assert.equal(parseTrailPerf(raw, now), null);
  let run = 0;
  let verdict = null;
  for (let i = 0; i < SMOOTH_WINDOWS; i += 1) ({ run, verdict } = judgeWindow(SMOOTH_MS - 1, true, run));
  assert.equal(verdict, "smooth", "five smooth windows in a row are a good run");
  ({ run, verdict } = judgeWindow(SMOOTH_MS - 1, true, SMOOTH_WINDOWS - 2));
  ({ run, verdict } = judgeWindow(SMOOTH_MS + 5, true, run));
  assert.deepEqual({ run, verdict }, { run: 0, verdict: null }, "an uneven window breaks the run");
  assert.equal(judgeWindow(SLOW_MS + 1, true, 3).verdict, "slow");
  assert.deepEqual(judgeWindow(SMOOTH_MS - 1, false, 3), { run: 0, verdict: null }, "a lowered picture is never counted as smooth");
  console.log("Trail perf OK");
}

{
  // One lamp per day with a finished task, a missed day puts nothing out, old and unfinished things do not count.
  const now = new Date(2026, 11, 23, 15, 0, 0);
  const at = (back, hour = 10) => new Date(2026, 11, 23 - back, hour).toISOString();
  const done = (back, hour) => ({ user_challenge_status: "completed", user_challenge_updated_at: at(back, hour) });
  assert.deepEqual(lampDays([], now), { lit: 0, today: false });
  assert.deepEqual(lampDays([done(0), done(0, 12), done(1), done(3)], now), { lit: 3, today: true }, "two tasks on one day are one lamp");
  assert.deepEqual(lampDays([done(2)], now), { lit: 1, today: false });
  assert.equal(lampDays([done(13)], now).lit, 1, "the oldest day of the window counts");
  assert.equal(lampDays([done(14), done(40)], now).lit, 0, "older days do not");
  assert.equal(lampDays([{ user_challenge_status: "accepted", user_challenge_updated_at: at(0) }, { user_challenge_status: null }, { user_challenge_status: "completed", user_challenge_updated_at: "nope" }], now).lit, 0);
  assert.equal(lampDays([done(-3)], now).lit, 0, "a date in the future does not count");
  console.log("Trail lamps OK");
}

{
  // The journal: 3 species × 5 places, each kind goes in once, broken or foreign notes are ignored, names read in both languages.
  assert.equal(CREATURE_IDS.length, 15);
  assert.equal(new Set(CREATURE_IDS).size, 15);
  for (const biome of ["meadow", "grove", "highland", "crystal", "summit"]) for (const species of [0, 1, 2]) assert.ok(CREATURE_IDS.includes(creatureId(species, biome)), `${species}/${biome}`);
  let journal = parseJournal(null);
  assert.deepEqual(journal, { met: [] });
  const first = meet(journal, "horns-grove");
  assert.ok(first.isNew && first.next.met.length === 1);
  assert.ok(!meet(first.next, "horns-grove").isNew, "a kind is met once");
  assert.ok(!meet(first.next, "dragon-sky").isNew, "an unknown kind is not a meeting");
  assert.deepEqual(parseJournal(JSON.stringify({ met: ["horns-grove", "horns-grove", "x", 4] })), { met: ["horns-grove"] });
  assert.deepEqual(parseJournal("{broken"), { met: [] });
  assert.equal(creatureName("horns-grove", "ru"), "Рощинский рогатик");
  assert.equal(creatureName("sprout-summit", "en"), "Summit sprout");
  for (const id of CREATURE_IDS) for (const loc of ["ru", "en"]) assert.ok(creatureName(id, loc) !== id, id);
  console.log("Trail journal OK");
}

{
  // Two devices: what either one found stays found, counters take the larger, a broken server copy is not a state.
  const [a, b, c] = TRAIL_ITEMS.map((item) => item.key);
  const phone = { ...EMPTY_TRAIL_STATE(), pack: { found: [a, b], opened: ["L1:0:x"], seen: [a], hand: null, top: null, hat: null }, journal: { met: ["horns-grove"] }, forage: { taken: ["M1:0:1"], mushrooms: 2, fish: 1 } };
  const tablet = { ...EMPTY_TRAIL_STATE(), pack: { found: [b, c], opened: ["L1:1:y"], seen: [], hand: b, top: null, hat: null }, journal: { met: ["sprout-meadow"] }, forage: { taken: ["M1:0:2"], mushrooms: 1, fish: 4 } };
  const both = mergeTrailState(phone, tablet);
  assert.deepEqual([...both.pack.found].sort(), [a, b, c].sort());
  assert.deepEqual([...both.pack.opened].sort(), ["L1:0:x", "L1:1:y"]);
  assert.deepEqual([...both.journal.met].sort(), ["horns-grove", "sprout-meadow"]);
  assert.deepEqual({ m: both.forage.mushrooms, f: both.forage.fish, t: [...both.forage.taken].sort() }, { m: 2, f: 4, t: ["M1:0:1", "M1:0:2"] });
  assert.equal(both.pack.hand, b, "the clothes of the other device are used when this one has none");
  assert.ok(sameTrailState(both, mergeTrailState(tablet, phone)), "the join does not depend on the order");
  assert.ok(sameTrailState(both, mergeTrailState(both, phone)), "joining again changes nothing");
  assert.ok(!sameTrailState(both, phone));
  assert.equal(cleanTrailState(null), null);
  assert.equal(cleanTrailState("x"), null);
  const clean = cleanTrailState({ pack: { found: [a, "not-an-item"], opened: [7], hand: "nope" }, journal: { met: ["dragon-sky", "ears-crystal"] }, forage: { taken: ["M1:0:1", "zzz"], mushrooms: -5, fish: 2.7 } });
  assert.deepEqual(clean.pack.found, [a]);
  assert.deepEqual(clean.journal.met, ["ears-crystal"]);
  assert.deepEqual(clean.forage, { taken: ["M1:0:1"], mushrooms: 0, fish: 2 });
  console.log("Trail sync OK");
}

{
  // The obstacle: named from the life path or a doubt; a task done BEFORE it appeared does not beat it, one done after does; a new one comes later.
  const life = JSON.stringify({ main: { obstacle: "time" } });
  assert.equal(obstacleName(life, "ru"), "Нет времени");
  assert.equal(obstacleName(life, "en"), "No time");
  assert.equal(obstacleName(JSON.stringify({ main: { obstacle: "less" } }), "ru"), "Сомнение", "«не так важно» is not an obstacle");
  assert.equal(obstacleName(null, "en"), "Doubt");
  assert.equal(obstacleName("{broken", "ru"), "Сомнение");
  const day = 86_400_000;
  const t0 = Date.UTC(2026, 11, 23, 12);
  const first = settleObstacle(null, "Сомнение", [t0 - 5 * day], t0);
  assert.deepEqual({ b: first.beaten, f: first.fresh, since: first.state.since }, { b: false, f: false, since: t0 }, "an old task does not count");
  const later = settleObstacle(first.state, "Сомнение", [t0 - 5 * day, t0 + 3_600_000], t0 + 2 * 3_600_000);
  assert.ok(later.beaten && later.fresh && later.state.beatenAt === t0 + 3_600_000);
  const after = settleObstacle(later.state, "Сомнение", [t0 + 3_600_000], t0 + day);
  assert.ok(after.beaten && !after.fresh, "the cheer happens once");
  const renewed = settleObstacle(later.state, "Нет времени", [t0 + 3_600_000], t0 + 3_600_000 + (CLEARED_DAYS + 0.1) * day);
  assert.ok(!renewed.beaten && renewed.state.name === "Нет времени", "after a while a new obstacle appears");
  assert.equal(settleObstacle(first.state, "Нет денег", [], t0 + day).state.name, "Нет денег", "the label follows the person's answer while it stands");
  assert.deepEqual(parseObstacle(JSON.stringify(first.state)), first.state);
  for (const raw of [null, "", "x", "{}", '{"name":1,"since":2}']) assert.equal(parseObstacle(raw), null);
  console.log("Trail obstacle OK");
}

{
  // A wish blooms with the person's own steps toward it; other wishes' tasks, deleted tasks and plain tasks do not count.
  const tasks = [
    { plan: { wishId: "w1" }, subtasks: ["a", "b", "c", "d"], doneSubtasks: [0, 2, 2], completed: false },
    { plan: { wishId: "w1" }, subtasks: [], completed: true },
    { plan: { wishId: "w2" }, subtasks: ["x"], doneSubtasks: [0] },
    { plan: { wishId: "w1" }, subtasks: ["gone"], doneSubtasks: [0], deleted: true },
    { subtasks: ["no wish"], doneSubtasks: [0] }
  ];
  assert.equal(bloomOf(tasks, "w1"), 3 / 5, "2 of 4 steps (a repeat is one) and the finished plain task");
  assert.equal(bloomOf(tasks, "w2"), 1);
  assert.equal(bloomOf(tasks, "w3"), 0);
  assert.equal(bloomOf([{ plan: { wishId: "w1" }, subtasks: ["a"], doneSubtasks: [0, 5] }], "w1"), 1, "never above one");
  assert.deepEqual([0, 0.2, 0.5, 1].map((f) => bloomStage(f, false)), ["seed", "sprout", "bud", "bloom"]);
  assert.equal(bloomStage(0, true), "bloom", "a fulfilled wish is in bloom");
  const points = islandPoints([{ id: "w1", title: "Мастерская", level: 3, done: false }], [], { w1: 0.6 });
  assert.equal(points[0].bloom, 0.6);
  assert.equal(islandPoints([{ id: "w9", title: "Другое", level: 3, done: false }], [])[0].bloom, 0);
  console.log("Wish bloom OK");
}

// The monsters of the tasks: tamed only by tasks done for real; tea and the lantern count nothing.
{
  assert.deepEqual(parseHunt("nope"), EMPTY_HUNT);
  assert.deepEqual(parseHunt(null), EMPTY_HUNT);
  assert.equal(EMPTY_HUNT.supplies.tea, 1);
  const kind = monsterKind("u1", "task-1", 2, 6);
  assert.ok(CREATURE_IDS.includes(kind), "a monster is one of the 15 creatures");
  assert.equal(kind, monsterKind("u1", "task-1", 2, 6), "the same every time");
  assert.ok(monsterKind("u1", "task-9", 5, 6).endsWith("summit"), "the top terrace has summit creatures");
  // Hearts: small steps lower them, never to zero (only the task done for real wins).
  assert.equal(heartsLeft(0, 3), 3);
  assert.equal(heartsLeft(3, 3), 1);
  assert.equal(heartsLeft(9, 3), 1);
  assert.equal(heartsLeft(2, 0), 3, "no lantern, no steps, full hearts");
  // Taming comes from done tasks, once.
  const first = tameDone(EMPTY_HUNT, [{ id: "a", kind }]);
  assert.equal(first.fresh.length, 1);
  assert.equal(tameDone(first.next, [{ id: "a", kind }]).fresh.length, 0, "tamed once");
  assert.equal(tameDone(first.next, [{ id: "a", kind }]).next, first.next);
  assert.equal(companionOf(first.next), kind);
  assert.equal(companionOf(EMPTY_HUNT), null);
  // Supplies: tea once at a time, a lantern once per task; steps tick only after the lantern; nothing completes a task.
  const now = 1_000_000;
  const poured = pourTea(EMPTY_HUNT, "a", now);
  assert.equal(poured.supplies.tea, 0);
  assert.equal(pourTea(poured, "a", now + 1000), poured, "no second cup while one is brewing");
  assert.equal(pourTea(addSupply(poured, "tea"), "a", now + TEA_MS + 1).supplies.tea, 0, "a new cup after ten minutes");
  assert.equal(tickStep(EMPTY_HUNT, "a", 0), EMPTY_HUNT, "no lantern, no steps");
  const lit = lightLantern(EMPTY_HUNT, "a");
  assert.equal(lit.supplies.lantern, 0);
  assert.equal(lightLantern(lit, "a"), lit);
  assert.deepEqual(tickStep(lit, "a", 1).ticked.a, [1]);
  assert.deepEqual(tickStep(tickStep(lit, "a", 1), "a", 1).ticked.a, []);
  assert.ok(!("a" in tickStep(lit, "a", 1).tamed), "ticking never tames");
  let capped = EMPTY_HUNT;
  for (let i = 0; i < 20; i += 1) capped = addSupply(capped, "tea");
  assert.equal(capped.supplies.tea, SUPPLY_CAP);
  assert.ok(["tea", "lantern"].includes(supplyFor("L1:0:chest")) && supplyFor("x") === supplyFor("x"));
  // Small steps: the quest's own lines, else three gentle ones.
  assert.deepEqual(smallSteps("Открой раздел. Выбери первое желание. Сохрани его.", undefined, "ru"), ["Открой раздел.", "Выбери первое желание.", "Сохрани его."]);
  assert.equal(smallSteps(undefined, undefined, "ru").length, 3);
  assert.ok(smallSteps("x\n".repeat(30), undefined, "en").length === 3);
  // A bad store never breaks anything.
  assert.deepEqual(parseHunt(JSON.stringify({ tamed: { a: 5, b: "sprout-meadow" }, supplies: { tea: 99, lantern: -3 } })).supplies, { tea: SUPPLY_CAP, lantern: 0 });
  console.log("Trail hunt OK");
}
