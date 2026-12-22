import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validate, nextTask, dueTasks } from './growth-loop.mjs';

const real = JSON.parse(readFileSync(new URL('../docs/growth-loop/queue.json', import.meta.url), 'utf8'));
assert.deepEqual(validate(real), [], 'real queue must be valid');

const base = { id: 'GL-001', created: '2026-12-22', title: 't', why: 'w', change: 'c', metric: 'm', baseline: 'b', expected: 'e', done_when: 'd', risk: 'auto', status: 'ready' };
const q = (tasks, limits = { open_max: 3 }) => ({ limits, tasks });

assert.ok(validate(q([{ ...base, risk: 'evgen' }])).some((e) => e.includes('approved_by_evgen')));
assert.deepEqual(validate(q([{ ...base, risk: 'evgen', approved_by_evgen: '2026-12-22' }])), []);
assert.ok(validate(q([{ ...base, status: 'shipped' }])).some((e) => e.includes('needs commit')));
assert.ok(validate(q([1, 2, 3, 4].map((n) => ({ ...base, id: `GL-00${n}` })))).some((e) => e.includes('open_max')));
assert.ok(validate(q([{ ...base }, { ...base }])).some((e) => e.includes('duplicate')));

const shipped = { ...base, id: 'GL-002', status: 'shipped', commit: 'abc', shipped_on: '2026-12-22', check_on: '2026-12-29' };
assert.equal(nextTask(q([shipped, base])).id, 'GL-001');
assert.equal(nextTask(q([base, { ...shipped, id: 'GL-003', status: 'revert', result: 'хуже' }])).id, 'GL-003');
assert.equal(dueTasks(q([shipped]), '2026-12-28').length, 0);
assert.equal(dueTasks(q([shipped]), '2026-12-29').length, 1);
console.log('growth-loop ok');
