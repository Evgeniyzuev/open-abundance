#!/usr/bin/env node
// People tasks checked in the daily coordinator report (docs/PEOPLE_TASKS.md).
//   node scripts/people-tasks.mjs                  runs waiting for a check + what is left of the weekly budget
//   node scripts/people-tasks.mjs --approve=<id>   count it (paid if it still fits the weekly budget, else it waits)
//   node scripts/people-tasks.mjs --reject=<id>    return it to the person
// Needs CLAUDE_ACTIONS_TOKEN; OA_BASE_URL defaults to https://open-abundance.vercel.app.
import "./lib/envProxy.mjs";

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

if (typeof args.approve === "string" || typeof args.reject === "string") {
  const runId = String(args.approve ?? args.reject);
  console.log(JSON.stringify(await call("/api/internal/project-tasks", { method: "POST", body: JSON.stringify({ runId, approve: typeof args.approve === "string" }) }), null, 2));
} else {
  const body = await call("/api/internal/project-tasks?group=people", { method: "GET" });
  if (!body.available) { console.log("NOT_ENABLED (migration 20270101130000 is not applied yet)"); process.exit(0); }
  console.log(`Бюджет 7 дней: выплачено $${body.budget.paid7d.toFixed(2)} из $${body.budget.weeklyLimit.toFixed(2)}, осталось $${body.budget.left.toFixed(2)}`);
  if (!body.waiting.length) console.log("NO_WAITING");
  for (const run of body.waiting) {
    console.log(`- ${run.runId} · ${run.createdAt.slice(0, 16)} · «${run.task}» · $${run.reward} · ${run.autoChecked ? "проверено автоматически, ждёт бюджета" : "ждёт проверки"} · человек ${run.person}`);
    if (run.proofUrl) console.log(`  пост: ${run.proofUrl}`);
    if (run.note) console.log(`  заметка: ${run.note.replace(/\s+/g, " ").slice(0, 400)}`);
  }
}
