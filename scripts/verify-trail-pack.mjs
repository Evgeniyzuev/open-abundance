// pnpm test:trail-pack — the backpack of «Тропа роста»: the catalog, the stored pack, where things are found (lib/trailPack.ts).
import assert from "node:assert/strict";
import {
  GLADE_THEMES, TRAIL_ITEMS, collectFind, emptyPack, equipItem, hashSeed, itemName, itemsOfSlot, lockedAtLevel, loadoutOf, lootRng, markSeen, parseTrailPack, planFinds, serializeTrailPack,
  takeOffAll, trailItem, trailPackKey, unseenCount
} from "../lib/trailPack.ts";

// ---------------------------------------------------------------------------------------------------------------------
// The catalog.
assert.equal(TRAIL_ITEMS.length, 23);
assert.equal(new Set(TRAIL_ITEMS.map((item) => item.key)).size, TRAIL_ITEMS.length, "keys are unique");
assert.deepEqual([itemsOfSlot("hand").length, itemsOfSlot("top").length, itemsOfSlot("hat").length], [12, 5, 6]);
for (const item of TRAIL_ITEMS) {
  assert.ok(/^[a-z]+$/.test(item.key), `key ${item.key}`);
  assert.ok(["hand", "top", "hat"].includes(item.slot));
  assert.ok(Number.isInteger(item.minLevel) && item.minLevel >= 0 && item.minLevel <= 7, `${item.key} level`);
  assert.ok(item.ru.length > 2 && item.en.length > 2 && item.emoji.length > 0, `${item.key} names`);
  assert.equal(itemName(item, "ru"), item.ru);
  assert.equal(itemName(item, "en"), item.en);
  assert.equal(item.slot === "hat" ? typeof (item.coversHair ?? false) : "boolean", "boolean");
}
assert.equal(trailItem("apple")?.slot, "hand");
assert.equal(trailItem("nope"), null);
assert.equal(trailItem(null), null);
// The first mountain already has things to find in every slot kind that fits a small start: the simple items are level 0.
assert.deepEqual(TRAIL_ITEMS.filter((item) => item.minLevel === 0).map((item) => item.key).sort(), ["apple", "cap", "stick", "tee"]);
assert.equal(lockedAtLevel(0), TRAIL_ITEMS.length - 4);
assert.equal(lockedAtLevel(7), 0);
assert.equal(lockedAtLevel(99), 0);

// ---------------------------------------------------------------------------------------------------------------------
// The pack stored on the device: broken records never break the scene.
assert.deepEqual(parseTrailPack(null), emptyPack());
assert.deepEqual(parseTrailPack("nope"), emptyPack());
assert.deepEqual(parseTrailPack("[]"), emptyPack());
assert.deepEqual(parseTrailPack('{"found":"x"}'), emptyPack());
assert.equal(trailPackKey("u1"), "oa.trail.pack:u1");
assert.equal(trailPackKey(null), "oa.trail.pack:guest");
{
  const parsed = parseTrailPack(JSON.stringify({ found: ["apple", "apple", "ghost", 7, "cap"], opened: ["L0:0:loose", "L0:0:loose", 3], seen: ["apple", "crown"], hand: "apple", top: "cap", hat: "apple" }));
  assert.deepEqual(parsed.found, ["apple", "cap"], "unknown and duplicate keys are dropped");
  assert.deepEqual(parsed.opened, ["L0:0:loose"]);
  assert.deepEqual(parsed.seen, ["apple"], "seen is only what is found");
  assert.deepEqual(loadoutOf(parsed), { hand: "apple", top: null, hat: null }, "a worn item must fit its slot");
  assert.equal(parseTrailPack(JSON.stringify({ found: [], hand: "apple" })).hand, null, "a worn item must be found");
  assert.deepEqual(parseTrailPack(serializeTrailPack(parsed)), parsed, "round trip");
}

// ---------------------------------------------------------------------------------------------------------------------
// Wearing and holding.
{
  let pack = { ...emptyPack(), found: ["apple", "stick", "cap", "tee"] };
  assert.equal(equipItem(pack, "rod"), pack, "not found yet: nothing happens");
  assert.equal(equipItem(pack, "ghost"), pack);
  pack = equipItem(pack, "apple");
  assert.equal(pack.hand, "apple");
  pack = equipItem(pack, "stick");
  assert.equal(pack.hand, "stick", "one thing in the hand: the new one replaces it");
  pack = equipItem(pack, "cap");
  pack = equipItem(pack, "tee");
  assert.deepEqual(loadoutOf(pack), { hand: "stick", top: "tee", hat: "cap" });
  assert.equal(equipItem(pack, "stick").hand, null, "the same item again takes it off");
  assert.deepEqual(loadoutOf(takeOffAll(pack)), { hand: null, top: null, hat: null });
  // The backpack opened: what was found counts as seen.
  assert.equal(unseenCount(pack), 4);
  const looked = markSeen(pack);
  assert.equal(unseenCount(looked), 0);
  assert.equal(markSeen(looked), looked, "nothing to change");
}

// ---------------------------------------------------------------------------------------------------------------------
// Where things are found.
const idsOf = (finds) => finds.map((find) => find.id);
{
  const one = planFinds({ userId: "u1", level: 0, count: 1, pack: emptyPack() });
  assert.equal(one.length, 2, "the first mountain has two places: on the step and in the chest");
  assert.deepEqual(one.map((find) => find.kind).sort(), ["chest", "loose"]);
  assert.ok(one.every((find) => find.tier === 0 && find.id.startsWith("L0:0:")));
  assert.ok(one.every((find) => trailItem(find.item)?.minLevel === 0), "level 0 gives level 0 items");
  assert.deepEqual(planFinds({ userId: "u1", level: 0, count: 1, pack: emptyPack() }), one, "the same every time");
  const others = ["u2", "u3", "u4", "u5"].map((id) => planFinds({ userId: id, level: 0, count: 1, pack: emptyPack() }).map((find) => `${find.kind}:${find.item}`).join());
  assert.ok(new Set([...others, one.map((find) => `${find.kind}:${find.item}`).join()]).size > 1, "people get different things in different places");

  // Several steps: every item once, every place once, only what the level can give.
  for (let level = 0; level <= 10; level += 1) {
    const count = Math.max(1, level);
    const finds = planFinds({ userId: "u1", level, count, pack: emptyPack() });
    assert.equal(new Set(finds.map((find) => find.item)).size, finds.length, `level ${level}: no item twice`);
    assert.equal(new Set(idsOf(finds)).size, finds.length, `level ${level}: no place twice`);
    assert.ok(finds.length <= 2 * count);
    assert.ok(finds.every((find) => trailItem(find.item)?.minLevel <= level && find.tier >= 0 && find.tier < count), `level ${level}: fits the level and the mountain`);
    const wanted = Math.min(2 * count, TRAIL_ITEMS.filter((item) => item.minLevel <= level).length);
    assert.equal(finds.length, wanted, `level ${level}: as many as the places or the items allow`);
  }

  // Taking something empties its place and leaves every other place as it was.
  const before = planFinds({ userId: "u1", level: 3, count: 3, pack: emptyPack() });
  assert.equal(before.length, 6);
  for (const taken of before) {
    const pack = collectFind(emptyPack(), taken);
    assert.deepEqual(pack.found, [taken.item]);
    assert.deepEqual(pack.opened, [taken.id]);
    const after = planFinds({ userId: "u1", level: 3, count: 3, pack });
    assert.deepEqual(after, before.filter((find) => find.id !== taken.id), "the other places keep their things");
  }
  assert.equal(collectFind(emptyPack(), { id: "x", item: "ghost", tier: 0, kind: "loose" }).found.length, 0, "an unknown item adds nothing");
  const twice = collectFind(collectFind(emptyPack(), before[0]), before[0]);
  assert.deepEqual(twice.found, [before[0].item]);
  assert.deepEqual(twice.opened, [before[0].id]);

  // Walking up the levels and taking everything on the way finds the whole catalog, in pace with the levels.
  let pack = emptyPack();
  const history = [];
  for (let level = 0; level <= 8; level += 1) {
    for (const find of planFinds({ userId: "u1", level, count: Math.max(1, level), pack })) pack = collectFind(pack, find);
    history.push(pack.found.length);
    assert.equal(planFinds({ userId: "u1", level, count: Math.max(1, level), pack }).length, 0, `level ${level}: every place is emptied`);
  }
  assert.deepEqual(history, [2, 4, 8, 14, 18, 20, 22, 23, 23], "found by level");
  assert.equal(pack.found.length, TRAIL_ITEMS.length);
  // Something skipped on a lower level is still there on a higher one.
  let skipper = emptyPack();
  const level2 = planFinds({ userId: "u9", level: 2, count: 2, pack: skipper });
  skipper = collectFind(skipper, level2[0]);
  const level3 = planFinds({ userId: "u9", level: 3, count: 3, pack: skipper });
  assert.equal(level3.length, 6);
  assert.ok(level3.every((find) => !skipper.found.includes(find.item)));
  // The packs of two people do not touch.
  assert.notDeepEqual(planFinds({ userId: "a", level: 4, count: 4, pack: emptyPack() }).map((find) => find.item), planFinds({ userId: "b", level: 4, count: 4, pack: emptyPack() }).map((find) => find.item));
  // Missing numbers behave.
  assert.equal(planFinds({ userId: null, level: Number.NaN, count: Number.NaN, pack: emptyPack() }).length, 2);
}

// Stable randomness.
assert.equal(hashSeed("abc"), hashSeed("abc"));
assert.notEqual(hashSeed("abc"), hashSeed("abd"));
{
  const find = { id: "L2:1:loose", item: "apple", tier: 1, kind: "loose" };
  const a = lootRng(find);
  const b = lootRng(find);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
  assert.notEqual(lootRng({ ...find, id: "L2:1:chest" })(), lootRng(find)());
}

// ---------------------------------------------------------------------------------------------------------------------
// Side glades: a glade gives a thing of the wish's sphere ("general" without the life path), once.
{
  for (const [sphere, keys] of Object.entries(GLADE_THEMES)) for (const key of keys) assert.ok(trailItem(key), `${sphere}: ${key} is in the catalog`);
  const none = planFinds({ userId: "u1", level: 6, count: 6, pack: emptyPack() });
  assert.ok(none.every((find) => find.kind !== "glade"), "no sphere asked, no glades");
  const plain = planFinds({ userId: "u1", level: 6, count: 6, pack: emptyPack(), sphere: "general" }).filter((find) => find.kind === "glade");
  assert.ok(plain.length >= 3, "the general sphere (no life path) still gives glades");
  for (const glade of plain) assert.ok(GLADE_THEMES.general.includes(glade.item), `${glade.item} belongs to the general mix`);
  const withSphere = planFinds({ userId: "u1", level: 6, count: 6, pack: emptyPack(), sphere: "learning" });
  const glades = withSphere.filter((find) => find.kind === "glade");
  assert.ok(glades.length >= 3, "glades appear on the terraces");
  for (const glade of glades) assert.ok(GLADE_THEMES.learning.includes(glade.item), `${glade.item} belongs to the sphere`);
  assert.equal(new Set(withSphere.map((find) => find.item)).size, withSphere.length, "no thing lies in two places");
  assert.deepEqual(withSphere, planFinds({ userId: "u1", level: 6, count: 6, pack: emptyPack(), sphere: "learning" }), "the same every time");
  assert.deepEqual(planFinds({ userId: "u1", level: 6, count: 6, pack: emptyPack(), sphere: "nope" }), none, "an unknown sphere changes nothing");
  const taken = collectFind(emptyPack(), glades[0]);
  assert.ok(taken.opened.includes(glades[0].id) && taken.found.includes(glades[0].item));
  assert.ok(!planFinds({ userId: "u1", level: 6, count: 6, pack: taken, sphere: "learning" }).some((find) => find.id === glades[0].id), "an emptied glade stays empty");
}
console.log("trail pack ok");
