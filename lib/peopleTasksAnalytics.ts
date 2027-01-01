// «Задания на привлечение людей» in the daily analytics (docs/PEOPLE_TASKS.md): per task, how many took it, sent it,
// got it counted, the money paid against the weekly budget, runs waiting for the coordinator's check, and the price
// of one returned newcomer. Pure and relative-import only, like lib/dailyAnalytics.ts.

type Row = Record<string, any>;
const DAY_MS = 86_400_000;

export type PeopleTaskRow = {
  taskId: string;
  title: string;
  check: string;
  reward: number;
  took: number;
  sent: number;
  done: number;
  waiting: number;
  returned: number;
  failedChecks: number;
  topFailure: string | null;
  paid: number;
};

export type PeopleTasksReport = {
  available: boolean;
  rows: PeopleTaskRow[];
  budget: { weeklyLimit: number; paid7d: number; left: number };
  newcomers: { brought: number; eligible: number; returned: number; cost: number; costPerReturned: number | null };
  waitingForCoordinator: number;
  proposals: Array<{ title: string; why: string }>;
  metrics: Record<string, number>;
};

const num = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const CHECK_LABELS: Record<string, string> = {
  social_post: "авто: пост с кодом",
  referral_active: "авто: программа приглашений"
};

export function buildPeopleTasksReport(
  t: Record<string, Row[] | undefined>,
  options: { now: number; returnedDay2: Map<string, boolean | null>; group?: string; days?: number; defaultBudget?: number }
): PeopleTasksReport {
  const group = options.group ?? "people";
  const days = options.days ?? 7;
  const since = options.now - days * DAY_MS;
  const inWindow = (iso: unknown) => {
    const time = Date.parse(String(iso ?? ""));
    return Number.isFinite(time) && time >= since && time <= options.now;
  };
  const tasks = (t.oa_tasks ?? []).filter((task) => task.task_group === group);
  const budgetRow = (t.oa_task_budgets ?? []).find((row) => row.task_group === group);
  const weeklyLimit = budgetRow ? num(budgetRow.weekly_limit) : options.defaultBudget ?? 20;
  const empty: PeopleTasksReport = {
    available: false, rows: [], budget: { weeklyLimit, paid7d: 0, left: weeklyLimit },
    newcomers: { brought: 0, eligible: 0, returned: 0, cost: 0, costPerReturned: null }, waitingForCoordinator: 0, proposals: [], metrics: {}
  };
  if (!tasks.length) return empty;

  const ids = new Set(tasks.map((task) => task.id));
  const runs = (t.oa_task_runs ?? []).filter((run) => ids.has(run.task_id));
  const events = (t.product_events ?? []).filter((event) => inWindow(event.occurred_at));
  const opened = events.filter((event) => event.event_name === "project_task_opened");
  const failed = events.filter((event) => event.event_name === "project_task_check_failed");
  const paidRun = (run: Row) => run.status === "approved" && inWindow(run.reviewed_at ?? run.created_at);

  const rows: PeopleTaskRow[] = tasks
    .sort((a, b) => num(a.sort_order) - num(b.sort_order))
    .map((task) => {
      const own = runs.filter((run) => run.task_id === task.id);
      const sentRuns = own.filter((run) => inWindow(run.created_at));
      const takers = new Set<string>([
        ...opened.filter((event) => event.properties?.task_id === task.id).map((event) => event.user_id),
        ...sentRuns.map((run) => run.user_id)
      ].filter(Boolean));
      const fails = failed.filter((event) => event.entity_id === task.id || event.properties?.task_id === task.id);
      const reasons = new Map<string, number>();
      for (const event of fails) {
        const reason = String(event.properties?.reason ?? "");
        if (reason) reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
      }
      const topFailure = [...reasons.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      return {
        taskId: task.id,
        title: task.title?.ru ?? task.title?.en ?? task.id,
        check: CHECK_LABELS[task.auto_check] ?? "отчёт координатора",
        reward: num(task.core_reward) + num(task.wallet_reward),
        took: takers.size,
        sent: sentRuns.length,
        done: own.filter(paidRun).length,
        waiting: own.filter((run) => run.status === "submitted").length,
        returned: sentRuns.filter((run) => run.status === "rejected").length,
        failedChecks: fails.length,
        topFailure,
        paid: own.filter(paidRun).reduce((sum, run) => sum + num(run.core_reward) + num(run.wallet_reward), 0)
      };
    });

  const paid7d = rows.reduce((sum, row) => sum + row.paid, 0);
  const left = Math.max(0, Math.round((weeklyLimit - paid7d) * 100) / 100);

  // Price of one returned newcomer: what the task takers got (task rewards + referral rewards) in the window, divided by
  // the people they brought in the window who came back on another day.
  const takers = new Set(runs.filter((run) => inWindow(run.created_at)).map((run) => run.user_id));
  const brought = (t.referral_edges ?? []).filter((edge) => takers.has(edge.referrer_user_id) && inWindow(edge.claimed_at));
  const judged = brought.map((edge) => options.returnedDay2.get(edge.referral_user_id)).filter((value) => value !== null && value !== undefined);
  const returned = judged.filter(Boolean).length;
  const referralPaid = (t.referral_rewards ?? [])
    .filter((reward) => takers.has(reward.referrer_user_id) && inWindow(reward.created_at))
    .reduce((sum, reward) => sum + num(reward.amount), 0);
  const cost = Math.round((paid7d + referralPaid) * 100) / 100;
  const costPerReturned = returned > 0 ? Math.round((cost / returned) * 100) / 100 : null;
  const waitingForCoordinator = rows.filter((row) => row.check === "отчёт координатора").reduce((sum, row) => sum + row.waiting, 0);

  const proposals: PeopleTasksReport["proposals"] = [];
  for (const row of rows) {
    if (row.took >= 5 && row.done / row.took < 0.2) {
      proposals.push({ title: `«${row.title}»: берут, но не доделывают`, why: `Взяли ${row.took}, засчитано ${row.done}${row.topFailure ? `, чаще всего не проходит проверка «${row.topFailure}»` : ""}. Сначала упростить шаги или текст, награду не трогать.` });
    } else if (row.took > 0 && row.took < 3 && row.reward > 0 && row.done === 0) {
      proposals.push({ title: `«${row.title}»: почти не берут`, why: `За ${days} дней взяли ${row.took}. Если так же через неделю, показать задачу выше или поднять награду в пределах бюджета (решение за Evgen).` });
    }
  }
  if (weeklyLimit > 0 && paid7d >= weeklyLimit * 0.9) {
    proposals.push({ title: "Недельный бюджет почти исчерпан", why: `Выплачено ${paid7d.toFixed(2)}$ из ${weeklyLimit.toFixed(2)}$. Засчитанные сверх бюджета ждут. Поднять предел может только Evgen.` });
  }

  return {
    available: true,
    rows,
    budget: { weeklyLimit, paid7d: Math.round(paid7d * 100) / 100, left },
    newcomers: { brought: brought.length, eligible: judged.length, returned, cost, costPerReturned },
    waitingForCoordinator,
    proposals,
    metrics: {
      people_tasks_took_7d: rows.reduce((sum, row) => sum + row.took, 0),
      people_tasks_done_7d: rows.reduce((sum, row) => sum + row.done, 0),
      people_tasks_paid_7d: Math.round(paid7d * 100) / 100,
      people_tasks_newcomers_returned_7d: returned,
      ...(costPerReturned !== null ? { people_tasks_cost_per_returned: costPerReturned } : {})
    }
  };
}
