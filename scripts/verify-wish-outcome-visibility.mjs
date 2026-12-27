// Exercise the actual card after wish selection. No network, account, reward or event writes.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const path = readFileSync("components/PathHome.tsx", "utf8");
const nav = readFileSync("components/AppNavigation.tsx", "utf8");
assert.match(path, /className="path-destination"[\s\S]*?<\/button>\s*\{!\(guided && firstWeek\) && <WishOutcomeCheck active=\{active\} \/>\}/);
assert.equal(nav.match(/<WishOutcomeCheck/g)?.length, 1);
assert.ok(nav.includes("!pathHome && <WishOutcomeCheck active={showHome} />"), "legacy home only");
const source = readFileSync("components/WishOutcomeCheck.tsx", "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: {
  target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX
} });

function mount() {
  const events = [], writes = [], effects = [];
  let observe, visibility, dismissed = false;
  const document = {
    visibilityState: "hidden",
    addEventListener(name, fn) { assert.equal(name, "visibilitychange"); visibility = fn; },
    removeEventListener(name, fn) { assert.equal(fn, visibility); visibility = undefined; }
  };
  class Observer {
    constructor(callback) { observe = ratio => callback([{ intersectionRatio: ratio }]); }
    observe(node) { assert.ok(node); }
    disconnect() { observe = undefined; }
  }
  const jsx = (type, props) => {
    if (props.ref) props.ref.current = {};
    return { type, props };
  };
  const mocks = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    react: {
      useRef: current => ({ current }),
      useEffect: fn => effects.push(fn),
      useState: () => [{ id: "focus", title: "private" }, value => { dismissed = value === null; }]
    },
    "@/components/UserProvider": { useUserContext: () => ({ user: { id: "test" }, t: key => key }) },
    "@/lib/clientAnalytics": { trackClientEvent: (...args) => events.push(args) }
  };
  const exports = {};
  const window = { localStorage: { setItem: key => writes.push(key) } };
  new Function("exports", "require", "document", "window", "IntersectionObserver", outputText)(
    exports, key => mocks[key], document, window, Observer
  );
  const card = exports.default({ active: true });
  // Run only the observer effect. The data loader is outside this test.
  const dispose = effects.find(fn => fn.toString().includes("IntersectionObserver"))();
  const buttons = card.props.children.flatMap(child =>
    child.type === "div" ? child.props.children.flat() : [child]).filter(child => child.type === "button");
  return {
    events, ratio: value => observe(value),
    foreground() { document.visibilityState = "visible"; visibility(); },
    answer(index) {
      buttons[index].props.onClick();
      assert.equal(dismissed, true);
      assert.deepEqual(writes, ["openAbundanceWishOutcome.v1.test"]);
    },
    skip() {
      buttons.find(b => b.props.children === "experiment.checkin.skip").props.onClick();
      assert.equal(dismissed, true);
      assert.deepEqual(writes, ["openAbundanceWishOutcome.v1.test"]);
    },
    close() { dispose(); assert.equal(observe, undefined); assert.equal(visibility, undefined); }
  };
}

const card = mount();
card.ratio(1);
assert.deepEqual(card.events, [], "background tab");
card.ratio(0);
card.foreground();
card.ratio(0.49);
assert.deepEqual(card.events, [], "collapsed or mostly hidden");
card.ratio(0.5);
card.ratio(0);
card.ratio(1);
assert.deepEqual(card.events, [["wish_outcome_shown"]], "one view per card");
card.skip();
card.close();

const fast = mount();
fast.foreground();
fast.skip();
fast.close();
for (const sample of [card, fast]) {
  assert.deepEqual(sample.events, [["wish_outcome_shown"], ["wish_outcome_skipped"]]);
}
for (const [index, answer] of ["helped", "not_yet", "not_relevant"].entries()) {
  const sample = mount();
  sample.foreground();
  sample.answer(index);
  sample.close();
  assert.deepEqual(sample.events, [["wish_outcome_shown"], ["wish_outcome_answered", { answer, wish_id: "focus" }]]);
}
console.log("Wish outcome placement, visibility, answers and skip verified");
