import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { packs, encode, decode, score, scene, day } from "../lib/duo.ts";
assert.equal(day(new Date(2027, 0, 1, 1)) - day(new Date(2026, 11, 31, 23)), 1);
assert.ok(packs.length >= 3);
for (const [pack, deck] of packs.entries()) {
  assert.equal(deck.questions.length, 5);
  for (const [a, b, ids, labels, prompt] of deck.questions) {
    assert.ok(a && b && prompt);
    assert.equal(new Set(ids).size, 4);
    assert.equal(new Set(labels).size, 4);
    for (const id of ids) assert.ok(existsSync("public" + scene(id)));
  }
  for (let k = 0; k < 1024; k++) {
    const picks = k.toString(4).padStart(5, "0");
    const round = {
      pack,
      picks,
      star: k % 5,
      note: "Ты помнишь? 🍒 & #",
      guesses: "",
    };
    const link = new URL(
      "https://example.org/duo?play=1&ref=test#" + encode(round),
    );
    assert.deepEqual(decode(link.hash.slice(1)), round);
    assert.equal(link.search, "?play=1&ref=test");
    assert.equal(score({ ...round, guesses: picks }).points, 5);
    const reply = decode(encode({ ...round, guesses: "00000" }));
    assert.equal(score(reply).points, picks.split("0").length - 1);
    assert.equal(score(reply).surprise, picks[round.star] === "0");
  }
}
const valid = { pack: 0, picks: "12300", star: 1, note: "", guesses: "" };
for (const bad of [
  { pack: 3e3 },
  { pack: -1 },
  { picks: 12300 },
  { picks: "1234" },
  { picks: "11114" },
  { star: 5 },
  { star: 1.2 },
  { guesses: "0123" },
  { note: "Z".repeat(91) },
])
  assert.equal(decode(encode({ ...valid, ...bad })), null);
for (const value of ["", "v2.a", "v1.!!!", "v1.a", "v1." + "X".repeat(801)])
  assert.equal(decode(value), null);
console.log(
  "Duo OK: scenes, daily boundary, all choices, reply scores and bad links",
);

// Mount the actual client in a fresh guest context. Run all first-render effects
// in order: an empty default round must never overwrite the incoming fragment.
import { readFileSync } from "node:fs";
import ts from "typescript";
import * as duo from "../lib/duo.ts";
const { outputText } = ts.transpileModule(
  readFileSync("app/duo/Duo.tsx", "utf8"),
  {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  },
);
function mount(round) {
  const effects = [],
    state = [],
    nodes = [],
    links = [],
    events = [];
  let cursor = 0;
  const jsx = (type, props) => {
    const node = { type, props };
    nodes.push(node);
    return node;
  };
  const mocks = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "lucide-react": {},
    "./Photo": { default: "photo" },
    "./duo.module.css": { default: {} },
    "@/lib/duo": duo,
    "@/lib/guestIdentity": {},
    "@/lib/myInviteCode": {},
    "@/lib/supabaseClient": {},
    "@/lib/clientAnalytics": {
      trackClientEvent: (...args) => events.push(args),
    },
    react: {
      useEffect: (fn) => effects.push(fn),
      useState: (initial) => {
        const key = cursor++;
        if (!(key in state)) state[key] = initial;
        return [
          state[key],
          (value) => {
            state[key] =
              typeof value === "function" ? value(state[key]) : value;
          },
        ];
      },
    },
  };
  const loc = new URL("https://example.org/duo?play=1#" + encode(round));
  const scope = {
    exports: {},
    require: (k) => mocks[k],
    location: loc,
    document: { addEventListener() {} },
    window: { addEventListener() {}, scrollTo() {} },
    localStorage: { getItem: () => String(day(new Date())) },
    navigator: { clipboard: { writeText: (link) => links.push(link) } },
  };
  new Function(...Object.keys(scope), outputText)(...Object.values(scope));
  function render() {
    nodes.length = cursor = effects.length = 0;
    scope.exports.default();
  }
  render();
  effects.forEach((fn) => fn());
  render();
  return {
    nodes,
    links,
    events,
    click(label) {
      const el = nodes.find(
        (x) =>
          x.type === "button" &&
          [x.props.children]
            .flat()
            .some((c) => c === label || c?.props?.children === label),
      );
      assert.ok(el, label);
      const result = el.props.onClick();
      render();
      return result;
    },
  };
}
const incoming = { ...valid, pack: 2, note: "Секрет 🍓" };
const friend = mount(incoming);
friend.click(duo.duoRu.guess);
for (const [i, n] of [...incoming.picks].entries())
  friend.click(packs[incoming.pack].questions[i][3][Number(n)]);
assert.ok(
  friend.nodes.some(
    (x) => x.type === "blockquote" && x.props.children === incoming.note,
  ),
);
await friend.click(duo.duoRu.copy);
const response = decode(new URL(friend.links[0]).hash.slice(1));
assert.deepEqual(response, { ...incoming, guesses: incoming.picks });
assert.ok(!JSON.stringify(friend.events).includes(incoming.note));
const author = mount(response);
assert.ok(
  author.nodes.some(
    (x) => x.type === "h2" && x.props.children === duo.duoRu.scoreTitles[5],
  ),
);
console.log("Duo cold invite, hidden note, reply and author reveal OK");

for (const [kind, theme] of duo.themes.entries()) {
  const invitation = { ...incoming, kind, name: "Лис", reply: "" };
  const key = duo.cardKey(invitation);
  assert.equal(duo.publicCard(key).headline, theme.headline);
  assert.ok(existsSync("public" + scene(theme.art)));
  assert.ok(duo.invitation(invitation).includes("Лис"));
  assert.ok(!duo.invitation(invitation).includes(invitation.note));
  assert.equal(duo.cardKey({ ...invitation, note: "   " }), "");
  assert.deepEqual(decode(encode(invitation)), invitation);
  const reply = { ...invitation, guesses: "00000", reply: "Привет! 🌊" };
  assert.equal(duo.cardKey(reply), "reply");
  assert.deepEqual(decode(encode(reply)), reply);
  assert.ok(
    mount(reply).nodes.some(
      (x) => x.type === "blockquote" && x.props.children === reply.reply,
    ),
  );
}
for (const bad of [
  { kind: 6 },
  { name: "A".repeat(33) },
  { name: "x\ny" },
  { reply: "unexpected" },
  { guesses: "00000", reply: "z".repeat(91) },
]) {
  assert.equal(decode(encode({ ...valid, ...bad })), null);
}
for (const key of ["__proto__", ["1"], "99", "<script>"])
  assert.equal(duo.publicCard(key).headline, duo.duoRu.title);
console.log(
  "Duo v2: six public previews, optional notes, signed invites and safe replies OK",
);
