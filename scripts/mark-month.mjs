// Editorial read-only check. No challenge claims, transfers or post writes.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DAILY_CORE_RATE } from "../lib/coreCalculator.ts";
import { levelForCore } from "../lib/wishPrice.ts";

const date = i => new Date(Date.UTC(2026, 11, 19 + i)).toISOString().slice(0, 10);
const money = n => Number(n.toFixed(6));
const text = readFileSync(new URL("../docs/mentors/MARK_MONTH.md", import.meta.url), "utf8");
const lines = text.split("\n").filter(line => /^\| \d\d\.\d\d /.test(line));
assert.equal(lines.length, 30);
let total = 0, balance = 7.013301416244;
const plan = lines.map((line, i) => {
  const [, stamp, amount, cumulative, delta, scene] = line.split("|").map(s => s.trim());
  assert.equal(stamp, date(i).slice(5).split("-").reverse().join("."));
  assert(scene && /^\d+$/.test(amount));
  total += Number(amount);
  assert.equal(total, Number(cumulative));
  assert.equal(total - 10 * (i + 1), Number(delta));
  balance = balance * (1 + DAILY_CORE_RATE) + Number(amount);
  return { date: date(i), add: Number(amount), total, gap: Number(delta), model: money(balance), level: levelForCore(balance) };
});
assert.equal(total, 300);

function closedDays(rows) {
  const days = new Map(rows.map(row => [row.accrual_date, row]));
  const result = [];
  let interest = 0;
  for (const [i, day] of plan.entries()) {
    const current = days.get(day.date), next = days.get(date(i + 1));
    if (!current || !next) {
      if (rows.some(row => row.accrual_date > (current ? date(i + 1) : day.date))) throw Error("Missing accrual near " + day.date);
      break;
    }
    interest += Number(current.core_amount);
    const actual = Number(next.core_before) - Number(days.get(date(0)).core_before) - interest;
    const added = Number(next.core_before) - Number(current.core_after);
    assert([actual, added, interest].every(Number.isFinite));
    result.push({ date: day.date, planned: day.add, added: money(added), actual: money(actual),
      interest: money(interest), vsTarget: money(actual - 10 * (i + 1)), vsCalendar: money(actual - day.total) });
  }
  return result;
}

const sample = [7, 9.01, 9.02].map((n, i) => ({ accrual_date: date(i), core_before: n, core_amount: 0.01, core_after: n + 0.01 }));
assert.deepEqual(closedDays(sample).map(r => [r.added, r.actual, r.vsTarget]), [[2, 2, -8], [0, 2, -18]]);
assert.throws(() => closedDays([sample[0], sample[2]]), /Missing accrual/);

if (process.argv.includes("--actual")) {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (!SUPABASE_URL || !key) throw Error("Server credentials required");
  const user = "3dbbec5f-2f5a-4004-80cd-210405e24121";
  async function get(table, select, filter = "", owner = "user_id") {
    const url = new URL("/rest/v1/" + table, SUPABASE_URL);
    url.search = "select=" + select + "&" + owner + "=eq." + user + filter;
    const response = await fetch(url, { headers: { apikey: key, Authorization: "Bearer " + key }, redirect: "error", signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw Error(table + " HTTP " + response.status);
    const data = await response.json();
    if (data.length >= 1000) throw Error(table + " needs pagination");
    return data;
  }
  const [accounts, rows] = await Promise.all([
    get("core_accounts", "balance,level"),
    get("daily_core_accruals", "accrual_date,core_before,core_amount,core_after", "&accrual_date=gte." + date(0) + "&accrual_date=lte." + date(30))
  ]);
  assert.equal(accounts.length, 1);
  console.log("Текущий Core и уровень", accounts[0]);
  const result = closedDays(rows);
  if (result.length) {
    console.table(result);
    const range = field => "&" + field + "=gte." + date(0) + "&" + field + "=lt." + date(result.length);
    const [tasks, invites, referrals, team] = await Promise.all([
      get("user_challenges", "reward_settled_at,core_reward_amount,challenges(title)", range("reward_settled_at") + "&status=eq.completed"),
      get("referral_edges", "claimed_at", range("claimed_at"), "referrer_user_id"),
      get("referral_rewards", "created_at,amount", range("created_at") + "&destination=eq.core", "referrer_user_id"),
      get("team_core_growth_rewards", "bonus_date,source_core_delta,core_amount,wallet_amount", range("bonus_date"), "leader_user_id")
    ]);
    console.log("Отдельные события для сверки. Не прибавлять к факту повторно.");
    for (const { date: day } of result) {
      const byDay = (list, field) => list.filter(row => row[field].slice(0, 10) === day);
      const sum = (list, field) => money(list.reduce((acc, row) => acc + Number(row[field]), 0));
      const jobs = byDay(tasks, "reward_settled_at");
      const edges = byDay(invites, "claimed_at");
      const bonuses = byDay(referrals, "created_at");
      const group = byDay(team, "bonus_date");
      if (jobs.length || edges.length || bonuses.length || group.length) console.log(day, {
        tasks: jobs.map(job => job.challenges?.title?.ru), taskCore: sum(jobs, "core_reward_amount"),
        linkedAccounts: edges.length, referralCore: sum(bonuses, "amount"),
        teamBonusBase: sum(group, "source_core_delta"), teamCoreBonus: sum(group, "core_amount"),
        teamWalletBonus: sum(group, "wallet_amount")
      });
    }
  }
  else console.log("Нет закрытых дней с обеими границами начислений.");
  if (result.length < plan.length) console.log("Ближайшая несверенная дата", date(result.length));
} else {
  console.table(plan);
  console.log("Модель. Пополнения", total, "Начисления", money(balance - 7.013301416244 - total));
}
