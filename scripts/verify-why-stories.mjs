import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { followupKey, nextMorning, whyStory } from "../lib/whyStories.ts";
import { posts, publicationSql } from "./why-stories.mjs";

assert.equal(posts.length, 2);
assert.notEqual(posts[0].key, posts[1].key);
assert.equal(whyStory("another-story"), undefined);
for (const post of posts) {
  assert.equal(whyStory(post.key).pictures.length, 2);
  assert.ok(
    post.body.length > 1000 &&
      post.body.length < 12000 &&
      post.title.length <= 120,
  );
  for (const [file, alt] of post.pictures) {
    assert.equal(
      readFileSync("public" + file).toString("ascii", 8, 12),
      "WEBP",
    );
    assert.ok(alt);
  }
  assert.notEqual(
    followupKey("first", post.key),
    followupKey("second", post.key),
  );
}
assert.notEqual(
  followupKey("viewer", posts[0].key),
  followupKey("viewer", posts[1].key),
);
assert.equal(
  nextMorning(new Date(2026, 11, 31, 23, 59)),
  new Date(2027, 0, 1).getTime(),
);
assert.equal(
  nextMorning(new Date(2026, 2, 8, 1)),
  new Date(2026, 2, 9).getTime(),
);
const sql = publicationSql();
assert.match(sql, /on conflict do nothing/i);
assert.match(sql, /'abundance_story','published','public'/);
assert.doesNotMatch(sql, /\b(update|delete|drop|truncate)\b/i);
console.log("Two editorial stories, local follow-ups and publication verified");
