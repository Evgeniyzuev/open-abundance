import assert from "node:assert/strict";
const p = await import("../lib/interestProfile.ts");
const f = await import("../lib/taskFeed.ts");
const g = await import("../lib/playGame.ts");

const NOW = Date.UTC(2027, 0, 1, 12);
const DAY = 24 * 60 * 60 * 1000;

// Dwell → signal.
assert.equal(p.dwellSignal(600), "skip");
assert.equal(p.dwellSignal(2500), "glance");
assert.equal(p.dwellSignal(8000), "view");
assert.equal(p.dwellSignal(30_000), "read");
assert.equal(p.dwellSignal(5 * 60_000), "view", "a phone put down is not deep reading");

// Nothing known at first: no top interests, no card text claims.
let profile = p.emptyProfile();
assert.deepEqual(p.topInterests(profile, NOW), []);

// Lingering on health, flicking past money: health becomes a top interest, money a cold one.
for (let i = 0; i < 4; i += 1) profile = p.recordSignal(profile, "health", "read", NOW);
profile = p.recordSignal(profile, "health", "want", NOW);
for (let i = 0; i < 4; i += 1) profile = p.recordSignal(profile, "money", "skip", NOW);
assert.deepEqual(p.topInterests(profile, NOW), ["health"]);
assert.deepEqual(p.coldTopics(profile, NOW), ["money"]);
assert.match(p.interestHook("health", "ru"), /про здоровье/);

// Unknown topic or junk: ignored.
assert.equal(p.recordSignal(profile, "nonsense", "want", NOW), profile);
assert.deepEqual(p.readProfile("{bad json"), p.emptyProfile());
assert.deepEqual(p.readProfile(JSON.stringify(profile)).topics.health.shows, 4);

// Interest fades: a month later the same signals are no longer enough evidence.
assert.deepEqual(p.topInterests(profile, NOW + 40 * DAY), []);

// Prior from picked wishes counts, but is not stored.
const prior = p.withPrior(p.emptyProfile(), { business: 3 }, NOW);
assert.deepEqual(p.topInterests(prior, NOW), ["business"]);

// Ordering: liked topic comes most, others still show up (no bubble), input order kept within a topic.
const cards = [];
for (const topic of p.INTEREST_TOPICS) for (let i = 0; i < 6; i += 1) cards.push({ id: `${topic}${i}`, topic });
let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const ordered = p.orderByInterest(cards, (c) => c.topic, profile, NOW, random);
assert.equal(ordered.length, cards.length);
const first12 = ordered.slice(0, 12).map((c) => c.topic);
const health = first12.filter((t) => t === "health").length;
assert.ok(health >= 4, `health should lead, got ${health} of 12: ${first12}`);
assert.ok(new Set(first12).size >= 4, `other topics still show: ${first12}`);
assert.ok(first12.filter((t) => t === "money").length <= 1, "cold topic is rare early");
assert.deepEqual(ordered.filter((c) => c.topic === "health").map((c) => c.id), ["health0", "health1", "health2", "health3", "health4", "health5"]);
// Empty profile: every topic gets a turn in the first round (exploration, UCB).
const cold = p.orderByInterest(cards, (c) => c.topic, p.emptyProfile(), NOW, () => 0.99);
assert.equal(new Set(cold.slice(0, 8).map((c) => c.topic)).size, 8);
// Cards without topic still come.
const mixed = p.orderByInterest([{ id: "a" }, { id: "b", topic: "health" }], (c) => c.topic, profile, NOW, () => 0.99);
assert.equal(mixed.length, 2);

// Topic guess for posts.
assert.equal(p.guessTopic("Начал бегать по утрам и лучше сплю"), "health");
assert.equal(p.guessTopic("Нашла первого клиента на услугу"), "business");
assert.equal(p.guessTopic("просто так"), null);

// Games before sign-in: every trait maps to a topic; the game's top pick leads the feed afterwards.
for (const trait of g.TRAITS) assert.ok(p.isTopic(p.TRAIT_TOPIC[trait]), trait);
const played = p.learnTraits(p.emptyProfile(), [{ trait: "create", signal: "want" }, { trait: "adventure", signal: "more" }, { trait: "nonsense", signal: "want" }], NOW);
assert.ok(p.topicMean(played, "business", NOW) > p.topicMean(played, "experience", NOW));
assert.ok(p.topicMean(played, "experience", NOW) > 0);
const afterGame = p.orderByInterest(cards, (c) => c.topic, played, NOW, () => 0.99);
assert.equal(afterGame[0].topic, "business");
assert.deepEqual(p.topInterests(played, NOW), ["business", "experience"]);

// Chains carry a topic.
assert.equal(f.chainCard(f.CHAINS.find((c) => c.key === "breath"), "ru").topic, "health");

console.log("interest profile contract ok");
