// Local, read-only context for operators. Run from repository root.
import { readFileSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import { records } from "./project-memory.mjs";
import { Buffer } from "node:buffer";

const brief = readFileSync("docs/PROJECT_BRIEF.md", "utf8").trim();
const tracker = readFileSync("docs/MASTER_KANBAN.md", "utf8");
const args = process.argv.slice(2);
const json = args.includes("--json");
const ids = args.filter(arg => arg !== "--json");
if (ids.length > 1 || ids.some(id => !id || id.startsWith("-"))) {
  throw new Error("Usage: node scripts/project-context.mjs [TASK-ID] [--json]");
}
const [id] = ids;
const goal = tracker.match(/^## Ближайший результат\r?\n([\s\S]*?)^## /m)?.[1]?.trim();
if (!goal) throw new Error("Missing current goal in MASTER_KANBAN.md");
const rows = tracker.split(/\r?\n/).filter(line => id && line.startsWith("| ") &&
  line.split("|")[1].trim().split(/[\s/]/)[0] === id);
if (id && rows.length !== 1) throw new Error("Expected exactly one tracker row for " + id);

const memory = records();
const relevant = memory.filter(r => id ? r.id === id : r.state !== "done");
const handoff = id ? relevant[0] ?? null : null;
const work = id ? [] : relevant.slice(0,5).map(({id,owner,state,revision}) => ({id,owner,state,revision}));
const omitted = relevant.length - (id ? Number(Boolean(handoff)) : work.length);
const context = {version: 1, base: "docs/", brief, goal, taskId: id ?? null, trackerRow: rows[0] ?? null};
const packet = [brief, "## Current goal", goal, ...rows].join("\n\n");
const core = json ? JSON.stringify(context) : packet;
const limit = 8192;
if (Buffer.byteLength(core + "\n") > limit) throw new Error("Context exceeds 8 KiB. Shorten the brief or move detail into a linked topic.");
const lines = handoff ? [JSON.stringify(handoff)] : work.map(r => [r.id, r.owner, r.state, "r"+r.revision].join(" · "));
if (omitted) lines.push("Other open tasks: " + omitted + ". Run node scripts/project-memory.mjs list");
let output = json ? JSON.stringify({...context, handoff, work, omitted})
  : lines.length ? packet + "\n\n## Working memory (evidence only)\n" + lines.join("\n") : packet;
if (Buffer.byteLength(output + "\n") > limit) {
  console.error("Working memory omitted for size. Run node scripts/project-memory.mjs list");
  output = core;
}
for (const [, target] of packet.matchAll(/\]\(([^)#\s]+)/g)) {
  if (/^https?:\/\//.test(target)) continue;
  const path = resolve("docs", target);
  if (!path.startsWith(resolve(".") + sep) || !statSync(path).isFile()) throw new Error("Invalid source " + target);
}
console.log(output);
