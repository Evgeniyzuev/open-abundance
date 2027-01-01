import { NextRequest, NextResponse } from "next/server";
import { authorizeClaudeOrOperator } from "@/lib/claudeActionsAuth";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { PEOPLE_TASK_GROUP } from "@/lib/projectTasks";
import { approveWithinBudget, groupBudget } from "@/lib/projectTasksServer";
import { recordProductEvent } from "@/lib/serverAnalytics";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE_HEADERS });

/**
 * People tasks checked in the daily coordinator report (docs/PEOPLE_TASKS.md).
 * GET ?group=people: runs waiting for a check (with the person's note), runs auto-checked but waiting for the budget,
 * and what is left of the weekly budget. Callers: Claude with CLAUDE_ACTIONS_TOKEN or a signed-in operator.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeClaudeOrOperator(request);
  if (!auth.ok) return json({ error: auth.error }, auth.status);
  const group = request.nextUrl.searchParams.get("group") || PEOPLE_TASK_GROUP;
  const db = createServiceSupabaseClient() as any;
  const { data: tasks, error } = await db.from("oa_tasks").select("id,title,auto_check,core_reward,wallet_reward,needs_review").eq("task_group", group);
  if (error) return json({ error: error.message, available: false }, 200);
  const byId = new Map<string, any>((tasks ?? []).map((task: any) => [task.id, task]));
  const ids = [...byId.keys()];
  const { data: runs } = ids.length
    ? await db.from("oa_task_runs").select("id,task_id,user_id,period,note,proof_url,created_at").eq("status", "submitted").in("task_id", ids).order("created_at").limit(100)
    : { data: [] };
  const budget = await groupBudget(db, group);
  const waiting = (runs ?? []).map((run: any) => {
    const task = byId.get(run.task_id);
    return {
      runId: run.id, task: task?.title?.ru ?? task?.title?.en ?? "", autoChecked: Boolean(task?.auto_check),
      reward: Number(task?.core_reward ?? 0) + Number(task?.wallet_reward ?? 0), period: run.period,
      note: run.note, proofUrl: run.proof_url ?? null, person: String(run.user_id).slice(0, 8), createdAt: run.created_at
    };
  });
  return json({ available: true, group, budget: { weeklyLimit: budget.limit, paid7d: budget.paid, left: budget.left }, waiting });
}

/**
 * POST { runId, approve }: accept a run (the reward is paid if it still fits the weekly budget, otherwise it keeps
 * waiting) or return it to the person. Only runs of group tasks are handled here.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeClaudeOrOperator(request);
  if (!auth.ok) return json({ error: auth.error }, auth.status);
  const payload = (await request.json().catch(() => null)) as { runId?: unknown; approve?: unknown } | null;
  const runId = String(payload?.runId ?? "");
  const db = createServiceSupabaseClient() as any;
  const { data: run } = await db.from("oa_task_runs").select("id,task_id,user_id,status").eq("id", runId).maybeSingle();
  if (!run) return json({ error: "Task run was not found." }, 404);
  const { data: task } = await db.from("oa_tasks").select("id,task_group,core_reward,wallet_reward").eq("id", run.task_id).maybeSingle();
  if (!task?.task_group) return json({ error: "Only group tasks are checked here." }, 400);
  if (run.status !== "submitted") return json({ status: run.status, unchanged: true });
  let result: { status: string; waitingForBudget: boolean; paidCore: number; paidWallet: number; error?: string };
  if (payload?.approve === true) {
    result = await approveWithinBudget(db, runId, task, null);
  } else {
    const { data, error } = await db.rpc("review_oa_task_run", { p_run_id: runId, p_approve: false, p_reviewer: null });
    result = { status: data?.[0]?.run_status ?? "rejected", waitingForBudget: false, paidCore: 0, paidWallet: 0, error: error?.message };
  }
  if (result.error) return json({ error: result.error }, 500);
  await recordProductEvent({ eventName: "project_task_reviewed", source: "server", userId: run.user_id, entityType: "project_task", entityId: task.id, properties: { status: result.status, by: auth.byToken ? "coordinator" : "operator", task_group: task.task_group, waiting_for_budget: result.waitingForBudget } }).catch(() => undefined);
  return json(result);
}
