#!/usr/bin/env node
// «Дело от координатора» for the growth-loop strategist (docs/GROWTH_LOOP.md).
//   node scripts/coordinator-asks.mjs --list [--days=7]          asks of the last days with Evgen's answers
//   node scripts/coordinator-asks.mjs --create=ask.json [--dry]  give Evgen one new ask (push + Telegram copy)
//     ask.json: { "title", "body"?, "why", "question"?, "loopRef"?, "dueOn"?, "replace"?, "steps"? }
//     steps: [{ "title", "text"?, "link"? (https), "copy"? }] makes a step plan; it stands beside the one plain ask.
// Needs CLAUDE_ACTIONS_TOKEN; OA_BASE_URL defaults to https://open-abundance.vercel.app.
import "./lib/envProxy.mjs";
import { readFileSync } from "node:fs";

const args = Object.fromEntries(process.argv.slice(2).map((arg) => { const [k, ...v] = arg.replace(/^--/, "").split("="); return [k, v.length ? v.join("=") : true]; }));
const base = (process.env.OA_BASE_URL || "https://open-abundance.vercel.app").replace(/\/$/, "");
const token = process.env.CLAUDE_ACTIONS_TOKEN;
if (!token) { console.error("CLAUDE_ACTIONS_TOKEN is not set."); process.exit(1); }
const headers = { "x-claude-actions-token": token, "content-type": "application/json" };

async function call(path, init) {
  const response = await fetch(`${base}${path}`, { ...init, headers });
  const text = await response.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  if (!response.ok) { console.error(`HTTP ${response.status}`, body); process.exit(1); }
  return body;
}

if (args.list) {
  const { asks } = await call(`/api/internal/coordinator/asks?days=${Number(args.days) || 7}`, { method: "GET" });
  if (!asks.length) console.log("NO_ASKS");
  for (const ask of asks) {
    const steps = ask.steps ? ` [шаги ${ask.stepIndex}/${ask.steps}]` : "";
    console.log(`- ${ask.createdAt.slice(0, 10)} ${ask.loopRef ?? ""} «${ask.title}»${steps} → ${ask.answeredAt ? ask.outcome : ask.active ? "ждёт ответа" : "снято"}`);
    if (ask.answer) console.log(`  ответ: ${ask.answer}`);
    if (ask.approachNote) console.log(`  мешало в подходе: ${ask.approachNote}`);
  }
} else if (args.create) {
  const ask = JSON.parse(readFileSync(String(args.create), "utf8"));
  console.log(JSON.stringify(await call("/api/internal/coordinator/asks", { method: "POST", body: JSON.stringify({ ...ask, dryRun: Boolean(args.dry) }) }), null, 2));
} else {
  console.error("usage: coordinator-asks.mjs --list [--days=7] | --create=ask.json [--dry]");
  process.exit(2);
}
