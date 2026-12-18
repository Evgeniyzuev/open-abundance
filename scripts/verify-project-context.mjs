import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const run = (...args) => spawnSync(process.execPath, ["scripts/project-context.mjs", ...args], { encoding: "utf8" });
const read = file => readFileSync(file, "utf8");
const id = "PARTICIPATION-001";
const plain = run();
assert.equal(plain.status, 0, plain.stderr);
assert.ok(!plain.stdout.includes("| " + id));
const result = run(id, "--json");
assert.equal(result.status, 0, result.stderr);
const packet = JSON.parse(result.stdout);
assert.equal(packet.version, 1);
assert.equal(packet.taskId, id);
assert.ok(packet.trackerRow.startsWith("| " + id + " "));
assert.ok(plain.stdout.includes(packet.goal));
assert.ok(Buffer.byteLength(result.stdout) <= 8192);
assert.equal(JSON.parse(run("--json").stdout).trackerRow, null);
for (const args of [["UNKNOWN-00000"], [id, id], ["--upload"]]) assert.notEqual(run(...args).status, 0);
for (const [, target] of read("docs/AI_OPERATIONS.md").matchAll(/\]\(([^)#\s]+)/g)) {
  if (!target.startsWith("https://")) assert.ok(statSync(resolve("docs", target)).isFile());
}
const index = read("public/llms.txt");
assert.ok(index.includes("/llms-full.txt"));
assert.doesNotMatch(index, /\/api\/internal|SECRET|TOKEN/);
assert.match(read("app/why/page.tsx"), /id="participation"/);
console.log("Project context, routing and public handoff verified");
