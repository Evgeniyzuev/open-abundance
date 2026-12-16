// Checks the communities catalog: unique ids and slugs, both languages filled, every project of the
// migration has content, and the «best» order prefers fresh activity.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FUTURE_COVERS, FUTURE_SLUG, communityCover, COMMUNITIES, COMMUNITY_RULES, communityBySlug, communityPostScore, pickJsonText } from "../lib/communities.ts";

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

const sql = ["20261209020000_communities_v1", "20261216173521_ai_future_community"]
  .map((name) => readFileSync(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), "utf8")).join("\n");
assert.equal(communityBySlug(FUTURE_SLUG)?.title.ru, "Будущее с ИИ");
assert.equal(new Set(FUTURE_COVERS.map(({ id }) => id)).size, 4);
for (const cover of FUTURE_COVERS) {
  assert.equal(communityCover(FUTURE_SLUG, cover.id), cover);
  assert.ok(cover.alt.ru && cover.alt.en);
  assert.match(cover.url, /^\/why\/[a-z]+\.webp$/);
  assert.equal(readFileSync(new URL(`../public${cover.url}`, import.meta.url)).toString("ascii", 8, 12), "WEBP");
  assert.equal(communityCover("debt", cover.id), undefined);
}
for (const invalid of ["https://example.org/a.jpg", "../secret", {}, null, ["garden"]]) {
  assert.equal(communityCover(FUTURE_SLUG, invalid), undefined);
}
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
