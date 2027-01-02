// Contract for the mentors' season queue (lib/seasonQueue.ts, docs/mentors/SEASON_QUEUE.md, AUTOPOST.md).
import { mentorTitle } from "../lib/mentorTitles.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseSeasonQueue, checkSeasonQueue, seasonQueueSql, seasonStoryPayload, seasonSourceKey } from "../lib/seasonQueue.ts";

const sample = `# Title
### Марк, день 3: «Четыре черновика»

> Первая строка.
>
> ${"Текст. ".repeat(80)}
>
> P.S. Шаг.

Картинка: «A man.»

### Алина, день 3: «Тихо»

> ${"Свет. ".repeat(90)}
`;
const posts = parseSeasonQueue(sample);
assert.equal(posts.length, 2);
assert.equal(posts[0].mentor, "mark");
assert.equal(posts[0].day, 3);
assert.equal(posts[0].title, "Четыре черновика");
assert.match(posts[0].body, /^Первая строка\.\n\nТекст/);
assert.equal(posts[0].imagePrompt, "A man.");
assert.equal(posts[1].mentor, "alina");
assert.deepEqual(checkSeasonQueue(posts), []);
assert.equal(seasonSourceKey(posts[0]), "mentor:mark_sokolov:season-d03");

const payload = seasonStoryPayload(posts[1]);
assert.equal(payload.story.autopost, true);
assert.equal(payload.story.seriesKey, "alina_season");
assert.equal(payload.story.seriesOrder, 3);
assert.equal("bioRu" in payload.account, false, "queueing keeps the account bio");

const noPs = parseSeasonQueue(`### Марк, день 4: «Без P.S.»\n\n> ${"а ".repeat(300)}`);
assert.match(checkSeasonQueue(noPs).join(), /P\.S\./);
const rule = parseSeasonQueue(`### Алина, день 4: «X»\n\n> ${"б ".repeat(300)} гарантированный доход`);
assert.match(checkSeasonQueue(rule).join(), /гарантир/);

const sql = seasonQueueSql(posts);
assert.match(sql, /source_key = 'mentor:mark_sokolov:season-d03'/);
assert.match(sql, /if current_status = 'published' then\s+return;/, "a published post is never pulled back");
assert.match(sql, /autopost_queued = true/);
assert.equal((sql.match(/do \$oa\$/g) || []).length, 2);

// The real queue must pass the season rules and cover days in order for both mentors.
const queue = parseSeasonQueue(readFileSync("docs/mentors/SEASON_QUEUE.md", "utf8"));
assert.deepEqual(checkSeasonQueue(queue), []);
for (const mentor of ["mark", "alina"]) {
  const days = queue.filter((post) => post.mentor === mentor).map((post) => post.day);
  assert.ok(days.length >= 7, `${mentor}: at least a week in the queue`);
  days.forEach((day, index) => assert.equal(day, days[0] + index, `${mentor}: days go in order`));
}

for (const mentor of ["mark", "alina"]) {
  for (const day of [27, 28]) {
    const post = { ...posts[0], mentor, day };
    const { story } = seasonStoryPayload(post);
    assert.ok(story.coverUrl.includes(`/editorial/${mentor}-season/day-${day}-`));
    assert.ok(story.coverAltRu && story.coverAltEn);
    assert.ok(seasonQueueSql([post]).includes(story.coverUrl));
  }
}
assert.ok(!seasonQueueSql(posts).includes("feed_post_media"));

// Check the English season against real publication keys, including zero-padded days.
for (const mentor of ["mark", "alina"]) {
  const titles = new Set();
  for (let day = 1; day <= 40; day++) {
    const episode = day === 1 ? { mentor, day } : queue.find(p => p.mentor === mentor && p.day === day);
    assert.ok(episode, `${mentor}: missing day ${day}`);
    const title = mentorTitle(seasonSourceKey(episode));
    assert.ok(title?.trim(), `${mentor}: missing English headline for day ${day}`);
    titles.add(title);
  }
  assert.equal(titles.size, 40, `${mentor}: duplicate English headline`);
}
assert.equal(mentorTitle("mentor:mark_sokolov:season-d37"), "The Knot");
assert.equal(mentorTitle("mentor:alina_agitova:season-d40"), "The Part Where You’re Little");
assert.equal(mentorTitle("mentor:unknown:season-d37"), undefined);
assert.equal(mentorTitle("mentor:alina_agitova:season-d99999"), undefined);

const migration = readFileSync("supabase/migrations/20261202160000_feed_autopost_series.sql", "utf8");
assert.match(migration, /enabled boolean not null default false/, "autoposting is off until the operator turns it on");
assert.match(migration, /cron\.schedule\(\s*'open-abundance-autopost-stories'/);
console.log("season queue contract ok");
