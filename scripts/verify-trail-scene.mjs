// pnpm test:trail-scene — «Тропа роста»: terraces, platforms, routes (lib/trailScene.ts) and the ladder of Core levels (lib/trailLadder.ts).
import assert from "node:assert/strict";
import {
  MAX_LEVEL, TIER_COUNT, biomeFor, canGoUp, clampToTier, clampWalk, distToPath, freeSpot, gateAt, gateState, insideTier, launchLanding, mulberry32, padAt, planRoute, planTour, stoneAt,
  tierEdgeZ, trailCapacity, trailColor, trailLayout, trailMoney, trailUi, vnoise
} from "../lib/trailScene.ts";
import { buildLadder, chapterOfLevel, ladderSlots, pathNominalLevels } from "../lib/trailLadder.ts";
import { coreForLevel } from "../lib/wishPrice.ts";

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const cap = trailCapacity();

// ---------------------------------------------------------------------------------------------------------------------
// Layout: any number of stones on any terrace, every special place walkable and apart from the others.
const slotsFor = (counts) => counts.flatMap((c, tier) => [
  ...Array.from({ length: c.road }, () => ({ tier, kind: "path" })),
  ...Array.from({ length: c.side }, () => ({ tier, kind: "side" }))
]);
const checkLayout = (counts, label) => {
  const layout = trailLayout(slotsFor(counts));
  assert.equal(layout.tiers.length, TIER_COUNT + 1, "terraces and the summit");
  assert.equal(layout.count, TIER_COUNT);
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
    assert.equal(l.padDown === null, index === 0, "only terrace 0 has no way down");
    assert.equal(l.landDown === null, index === layout.count, "only the summit has no landing from above");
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
  assert.deepEqual(down.legs.map((leg) => leg.kind), ["walk", "launch", "walk", "launch", "walk"], "down is always allowed");
  assert.deepEqual(planRoute(layout, ready, start, { tier: 0, x: 1, z: 1 }).legs.map((leg) => leg.kind), ["walk"]);
  const tour = planTour(layout, ready, { tier: 0, x: layout.tiers[0].landUp.x, z: layout.tiers[0].landUp.z }, [
    { tier: 0, x: layout.stepSpot[0].x, z: layout.stepSpot[0].z, step: 0 },
    { tier: 1, x: layout.stepSpot[1].x, z: layout.stepSpot[1].z, step: 1 }
  ]);
  assert.deepEqual(tour.filter((leg) => leg.kind === "walk" && leg.step !== undefined).map((leg) => leg.step), [0, 1], "a tour lights each stone it visits");
  assert.ok(tour.some((leg) => leg.kind === "launch"), "and rides the platform between them");
  const l0 = layout.tiers[0];
  assert.equal(padAt(l0, l0.padUp.x + 0.2, l0.padUp.z), "up");
  assert.equal(padAt(layout.tiers[1], layout.tiers[1].padDown.x, layout.tiers[1].padDown.z), "down");
  assert.equal(padAt(l0, 0, l0.tier.front + 5), null);
  assert.equal(stoneAt(l0, l0.stones[0].x + 0.3, l0.stones[0].z), 0);
  assert.equal(stoneAt(l0, 0, l0.tier.front - 0.2), -1);
  assert.deepEqual(launchLanding(layout, 0, 1), layout.tiers[1].landUp);
  assert.deepEqual(launchLanding(layout, 1, 0), layout.tiers[0].landDown);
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
  const chapterGate = gateAt({ target: 4, level: 1, balance: 3 });
  assert.deepEqual([chapterGate.level, chapterGate.need, chapterGate.open], [4, 16, false], "a chapter gate stays at its own level");
  assert.equal(chapterGate.progress, 0, "$3 is below the size of level 3");
  assert.deepEqual([trailMoney(7.5), trailMoney(16), trailMoney(0.5), trailMoney(1234), trailMoney(250), trailMoney(2000000)], ["$7.5", "$16", "$0.5", "$1.2K", "$250", "$2M"]);
  assert.equal(trailUi("gateSignNeed", "ru", { have: "$11", need: "$16" }), "$11 из $16");
  assert.equal(trailUi("gateSign", "en", { n: 4 }), "Level 4");
}

// ---------------------------------------------------------------------------------------------------------------------
// The ladder: levels are terraces, the Core opens platforms, quests stand where they belong.
const PATH_REWARDS = [1, 2, 0.9, 2, 0.1, 0.5, 1, 1, 1, 3, 1, 1];
const row = (id, over = {}) => ({
  id, title: id, status: null, active: false, placement: "hidden", difficulty: 1, pathOrder: null, sortOrder: 100, reward: 1, wallet: null,
  canAccept: true, reasons: [], permanent: false, missing: null, updatedAt: null, ...over
});
// Every path step is a level-1 task: before level 1 only the first step (which is level-free) can be taken.
const pathRows = (done = 0, level = 1, extra = {}) => PATH_REWARDS.map((reward, i) => {
  const can = level >= 1 || i === 0;
  return row(`p${i + 1}`, {
    pathOrder: i + 1, sortOrder: i + 1, reward,
    status: i < done ? "completed" : null,
    placement: i < done ? "completed" : i === done ? "active" : i === done + 1 && can ? "path_next" : "hidden",
    canAccept: can, reasons: can ? [] : ["core_level"],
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
const tiersOf = (ladder, kind) => ladder.steps.filter((step) => step.kind === kind).map((step) => step.tier);

{
  assert.deepEqual(pathNominalLevels(PATH_REWARDS), [0, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3], "the guided path from $1 climbs one level at a time");
  assert.equal(coreForLevel(4), 16, "…and ends just below the first gate");
  assert.equal(chapterOfLevel(0), 0);
  assert.equal(chapterOfLevel(3), 0);
  assert.equal(chapterOfLevel(4), 1);
  assert.equal(chapterOfLevel(MAX_LEVEL), 9, "the last chapter ends at the last level");

  // A new person: Core $1, level 0.
  const fresh = ladderFor(0, 1, 0);
  assert.equal(fresh.chapter, 0);
  assert.deepEqual(fresh.levels, [0, 1, 2, 3]);
  assert.equal(fresh.homeTier, 0);
  assert.deepEqual(fresh.ready, [false, false, false, false, false], "no platform works yet");
  assert.deepEqual([fresh.gate.level, fresh.gate.need, fresh.gate.open], [4, 16, false]);
  assert.deepEqual(tiersOf(fresh, "path"), [0, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3], "path steps stand where the Core growth takes the person");
  assert.equal(fresh.steps[0].state, "current", "the first step is the current task");
  assert.equal(fresh.focus, 0, "and the hero stands by it");
  assert.equal(fresh.steps[1].state, "ahead", "step 2 waits for level 1");
  assert.deepEqual([fresh.pads[0].level, fresh.pads[0].need, fresh.pads[0].progress], [1, 2, 0.5], "the first platform wants level 1 ($2); the Core has $1 of it");
  assert.equal(fresh.pads[1].progress, 0, "platforms above the hero have not started");
  assert.equal(fresh.canEnter, false);
  // «N stones on level N»: previews of the levels ahead fill terrace N with up to N side stones.
  const sideCount = (tier) => fresh.steps.filter((step) => step.kind === "side" && step.tier === tier).length;
  assert.deepEqual([0, 1, 2, 3].map(sideCount), [0, 1, 2, 3], "terrace of level N shows N side stones while the person looks forward");
  assert.ok(fresh.steps.filter((step) => step.kind === "side").every((step) => step.state === "ahead" && step.lock === "level" && step.needLevel === step.tier), "and they are locked by the level of the terrace");

  // After the first step: Core $2, level 1 — the first platform works, step 2 is on the hero's terrace.
  const one = ladderFor(1, 2, 1);
  assert.equal(one.homeTier, 1);
  assert.deepEqual(one.ready, [true, false, false, false, false]);
  assert.equal(one.steps.find((step) => step.id === "p2").tier, 1);
  assert.equal(one.steps.find((step) => step.id === "p2").state, "current");
  assert.equal(one.steps.find((step) => step.id === "p1").state, "done");
  assert.equal(one.steps.find((step) => step.id === "p3").tier, 1, "a step that can be taken now never stands above the hero");
  assert.equal(one.steps.find((step) => step.id === "p3").state, "open");
  assert.ok(one.steps.find((step) => step.id === "p3").canTake, "and can be taken from the trail");
  assert.deepEqual(one.steps.filter((step) => step.kind === "side" && step.state === "open").map((step) => step.tier), [1], "an available side task stands on the terrace of its level, and level 1 has room for one");
  assert.equal(one.hidden, 2, "the other two tasks that can be taken are in the list of tasks, and the scene says so");

  // Level 2 ($4): terraces 0 and 1 are behind, the hero is on terrace 2 with its steps.
  const two = ladderFor(2, 4.9, 3);
  assert.equal(two.homeTier, 2);
  assert.deepEqual(two.ready, [true, true, false, false, false]);
  assert.equal(two.steps.find((step) => step.id === "p3").tier, 2);
  assert.equal(two.pads[2].level, 3);
  assert.ok(Math.abs(two.pads[2].progress - (4.9 - 4) / (8 - 4)) < 1e-9, "the platform to level 3 charges with the Core between $4 and $8");
  assert.equal(two.pads[0].progress, 1);

  // Done at level 3 with a full path: the gate is nearly there.
  const top = ladderFor(3, 15.5, 12);
  assert.equal(top.homeTier, 3);
  assert.equal(top.current, -1, "no current task: everything on the path is done");
  assert.equal(top.pathDone, 12);
  assert.ok(Math.abs(top.gate.progress - (15.5 - 8) / 8) < 1e-9);
  assert.equal(top.gate.open, false);

  // The next chapter: the first gate is open at $16, and the mountain moves on.
  const open = ladderFor(4, 17, 12);
  assert.equal(open.chapter, 1);
  assert.deepEqual(open.levels, [4, 5, 6, 7]);
  assert.equal(open.base, 4);
  assert.deepEqual([open.gate.level, open.gate.need], [8, 250]);
  assert.equal(open.homeTier, 0);
  assert.equal(open.steps.filter((step) => step.kind === "path").length, 0, "the finished path stays in the first chapter");
  const staying = ladderFor(4, 17, 12, { chapter: 0 });
  assert.equal(staying.chapter, 0, "a person can stay on the mountain they know until they walk through the gate");
  assert.equal(staying.gate.open, true);
  assert.equal(staying.canEnter, true);
  assert.equal(staying.homeTier, TIER_COUNT, "the hero stands at the open gate");
  assert.deepEqual(staying.ready, [true, true, true, true, false].map((flag, t) => (t < TIER_COUNT ? flag : false)));
  assert.equal(staying.focus, -1);
  assert.equal(ladderFor(1, 2.5, 1, { chapter: 5 }).chapter, 0, "a chapter above the person's level is not shown");

  // Taken and finished side tasks.
  const busy = buildLadder({
    quests: [
      ...pathRows(12, 3),
      row("taken", { status: "accepted", placement: "accepted", difficulty: 2, sortOrder: 1 }),
      row("recent", { status: "completed", placement: "completed", difficulty: 2, sortOrder: 2, updatedAt: new Date(Date.now() - 3600_000).toISOString() }),
      row("old", { status: "completed", placement: "completed", difficulty: 2, sortOrder: 3, updatedAt: new Date(Date.now() - 9 * 24 * 3600_000).toISOString() }),
      row("easy", { placement: "available", difficulty: 1, sortOrder: 4 })
    ],
    level: 3, balance: 12
  });
  const byId = (id) => busy.steps.find((step) => step.id === id);
  assert.equal(byId("taken").state, "open");
  assert.ok(byId("taken").taken && !byId("taken").canTake, "a taken task is opened, not taken again");
  assert.equal(byId("recent").state, "done", "a task finished today still shows, lit");
  assert.equal(byId("old"), undefined, "an old finished side task is not shown");
  assert.equal(byId("easy").tier, 1);
  assert.equal(byId("taken").tier, 2);

  // Room for N tasks on the terrace of level N, whatever the catalog offers; tasks already taken always stay.
  const sidesOn = (ladder, tier) => ladder.steps.filter((step) => step.kind === "side" && step.tier === tier);
  const rich = ladderFor(3, 12, 12);
  assert.deepEqual([0, 1, 2, 3].map((t) => sidesOn(rich, t).length), [0, 1, 2, 3], "level N shows N tasks when the catalog has plenty");
  assert.ok(rich.hidden > 0, "and the rest are in the list");
  const crowded = buildLadder({ quests: [...pathRows(12, 1), row("t1", { status: "accepted", placement: "accepted" }), row("t2", { status: "accepted", placement: "accepted", sortOrder: 2 }), row("t3", { placement: "available", sortOrder: 3 })], level: 1, balance: 2 });
  assert.equal(sidesOn(crowded, 1).length, 2, "two taken tasks stand on level 1 although it has room for one");
  assert.ok(sidesOn(crowded, 1).every((step) => step.taken), "and the free task waits in the list");
  assert.equal(crowded.hidden, 1);

  // Locked: a path step far ahead says which step to start; a task behind a prerequisite says so.
  const gated = buildLadder({ quests: pathRows(2, 2), level: 2, balance: 4 });
  const locked = gated.steps.find((step) => step.id === "p8");
  assert.equal(locked.state, "ahead");
  assert.equal(locked.lock, "step");
  assert.equal(locked.needStep, 3, "start step 3 first");
  assert.equal(gated.steps.find((step) => step.id === "p3").state, "current");

  // Order and shape: sorted by terrace, path first, every stone in the layout slots.
  for (const ladder of [fresh, one, two, top, open, staying, busy]) {
    const slots = ladderSlots(ladder);
    slots.forEach((slot, index) => {
      if (index === 0) return;
      const before = slots[index - 1];
      assert.ok(before.tier < slot.tier || (before.tier === slot.tier && !(before.kind === "side" && slot.kind === "path")), "sorted by terrace, path stones first");
    });
    assert.ok(ladder.steps.every((step) => step.tier >= 0 && step.tier < TIER_COUNT));
    checkLayout(Array.from({ length: TIER_COUNT }, (_, t) => ({ road: slots.filter((s) => s.tier === t && s.kind === "path").length, side: slots.filter((s) => s.tier === t && s.kind === "side").length })), "ladder");
    trailLayout(slots);
    assert.ok(new Set(ladder.steps.map((step) => step.id)).size === ladder.steps.length, "no task twice");
  }
  assert.equal(buildLadder({ quests: [], level: 0, balance: 1 }).steps.length, 0);
  assert.equal(buildLadder({ quests: pathRows(0), level: Number.NaN, balance: Number.NaN }).homeTier, 0, "missing numbers are zero");
}

assert.match(trailColor(0, 12), /^#[0-9a-f]{6}$/);
assert.notEqual(trailColor(0, 12), trailColor(11, 12));
assert.equal(biomeFor(0, false).key, "meadow");
assert.equal(biomeFor(4, false).key, "meadow", "biomes repeat on tall mountains");
assert.equal(biomeFor(3, true).key, "summit");
assert.equal(trailUi("levelOf", "en", { n: 3 }), "Level 3");
assert.equal(trailUi("levelOf", "ru", { n: 3 }), "Уровень 3");
assert.equal(trailUi("coreNext", "ru", { have: "$2", need: "$4" }), "Ядро $2 из $4");
assert.equal(trailUi("padTagLevel", "en", { n: 2 }), "Lv. 2");
console.log("trail scene ok");
