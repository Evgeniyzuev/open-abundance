// Contract for sharing a feed video with the sharer's invitation (lib/videoInvite.ts).
import assert from "node:assert/strict";
import { endCardWindow, endCardOpacity, videoInviteLink, shortLinkLabel, videoInviteCaption } from "../lib/videoInvite.ts";

const long = endCardWindow(25);
assert.equal(long.start, 21.5);
assert.equal(endCardOpacity(21, long), 0);
assert.equal(endCardOpacity(22, long), 1);
assert.ok(endCardOpacity(21.6, long) > 0 && endCardOpacity(21.6, long) < 1);

const short = endCardWindow(5);
assert.equal(short.start, 3);
assert.deepEqual(endCardWindow(Number.NaN), { start: 0, fadeSeconds: 0 });

const link = videoInviteLink("https://open-abundance.vercel.app", "abc_123");
assert.equal(link, "https://open-abundance.vercel.app/i/abc_123?utm_source=video_share");
assert.equal(shortLinkLabel(link), "open-abundance.vercel.app/i/abc_123");

const ru = videoInviteCaption("17 сообщений с правками цен\nвторая строка", link, "ru");
assert.ok(ru.startsWith("17 сообщений с правками цен\n\n"));
assert.ok(!ru.includes("вторая строка"));
assert.ok(ru.includes(link) && ru.includes("QR"));
assert.ok(!/доход|income|заработ/i.test(ru), "no income wording in captions (filters)");
assert.ok(videoInviteCaption("", link, "en").startsWith("Join Open Abundance"));
console.log("video invite contract ok");
