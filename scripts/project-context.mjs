// Local, read-only context for operators. Run from repository root.
import { readFileSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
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

const packet = [brief, "## Current goal", goal, ...rows].join("\n\n");
const output = json ? JSON.stringify({
  version: 1, base: "docs/", brief, goal, taskId: id ?? null, trackerRow: rows[0] ?? null
}) : packet;
if (Buffer.byteLength(output + "\n") > 8192) throw new Error("Context exceeds 8 KiB. Shorten the brief or move detail into a linked topic.");
for (const [, target] of packet.matchAll(/\]\(([^)#\s]+)/g)) {
  if (/^https?:\/\//.test(target)) continue;
  const path = resolve("docs", target);
  if (!path.startsWith(resolve(".") + sep) || !statSync(path).isFile()) throw new Error("Invalid source " + target);
}
console.log(output);
