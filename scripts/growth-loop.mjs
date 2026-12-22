#!/usr/bin/env node
// Очередь цикла роста: проверка, следующая задача исполнителя, задачи на оценку.
// node scripts/growth-loop.mjs check | next | due [--today=YYYY-MM-DD]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const QUEUE = path.join(root, 'docs/growth-loop/queue.json');

export const STATUSES = ['proposed', 'ready', 'in_progress', 'shipped', 'kept', 'revert', 'reverted', 'dropped', 'needs_evgen'];
export const OPEN = ['proposed', 'ready', 'in_progress', 'needs_evgen'];
const RISKS = ['auto', 'evgen'];
const REQUIRED = ['id', 'created', 'title', 'why', 'change', 'metric', 'baseline', 'expected', 'done_when', 'risk', 'status'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validate(queue) {
  const errors = [];
  if (!queue || !Array.isArray(queue.tasks)) return ['tasks must be an array'];
  const limits = queue.limits ?? {};
  const ids = new Set();
  for (const t of queue.tasks) {
    const at = t.id ?? '(no id)';
    for (const k of REQUIRED) if (t[k] == null || t[k] === '') errors.push(`${at}: missing ${k}`);
    if (ids.has(t.id)) errors.push(`${at}: duplicate id`);
    ids.add(t.id);
    if (!/^GL-\d{3,}$/.test(t.id ?? '')) errors.push(`${at}: id must look like GL-001`);
    if (!STATUSES.includes(t.status)) errors.push(`${at}: bad status ${t.status}`);
    if (!RISKS.includes(t.risk)) errors.push(`${at}: bad risk ${t.risk}`);
    if (t.created && !DATE.test(t.created)) errors.push(`${at}: created must be YYYY-MM-DD`);
    if (t.status === 'ready' && t.risk === 'evgen' && !t.approved_by_evgen) errors.push(`${at}: risk evgen needs approved_by_evgen before ready`);
    if (['shipped', 'kept', 'revert', 'reverted'].includes(t.status)) {
      if (!t.commit) errors.push(`${at}: ${t.status} needs commit`);
      if (!DATE.test(t.shipped_on ?? '')) errors.push(`${at}: ${t.status} needs shipped_on`);
      if (!DATE.test(t.check_on ?? '')) errors.push(`${at}: ${t.status} needs check_on`);
    }
    if (['kept', 'revert', 'reverted', 'dropped'].includes(t.status) && !t.result) errors.push(`${at}: ${t.status} needs result`);
  }
  const open = queue.tasks.filter((t) => OPEN.includes(t.status)).length;
  if (limits.open_max && open > limits.open_max) errors.push(`open tasks ${open} > open_max ${limits.open_max}`);
  if (queue.tasks.filter((t) => t.status === 'in_progress').length > 1) errors.push('only one task may be in_progress');
  return errors;
}

export function nextTask(queue) {
  return queue.tasks.find((t) => t.status === 'revert') ?? queue.tasks.find((t) => t.status === 'in_progress') ?? queue.tasks.find((t) => t.status === 'ready') ?? null;
}

export function dueTasks(queue, today) {
  return queue.tasks.filter((t) => t.status === 'shipped' && t.check_on && t.check_on <= today);
}

function main() {
  const [cmd = 'check', ...rest] = process.argv.slice(2);
  const today = rest.find((a) => a.startsWith('--today='))?.slice(8) ?? new Date().toISOString().slice(0, 10);
  const queue = JSON.parse(readFileSync(QUEUE, 'utf8'));
  const errors = validate(queue);
  if (errors.length) {
    console.error('growth-loop queue invalid:\n- ' + errors.join('\n- '));
    process.exit(1);
  }
  if (cmd === 'check') {
    const by = Object.fromEntries(STATUSES.map((s) => [s, queue.tasks.filter((t) => t.status === s).length]).filter(([, n]) => n));
    console.log('growth-loop queue ok', JSON.stringify(by));
  } else if (cmd === 'next') {
    const t = nextTask(queue);
    console.log(t ? JSON.stringify(t, null, 2) : 'NO_TASK');
  } else if (cmd === 'due') {
    const due = dueTasks(queue, today);
    console.log(due.length ? JSON.stringify(due, null, 2) : 'NOTHING_DUE');
  } else {
    console.error('usage: growth-loop.mjs check|next|due [--today=YYYY-MM-DD]');
    process.exit(2);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
