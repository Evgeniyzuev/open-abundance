import { NextRequest, NextResponse } from "next/server";
import { isGrowthOperator } from "@/lib/growthOperator";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { cleanNote, isVisible, lockFor, periodFor, sortTasks, taskLink, type RunStatus, type TaskRow, type TaskView } from "@/lib/projectTasks";
import { recordProductEvent } from "@/lib/serverAnalytics";
import { createServiceSupabaseClient, getAuthenticatedUser } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
type Db = any;

async function viewerOf(db: Db, userId: string) {
  const [core, help] = await Promise.all([
    db.from("core_accounts").select("level").eq("user_id", userId).maybeSingle(),
    db.from("user_help_profiles").select("offers").eq("user_id", userId).maybeSingle()
  ]);
  return { level: Number(core.data?.level ?? 0), offers: (help.data?.offers ?? []) as string[], operator: isGrowthOperator(userId) };
}

/** GET /api/project-tasks?locale=ru: the board for this person, plus runs waiting for review when they are an operator. */
export async function GET(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const locale = request.nextUrl.searchParams.get("locale") === "ru" ? "ru" : "en";
  const db = createServiceSupabaseClient() as Db;
  const now = new Date();
  const viewer = await viewerOf(db, user.id);
  const { data: rows, error: tasksError } = await db.from("oa_tasks").select("*").eq("is_active", true).limit(200);
  // Until the migration is applied the board simply stays hidden.
  if (tasksError) return json({ available: false, tasks: [], review: [] });
  const tasks = sortTasks((rows ?? []) as TaskRow[]).filter((task) => isVisible(task, viewer, now));
  const ids = tasks.map((task) => task.id);
  const { data: runs } = ids.length ? await db.from("oa_task_runs").select("task_id,period,status").eq("user_id", user.id).in("task_id", ids) : { data: [] };
  const text = (value: { ru?: string; en?: string }) => value?.[locale] ?? value?.en ?? value?.ru ?? "";
  const views: TaskView[] = tasks.map((task) => {
    const run = (runs ?? []).find((item: { task_id: string; period: string }) => item.task_id === task.id && item.period === periodFor(task.schedule, now));
    return {
      id: task.id, title: text(task.title), body: text(task.body), audience: task.audience, schedule: task.schedule, dueOn: task.due_on,
      coreReward: Number(task.core_reward), walletReward: Number(task.wallet_reward),
      status: (run?.status as RunStatus | undefined) ?? "todo",
      locked: task.audience === "open" ? lockFor(task, viewer) : null,
      link: taskLink(task)
    };
  });
  let review: Array<{ id: string; taskTitle: string; note: string; period: string; createdAt: string }> = [];
  if (viewer.operator) {
    const { data: waiting } = await db.from("oa_task_runs").select("id,task_id,note,period,created_at").eq("status", "submitted").neq("user_id", user.id).order("created_at").limit(50);
    const titles = new Map<string, string>(((rows ?? []) as TaskRow[]).map((task) => [task.id, text(task.title)]));
    review = (waiting ?? []).map((run: { id: string; task_id: string; note: string; period: string; created_at: string }) => ({ id: run.id, taskTitle: titles.get(run.task_id) ?? "", note: run.note, period: run.period, createdAt: run.created_at }));
  }
  return json({ available: true, tasks: views, review });
}

/** POST /api/project-tasks { taskId, note }: «Готово» for this period. Tasks without review are approved at once. */
export async function POST(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const payload = (await request.json().catch(() => null)) as { taskId?: unknown; note?: unknown } | null;
  const note = cleanNote(payload?.note);
  if (note === null) return json({ error: "The note is too long." }, 400);
  const db = createServiceSupabaseClient() as Db;
  const { data: task } = await db.from("oa_tasks").select("*").eq("id", String(payload?.taskId ?? "")).eq("is_active", true).maybeSingle();
  const now = new Date();
  const viewer = await viewerOf(db, user.id);
  if (!task || !isVisible(task as TaskRow, viewer, now)) return json({ error: "Task not found." }, 404);
  if (task.audience === "open" && lockFor(task as TaskRow, viewer)) return json({ error: "This task opens later." }, 403);
  if (task.needs_review && !note) return json({ error: "Add a short note or a link to the result." }, 400);
  const period = periodFor(task.schedule, now);
  let { data: run, error: insertError } = await db.from("oa_task_runs").insert({ task_id: task.id, user_id: user.id, period, note: note ?? "" }).select("id").single();
  if (insertError?.code === "23505") {
    // A returned task may be sent again in the same period with a new note.
    const retry = await db.from("oa_task_runs").update({ status: "submitted", note: note ?? "", reviewed_at: null, reviewed_by: null, created_at: now.toISOString() })
      .eq("task_id", task.id).eq("user_id", user.id).eq("period", period).eq("status", "rejected").select("id").maybeSingle();
    if (!retry.data) return json({ error: "Already sent for this period." }, 409);
    run = retry.data;
    insertError = null;
  }
  if (insertError || !run) return json({ error: insertError?.message ?? "Could not save." }, 500);
  let status: RunStatus = "submitted";
  if (!task.needs_review) {
    const { data: reviewed, error: reviewError } = await db.rpc("review_oa_task_run", { p_run_id: run.id, p_approve: true, p_reviewer: user.id });
    if (reviewError) return json({ error: reviewError.message }, 500);
    status = (reviewed?.[0]?.run_status ?? "approved") as RunStatus;
  }
  await recordProductEvent({ eventName: "project_task_sent", source: "server", userId: user.id, entityType: "project_task", entityId: task.id, properties: { schedule: task.schedule, audience: task.audience, status } }).catch(() => undefined);
  return json({ status }, 201);
}
