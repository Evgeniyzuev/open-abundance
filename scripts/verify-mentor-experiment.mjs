import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { START, mentorExperiment, schedules } from "../lib/mentorExperiment.ts";
import { DAILY_CORE_RATE } from "../lib/coreCalculator.ts";

const calendar = readFileSync(new URL("../docs/mentors/MARK_MONTH.md", import.meta.url), "utf8");
assert.deepEqual([...calendar.matchAll(/^\| \d\d\.\d\d \| (\d+) \|/gm)].map(m=>Number(m[1])), schedules.mark);
const stamp = i => new Date(Date.parse(START) + i * 86400000).toISOString().slice(0,10);
function journal(additions = []) {
  let balance = 7;
  return Array.from({length:61}, (_,i) => {
    const before = balance + (additions[i] ?? 0);
    balance = before * (1 + DAILY_CORE_RATE);
    return Object.freeze({accrual_date:stamp(i), core_before:before, core_after:balance});
  });
}
const rows = journal();
const run = (k,d,data=rows) => mentorExperiment(k, data.find(r=>r.accrual_date===stamp(d)).core_after, data, stamp(d));
for (const k of ["mark","alina"]) {
  const first = run(k,0);
  assert.equal(first.paid,0);
  assert.equal(first.history.length,1);
  const a = run(k,30);
  assert.equal(a.paid,300);
  assert.equal(a.level,8);
  assert.equal(a.accountLevel,2);
  assert.equal(a.history.length,30);
  assert.equal(run(k,60).paid,600);
  assert.deepEqual(run(k,30,rows.flatMap(row=>[row,row])),a);
  const expected = schedules[k].reduce((b,n)=>(b+n)*(1+DAILY_CORE_RATE),rows[0].core_after);
  assert.ok(Math.abs(a.balance-expected)<1e-8);
}
assert.notEqual(run("alina",1).paid,run("mark",1).paid);
assert.equal(run("mark",1,journal([0,1])).paid,1);
assert.equal(run("mark",2,journal([0,20])).paid,0);
assert.equal(run("mark",30,journal([0,20])).paid,280);
assert.equal(run("mark",30,journal([0,350])).paid,0);
// A pause in the calendar still includes that day's non-interest account growth.
const mark = journal([0, 0.35, 0, 0.03]);
const third = run("mark", 3, mark);
assert.equal(third.target, 10);
assert.equal(third.next, 10);
assert.equal(Number((third.actual + third.paid).toFixed(2)), 10.03);
for (const day of [11, 30]) {
  const snapshot = run("mark", day, mark);
  assert.equal(snapshot.target, day * 10);
  assert.equal(Number((snapshot.actual + snapshot.paid).toFixed(2)), snapshot.target);
}
const missing = run("mark",4,rows.filter((_,i)=>i!==2));
assert.equal(missing.pending,true);
assert.equal(missing.days,1);
assert.equal(missing.paid,2);
const source = readFileSync(new URL("../lib/mentorCoreServer.ts",import.meta.url),"utf8");
assert.doesNotMatch(source,/\.(rpc|upsert|insert|delete|update)\(/);
console.log("Demo growth, isolation, replay and calendar checks passed");
