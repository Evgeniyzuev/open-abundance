// Server side of «Задачи проекта» for tasks that share a weekly budget (people tasks, 2027-01-01): what is left of the
// budget, and approving a run only when its reward still fits. A run that does not fit stays "submitted" and is paid
// later, from the daily coordinator report, when the budget frees up.
import { budgetLeft, DEFAULT_WEEKLY_BUDGET, fitsBudget } from "@/lib/projectTasks";

type Db = any;
const WEEK_MS = 7 * 86_400_000;

export async function groupBudget(db: Db, group: string, now = Date.now()): Promise<{ limit: number; paid: number; left: number; taskIds: string[] }> {
  const [{ data: budget }, { data: tasks }] = await Promise.all([
    db.from("oa_task_budgets").select("weekly_limit").eq("task_group", group).maybeSingle(),
    db.from("oa_tasks").select("id").eq("task_group", group)
  ]);
  const limit = budget ? Number(budget.weekly_limit ?? 0) : DEFAULT_WEEKLY_BUDGET;
  const taskIds = ((tasks ?? []) as Array<{ id: string }>).map((row) => row.id);
  if (!taskIds.length) return { limit, paid: 0, left: limit, taskIds };
  const { data: runs } = await db.from("oa_task_runs").select("core_reward,wallet_reward")
    .eq("status", "approved").in("task_id", taskIds).gte("reviewed_at", new Date(now - WEEK_MS).toISOString()).limit(5000);
  const paid = ((runs ?? []) as Array<{ core_reward: unknown; wallet_reward: unknown }>)
    .reduce((sum, row) => sum + Number(row.core_reward ?? 0) + Number(row.wallet_reward ?? 0), 0);
  return { limit, paid, left: budgetLeft(limit, paid), taskIds };
}

/** Approve the run if the task's reward fits into its group's weekly budget; otherwise leave it waiting. */
export async function approveWithinBudget(
  db: Db,
  runId: string,
  task: { task_group?: string | null; core_reward: unknown; wallet_reward: unknown },
  reviewer: string | null
): Promise<{ status: "approved" | "rejected" | "submitted"; waitingForBudget: boolean; paidCore: number; paidWallet: number; error?: string }> {
  const reward = Number(task.core_reward ?? 0) + Number(task.wallet_reward ?? 0);
  if (task.task_group && reward > 0) {
    const budget = await groupBudget(db, task.task_group);
    if (!fitsBudget(reward, budget.left)) return { status: "submitted", waitingForBudget: true, paidCore: 0, paidWallet: 0 };
  }
  const { data, error } = await db.rpc("review_oa_task_run", { p_run_id: runId, p_approve: true, p_reviewer: reviewer });
  if (error) return { status: "submitted", waitingForBudget: false, paidCore: 0, paidWallet: 0, error: error.message };
  const row = data?.[0] ?? {};
  return { status: (row.run_status ?? "approved") as "approved", waitingForBudget: false, paidCore: Number(row.paid_core ?? 0), paidWallet: Number(row.paid_wallet ?? 0) };
}
