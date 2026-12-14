import { execFileSync } from "node:child_process";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import { simulate } from "./mentor-economy.mjs";

const { timeline, events } = simulate();
assert.deepEqual(simulate().events, events);
assert.equal(new Set(events.map((e) => e.id)).size, events.length);
assert.throws(() => simulate({ match: 101 }));
for (const n of ["mark", "alina"]) {
  const at = (d) => timeline[d - 1][n];
  assert.equal(at(14).core, 1630);
  assert.equal(at(14).level, 4);
  assert.equal(at(17).core, 1730);
  assert.equal(at(18).wallet, n === "mark" ? 350 : 650);
  assert.equal(at(22).core, 1830);
  for (const key of ["budget", "consent", "ready", "match", "completion", "wishes"]) {
    assert.equal(simulate({ [key]: 0 }).timeline.at(-1)[n].completed, 0);
  }
  for (const [i, row] of timeline.entries()) {
    const a = row[n];
    assert.ok(a.wallet >= 0 && a.core >= (i ? at(i).core : 0));
    assert.ok(
      Math.abs(a.wallet + a.core - (a.rewards + a.interest + a.walletRewards + a.sales - a.purchases - a.withdrawn)) <
        1e-6,
    );
    assert.equal(a.peerSales, row[n === "mark" ? "alina" : "mark"].purchases);
    assert.ok(a.completed <= a.accepted && a.accepted <= a.matched && a.matched <= a.funded);
  }
}
assert.equal(simulate({ wishes: 0 }).events.at(-1).status, "insufficient");
const high = simulate({ consent: 100, ready: 100, match: 100, completion: 100, budget: 100000, days: 28 }).timeline.at(
  -1,
);
assert.equal(high.mark.completed, 3);
assert.equal(high.alina.completed, 2);
assert.equal(high.mark.purchases, 2000);
assert.equal(high.alina.peerSales, 2000);
console.log("Mentor economy OK");

// Exercise the exact inline script, including its transitive dependencies.
const html = execFileSync(process.execPath, ["--no-warnings", "scripts/mentor-report.mjs"], { encoding: "utf8" });
const elements = { "#controls": { append() {} }, "#days": { value: 90 }, "#cards": {}, "#blocked": {}, "#save": {} };
const document = {
  querySelector: (key) => elements[key],
  createElement: () => ({ querySelector: () => ({ checked: true, value: 25 }) }),
};
const drawReport = runInNewContext(
  html.split("<script>")[1].split("</script>")[0] + ";options=>{Object.assign(cfg,defaults,options);draw()}",
  { document },
);
for (const wishes of [0, 20]) {
  drawReport({ wishes });
  const expected = simulate({ wishes }).timeline[89];
  for (const name of ["mark", "alina"])
    assert.ok(elements["#cards"].innerHTML.includes("$" + (expected[name].core / 100).toFixed(2)));
}
