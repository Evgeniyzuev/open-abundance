import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const cwd = mkdtempSync(resolve(tmpdir(), "oa-memory-"));
const run = (name, args, input) =>
  spawnSync(
    process.execPath,
    [resolve("scripts/project-" + name + ".mjs"), ...args],
    { cwd, input: JSON.stringify(input), encoding: "utf8" },
  );
const id = "DEMO-001";
const record = {
  state: "active",
  owner: "AgentA",
  finding: "Secretary pilot checked",
  next: "Test",
  evidence: "docs/PROJECT_BRIEF.md",
};
const save = (revision, fields = {}) =>
  run("memory", ["save", id, String(revision)], { ...record, ...fields });
try {
  mkdirSync(resolve(cwd, "docs"));
  writeFileSync(
    resolve(cwd, "docs/MASTER_KANBAN.md"),
    "## Ближайший результат\nGoal\n## Work\n| DEMO-001 / test | task |",
  );
  writeFileSync(resolve(cwd, "docs/PROJECT_BRIEF.md"), "Brief");
  assert.deepEqual(JSON.parse(run("memory", []).stdout), []);
  assert.equal(save(0).status, 0);
  assert.notEqual(save(0).status, 0);
  assert.notEqual(save(1, { owner: "AgentB" }).status, 0);
  assert.notEqual(save(1, { next: "API_SECRET=private" }).status, 0);
  assert.notEqual(save(1, { next: "Bearer private" }).status, 0);
  assert.notEqual(save(1, { evidence: "docs/../other" }).status, 0);
  assert.notEqual(save(1, { chat: "raw" }).status, 0);
  assert.equal(save(1, { state: "handoff" }).status, 0);
  assert.equal(save(2, { owner: "AgentB" }).status, 0);
  const context = (args = []) =>
    JSON.parse(run("context", ["--json", ...args]).stdout);
  assert.equal(context().work[0].owner, "AgentB");
  assert.equal(context([id]).handoff.revision, 3);
  assert.equal(save(3, { state: "done", owner: "AgentB" }).status, 0);
  assert.deepEqual(context().work, []);
  assert.equal(context([id]).handoff.state, "done");
  console.log("Memory handoff verified");
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
