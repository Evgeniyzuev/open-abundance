// pnpm test:trail-scene — «Тропа роста»: steps, terraces, platforms and routes (lib/trailScene.ts).
import assert from "node:assert/strict";
import {
  MAX_LEVEL, biomeFor, canGoUp, gateState, clampWalk, clampToTier, distToPath, freeSpot, insideTier, launchLanding, mulberry32, padAt, planIntro, planRoute, stoneAt,
  tierDoneFlags, tierEdgeZ, trailColor, trailHeroIndex, trailHeroStart, trailLayout, trailMaxTier, trailMoney, trailSteps, trailTierCount, trailUi, vnoise
} from "../lib/trailScene.ts";

const quests = [
  { id: "c", title: "C", status: null, pathOrder: 3, reward: 1 },
  { id: "a", title: "A", status: "completed", pathOrder: 1, reward: 1 },
  { id: "side", title: "S", status: null, pathOrder: null, reward: 1 },
  { id: "b", title: "B", status: "accepted", pathOrder: 2, reward: 1 },
  { id: "d", title: "D", status: null, pathOrder: 4, reward: 1 }
];
const small = trailSteps(quests);
assert.deepEqual(small.map((step) => `${step.id}:${step.state}`), ["a:done", "b:current", "c:ahead", "d:ahead"], "path only, ordered, one current");
assert.equal(trailHeroIndex(small), 1);
assert.equal(trailHeroIndex(trailSteps(quests.map((quest) => ({ ...quest, status: "completed" })))), 3, "all done: last step");
assert.equal(trailHeroStart(null, 4), 4, "first visit: in place");
assert.equal(trailHeroStart(2, 4), 2, "walks over new steps");
assert.equal(trailHeroStart(9, 4), 4, "never ahead of the path");

const mk = (n, done) => trailSteps(Array.from({ length: n }, (_, i) => ({ id: `q${i}`, title: `Q${i}`, status: i < done ? "completed" : null, pathOrder: i + 1, reward: 1 })));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Terraces: three steps each, snaking path, every special spot walkable and apart from the others.
assert.equal(trailTierCount(12), 4);
assert.equal(trailTierCount(13), 5);
assert.equal(trailTierCount(1), 1);
for (let n = 1; n <= 18; n += 1) {
  const layout = trailLayout(n);
  assert.equal(layout.tiers.length, layout.count + 1, "terraces and the summit");
  assert.equal(layout.stepSpot.length, n);
  layout.tiers.forEach((l, index) => {
    const next = layout.tiers[index + 1]?.tier ?? null;
    const specials = [
      ...l.stones.map((spot, j) => ({ name: `stone ${l.steps[j]}`, spot, r: 0.62 })),
      ...(l.padUp ? [{ name: "padUp", spot: l.padUp, r: 0.95 }] : []),
      ...(l.padDown ? [{ name: "padDown", spot: l.padDown, r: 0.95 }] : []),
      { name: "landUp", spot: l.landUp, r: 0.3 },
      ...(l.landDown ? [{ name: "landDown", spot: l.landDown, r: 0.3 }] : []),
      ...(l.tier.summit ? [] : [{ name: "chest", spot: l.chest, r: 0.6 }])
    ];
    specials.forEach(({ name, spot }) => {
      const fixed = clampToTier(l.tier, next, spot.x, spot.z);
      assert.ok(dist(fixed, spot) < 0.02, `n=${n} tier ${index}: ${name} is walkable (${spot.x.toFixed(2)}, ${spot.z.toFixed(2)})`);
      assert.ok(insideTier(l.tier, spot.x, spot.z), `${name} on the terrace`);
    });
    for (let i = 0; i < specials.length; i += 1) {
      for (let j = i + 1; j < specials.length; j += 1) {
        const gap = dist(specials[i].spot, specials[j].spot) - specials[i].r - specials[j].r;
        const pair = `${specials[i].name} / ${specials[j].name}`;
        assert.ok(gap > 0.45, `n=${n} tier ${index}: ${pair} apart (${gap.toFixed(2)})`);
      }
    }
    assert.equal(l.padUp === null, index === layout.count, "only the summit has no way up");
    assert.equal(l.padDown === null, index === 0, "only terrace 0 has no way down");
    assert.equal(l.landDown === null, index === layout.count, "only the summit has no landing from above");
    assert.ok(l.path.length >= 2);
  });
  layout.stepTier.forEach((tier, step) => assert.ok(layout.tiers[tier].steps.includes(step), "step belongs to its terrace"));
  for (let index = 1; index < layout.tiers.length; index += 1) {
    const from = layout.tiers[index - 1];
    const jump = dist(from.padUp, layout.tiers[index].landUp);
    assert.ok(jump > 1.5 && jump < 4.5, `jump ${index - 1}→${index} is ${jump.toFixed(2)}`);
    assert.ok(Math.abs(layout.tiers[index].landUp.x - from.padUp.x) < 0.8, "lands above where it launched");
  }
  assert.ok(insideTier(layout.tiers[layout.count].tier, layout.gate.x, layout.gate.z), "the gate stands on the summit");
}

// Walking is kept on the terrace and out of the next wall.
{
  const layout = trailLayout(12);
  const t0 = layout.tiers[0].tier;
  const t1 = layout.tiers[1].tier;
  const out = clampWalk(layout, 0, 40, 40);
  assert.ok(insideTier(t0, out.x, out.z), "pushed back inside the edge");
  const wall = clampWalk(layout, 0, 0, t1.front - 1);
  assert.ok(!insideTier(t1, wall.x, wall.z), "not inside the next terrace");
  assert.ok(tierEdgeZ(t1, 0) > tierEdgeZ(t1, 8), "the edge curves back at the sides");
  assert.equal(tierEdgeZ(t1, 99), null);
}

// Platforms and routes.
{
  const steps = mk(12, 4); // terrace 0 done (steps 0-2), step 3 is the first of terrace 1
  const layout = trailLayout(12);
  const done = tierDoneFlags(steps, layout);
  assert.deepEqual(done, [true, false, false, false, true], "a terrace is done when all its steps are (the summit has none)");
  assert.equal(trailMaxTier(steps, layout), 1, "the current step is on terrace 1");
  assert.ok(canGoUp(layout, done, 0) && !canGoUp(layout, done, 1) && !canGoUp(layout, done, layout.count), "up only from a done terrace");
  const start = { tier: 0, x: layout.stepSpot[0].x, z: layout.stepSpot[0].z };
  const toCurrent = planRoute(layout, done, start, { tier: 1, x: layout.stepSpot[3].x, z: layout.stepSpot[3].z });
  assert.deepEqual(toCurrent.legs.map((leg) => leg.kind), ["walk", "launch", "walk"], "walk to the platform, launch, walk to the stone");
  assert.equal(toCurrent.blockedAt, null);
  const blocked = planRoute(layout, done, { tier: 1, x: 0, z: layout.tiers[1].tier.front - 2 }, { tier: 3, x: 0, z: 0 });
  assert.equal(blocked.blockedAt, 1, "the platform of an unfinished terrace is asleep");
  assert.equal(blocked.legs.at(-1).kind, "walk", "the trip ends at that platform");
  const down = planRoute(layout, done, { tier: 1, x: 0, z: layout.tiers[1].tier.front - 2 }, { tier: 0, x: layout.stepSpot[1].x, z: layout.stepSpot[1].z });
  assert.deepEqual(down.legs.map((leg) => leg.kind), ["walk", "launch", "walk"], "down is always allowed");
  assert.deepEqual(planRoute(layout, done, start, { tier: 0, x: 1, z: 1 }).legs.map((leg) => leg.kind), ["walk"]);
  const intro = planIntro(layout, done, 1, 3);
  assert.deepEqual(intro.filter((leg) => leg.kind === "walk" && leg.step !== undefined).map((leg) => leg.step), [2, 3], "walks over each new stone");
  assert.ok(intro.some((leg) => leg.kind === "launch"), "and up the platform");
  const l0 = layout.tiers[0];
  assert.equal(padAt(l0, l0.padUp.x + 0.2, l0.padUp.z), "up");
  assert.equal(padAt(layout.tiers[1], layout.tiers[1].padDown.x, layout.tiers[1].padDown.z), "down");
  assert.equal(padAt(l0, 0, l0.tier.front - 1), null);
  assert.equal(stoneAt(l0, l0.stones[1].x + 0.3, l0.stones[1].z), 1);
  assert.equal(stoneAt(l0, 0, l0.tier.front - 0.7), -1);
  const land = launchLanding(layout, 0, 1);
  assert.deepEqual(land, layout.tiers[1].landUp);
  assert.deepEqual(launchLanding(layout, 1, 0), layout.tiers[0].landDown);
  const all = mk(12, 12);
  assert.equal(trailMaxTier(all, layout), layout.count, "everything done: the summit");
  assert.ok(tierDoneFlags(all, layout).slice(0, layout.count).every(Boolean));
}

// Decoration spots stay off the walking spots and the path.
{
  const layout = trailLayout(12);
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
    assert.ok(avoid.length >= 5, `terrace ${tier} has room for decoration (${avoid.length})`);
  }
  const a = mulberry32(3);
  const b = mulberry32(3);
  assert.equal(a(), b(), "seeded");
  const n = vnoise(1.3, 2.1, 0.4);
  assert.ok(n >= 0 && n <= 1);
}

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
  assert.deepEqual([trailMoney(7.5), trailMoney(16), trailMoney(0.5), trailMoney(1234), trailMoney(250), trailMoney(2000000)], ["$7.5", "$16", "$0.5", "$1.2K", "$250", "$2M"]);
  assert.equal(trailUi("gateSignNeed", "ru", { have: "$11", need: "$16" }), "$11 из $16");
  assert.equal(trailUi("gateSign", "en", { n: 4 }), "Level 4");
}

assert.match(trailColor(0, 12), /^#[0-9a-f]{6}$/);
assert.notEqual(trailColor(0, 12), trailColor(11, 12));
assert.equal(biomeFor(0, false).key, "meadow");
assert.equal(biomeFor(4, false).key, "meadow", "biomes repeat on tall mountains");
assert.equal(biomeFor(3, true).key, "summit");
assert.equal(trailUi("stepOf", "ru", { n: 2, m: 12 }), "Шаг 2 из 12");
assert.equal(trailUi("tierOf", "en", { n: 1, m: 4 }), "Terrace 1 of 4");
console.log("trail scene ok");
