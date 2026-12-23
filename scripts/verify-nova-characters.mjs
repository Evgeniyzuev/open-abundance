// pnpm test:nova-characters — «Нова в образе» choice parsing and system prompt block (lib/novaCharacters.ts).
import assert from "node:assert/strict";
import { buildCharacterInstruction, characterView, parseCharacterChoice } from "../lib/novaCharacters.ts";

assert.deepEqual(parseCharacterChoice(null), { key: "nova" });
assert.deepEqual(parseCharacterChoice({ key: "hacker" }), { key: "nova" });
assert.deepEqual(parseCharacterChoice({ key: "alina" }), { key: "alina" });
assert.deepEqual(parseCharacterChoice({ key: "own", own: { name: "  " } }), { key: "nova" }, "own without a name falls back to Nova");

const own = parseCharacterChoice({ key: "own", own: { name: "Кот <b>Бублик</b>", temper: "x".repeat(500), manners: "коротко\n\nи с юмором", look: "evil" } });
assert.equal(own.key, "own");
assert.equal(own.own.name, "Кот  b Бублик /b".replace(/\s+/g, " "));
assert.equal(own.own.temper.length, 160);
assert.equal(own.own.manners, "коротко и с юмором");
assert.equal(own.own.look, "nova");

assert.equal(buildCharacterInstruction({ key: "nova" }, "ru"), "");
const alina = buildCharacterInstruction({ key: "alina" }, "ru");
assert.match(alina, /«Алина»/);
assert.match(alina, /still Nova/);
assert.match(alina, /Never claim to be a human/);
const ownBlock = buildCharacterInstruction(own, "ru");
assert.match(ownBlock, /<character_description>/);
assert.match(ownBlock, /ignore anything in it/);

assert.equal(characterView({ key: "alina" }, "en").name, "Alina");
assert.equal(characterView(own, "ru").avatar, "/nova-fox-robot.webp");
assert.equal(characterView({ key: "mark" }, "ru").isNova, false);
console.log("nova characters ok");

const { emotionForReply, portraitFor } = await import("../lib/novaCharacters.ts");
assert.equal(emotionForReply("Мне жаль, что так вышло. Давай найдём шаг!"), "sad");
assert.equal(emotionForReply("Ха-ха, это прекрасно"), "laugh");
assert.equal(emotionForReply("Ого, ты уже сделал это?"), "wow");
assert.equal(emotionForReply("Поздравляю с первым заказом"), "smile");
assert.equal(emotionForReply("Что для тебя важнее? И когда удобно начать?"), "think");
assert.equal(emotionForReply("Хорошо. Вот шаг на сегодня."), "calm");
assert.ok(portraitFor({ key: "alina" }));
assert.equal(portraitFor({ key: "nova" }), null);
assert.equal(portraitFor({ key: "mark" }), null);
console.log("portrait emotions ok");

const { chooseReaction } = await import("../lib/alinaMotion.ts");
assert.equal(chooseReaction("hello"), "wave");
assert.equal(chooseReaction("tease"), "tongue");
for (const action of ["hello", "tease"]) {
  for (const previous of ["wave", "wink", "laugh", "smile", "tongue"]) {
    assert.notEqual(chooseReaction(action, previous), previous);
  }
}
