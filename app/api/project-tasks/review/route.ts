import { NextRequest, NextResponse } from "next/server";
import { isGrowthOperator } from "@/lib/growthOperator";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { approveWithinBudget } from "@/lib/projectTasksServer";
import { recordProductEvent } from "@/lib/serverAnalytics";
import { createServiceSupabaseClient, getAuthenticatedUser } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE_HEADERS });

/** POST /api/project-tasks/review { runId, approve }: an operator accepts a sent task (the reward is paid) or returns it. */
export async function POST(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  if (!isGrowthOperator(user.id)) return json({ error: "Only operators review tasks." }, 403);
  const payload = (await request.json().catch(() => null)) as { runId?: unknown; approve?: unknown } | null;
  const db = createServiceSupabaseClient() as any;
  const runId = String(payload?.runId ?? "");
  const { data: run } = await db.from("oa_task_runs").select("user_id,task_id").eq("id", runId).maybeSingle();
  if (!run) return json({ error: "Task run was not found." }, 404);
  if (run.user_id === user.id) return json({ error: "Another operator checks your own task." }, 403);
  // Tasks with a shared weekly budget (people tasks) are paid only while it lasts; otherwise they keep waiting.
  const { data: task } = await db.from("oa_tasks").select("task_group,core_reward,wallet_reward").eq("id", run.task_id).maybeSingle();
  if (payload?.approve === true && task?.task_group) {
    const result = await approveWithinBudget(db, runId, task, user.id);
    if (result.error) return json({ error: result.error }, 500);
    return json({ status: result.status, waitingForBudget: result.waitingForBudget, paidCore: result.paidCore, paidWallet: result.paidWallet });
  }
  const { data, error: reviewError } = await db.rpc("review_oa_task_run", { p_run_id: runId, p_approve: payload?.approve === true, p_reviewer: user.id });
  if (reviewError) return json({ error: reviewError.message }, 500);
  const result = data?.[0] ?? null;
  await recordProductEvent({ eventName: "project_task_reviewed", source: "server", userId: user.id, properties: { status: String(result?.run_status ?? "") } }).catch(() => undefined);
  return json({ status: result?.run_status ?? null, paidCore: Number(result?.paid_core ?? 0), paidWallet: Number(result?.paid_wallet ?? 0) });
}
