// Checks the communities catalog: unique ids and slugs, both languages filled, every project of the
// migration has content, and the «best» order prefers fresh activity.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COMMUNITIES, COMMUNITY_RULES, communityBySlug, communityPostScore, pickJsonText } from "../lib/communities.ts";

const ids = new Set(COMMUNITIES.map((c) => c.id));
const slugs = new Set(COMMUNITIES.map((c) => c.slug));
assert.equal(ids.size, COMMUNITIES.length, "ids unique");
assert.equal(slugs.size, COMMUNITIES.length, "slugs unique");
for (const c of COMMUNITIES) {
  assert.match(c.slug, /^[a-z0-9-]+$/, c.slug);
  for (const lang of ["ru", "en"]) {
    assert.ok(c.title[lang] && c.tagline[lang] && c.mission[lang], `${c.slug} ${lang} texts`);
    assert.ok(c.values[lang].length >= 3 && c.facts[lang].length >= 3, `${c.slug} ${lang} lists`);
  }
  assert.equal(c.values.ru.length, c.values.en.length, `${c.slug} values ru/en`);
  assert.equal(c.facts.ru.length, c.facts.en.length, `${c.slug} facts ru/en`);
}
assert.equal(COMMUNITY_RULES.ru.length, COMMUNITY_RULES.en.length);

const sql = readFileSync(new URL("../supabase/migrations/20261209020000_communities_v1.sql", import.meta.url), "utf8");
for (const c of COMMUNITIES) assert.ok(sql.includes(`'${c.id}'`), `migration has ${c.slug}`);

assert.equal(communityBySlug("debt")?.id, "9b0f4180-3c42-4a4f-8f52-9a2d9adf1005");
assert.equal(communityBySlug("nope"), null);
assert.equal(pickJsonText({ ru: "а", en: "b" }, "ru"), "а");
assert.equal(pickJsonText({ ru: "а", en: "b" }, "es"), "b");

const now = Date.parse("2026-12-09T12:00:00Z");
const fresh = { likes: 2, comments: 1, publishedAt: "2026-12-09T10:00:00Z", createdAt: "2026-12-09T10:00:00Z" };
const old = { likes: 20, comments: 5, publishedAt: "2026-11-20T10:00:00Z", createdAt: "2026-11-20T10:00:00Z" };
assert.ok(communityPostScore(fresh, now) > communityPostScore(old, now), "fresh activity ranks higher");
console.log(`communities ok: ${COMMUNITIES.length}`);
