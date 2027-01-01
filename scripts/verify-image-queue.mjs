// Checks docs/image-queue/queue.json: fields, statuses, ids, and output paths.
import { readFileSync, existsSync } from "node:fs";

const file = "docs/image-queue/queue.json";
const statuses = ["todo", "taken", "review", "done", "redo", "blocked"];
const required = ["id", "created", "status", "title", "use", "size", "format", "variants", "prompt", "avoid", "taken_by", "taken_at", "result", "review_note"];
const unsafe = /https?:\/\/(?!open-abundance\.vercel\.app)|bearer |password|sk-[\w-]{15,}|token=/i;

const queue = JSON.parse(readFileSync(file, "utf8"));
const errors = [];
if (queue.version !== 1 || !Array.isArray(queue.tasks)) errors.push("version 1 with tasks[] expected");
const seen = new Set();
for (const t of queue.tasks ?? []) {
  const where = t.id ?? "(no id)";
  for (const k of required) if (!Object.hasOwn(t, k)) errors.push(`${where}: missing ${k}`);
  if (!/^IMG-\d{3,}$/.test(t.id ?? "")) errors.push(`${where}: id must look like IMG-001`);
  if (seen.has(t.id)) errors.push(`${where}: duplicate id`);
  seen.add(t.id);
  if (!statuses.includes(t.status)) errors.push(`${where}: bad status ${t.status}`);
  if (!/^\d{3,5}x\d{3,5}$/.test(t.size ?? "")) errors.push(`${where}: size like 1080x1350`);
  if (!["png", "jpg"].includes(t.format)) errors.push(`${where}: format png or jpg`);
  if (!Number.isInteger(t.variants) || t.variants < 1 || t.variants > 4) errors.push(`${where}: variants 1-4`);
  if (unsafe.test(JSON.stringify(t))) errors.push(`${where}: unsafe text (link or secret-like)`);
  if (["review", "done"].includes(t.status)) {
    const files = Array.isArray(t.result?.files) ? t.result.files : [];
    if (!files.length) errors.push(`${where}: result.files required in ${t.status}`);
    for (const f of files) {
      if (!f.startsWith(`docs/image-queue/out/${t.id}/`)) errors.push(`${where}: ${f} outside its out folder`);
      else if (!existsSync(f)) errors.push(`${where}: ${f} not found`);
    }
  }
  if (t.status === "redo" && !t.review_note) errors.push(`${where}: redo needs review_note`);
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`image queue ok: ${queue.tasks.length} task(s)`);
