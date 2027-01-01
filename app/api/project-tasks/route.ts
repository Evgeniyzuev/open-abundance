import { NextRequest, NextResponse } from "next/server";
import { isGrowthOperator } from "@/lib/growthOperator";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import {
  autoCheckFailureText, autoCheckOf, cleanNote, firstLinkOf, isVisible, lockFor, periodFor, postPlatformOf, sortTasks, taskLink,
  type AutoCheckFailure, type PostPlatform, type RunStatus, type TaskRow, type TaskView
} from "@/lib/projectTasks";
import { approveWithinBudget } from "@/lib/projectTasksServer";
import { recordProductEvent } from "@/lib/serverAnalytics";
import { createServiceSupabaseClient, getAuthenticatedUser } from "@/lib/serverSupabase";
import { socialLinkType } from "@/lib/socialAccounts";
import { checkSocialPost, socialProofCode } from "@/lib/socialAccountsServer";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
type Db = any;

const POST_PLATFORMS: PostPlatform[] = ["tiktok", "x", "youtube", "telegram"];

/** The person's accounts in the networks whose posts we can read, with the OA code that goes into a post. */
async function socialCodesOf(db: Db, userId: string): Promise<Array<{ platform: PostPlatform; handle: string; code: string }>> {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return [];
  const { data } = await db.from("user_profile_links").select("link_type,label").eq("user_id", userId).in("link_type", POST_PLATFORMS.map(socialLinkType));
  return ((data ?? []) as Array<{ link_type: string; label: string | null }>).flatMap((row) => {
    const platform = POST_PLATFORMS.find((key) => socialLinkType(key) === row.link_type);
    const handle = (row.label ?? "").replace(/^@/, "").trim();
    return platform && handle ? [{ platform, handle, code: socialProofCode(secret, userId, platform, handle) }] : [];
  });
}

const SOCIAL_REASONS: Record<string, AutoCheckFailure> = {
  need_post_link: "bad_link", bad_link: "bad_link", not_found: "not_found", wrong_account: "wrong_account",
  no_code: "no_code", unreachable: "unreachable", unsupported: "unsupported_network"
};

/** Reads the post from the network: the person's own account, their code, a post nobody was paid for yet. */
async function checkPostTask(db: Db, userId: string, note: string): Promise<{ ok: true; proofUrl: string; platform: PostPlatform } | { ok: false; reason: AutoCheckFailure }> {
  const link = firstLinkOf(note);
  if (!link) return { ok: false, reason: "need_link" };
  const platform = postPlatformOf(link);
  if (!platform) return { ok: false, reason: "unsupported_network" };
  const account = (await socialCodesOf(db, userId)).find((item) => item.platform === platform);
  if (!account) return { ok: false, reason: "need_account" };
  const result = await checkSocialPost(platform, account.handle, account.code, link);
  if (!result.ok) return { ok: false, reason: SOCIAL_REASONS[result.reason] ?? "not_found" };
  const { data: used } = await db.from("oa_task_runs").select("id").eq("proof_url", result.proofUrl).neq("status", "rejected").limit(1);
  if ((used ?? []).length) return { ok: false, reason: "used_post" };
  return { ok: true, proofUrl: result.proofUrl, platform };
}

/** Someone who came by the person's link did a first task in the last 7 days (the referral program's "active" reward). */
async function hasActiveReferral(db: Db, userId: string, now: Date): Promise<boolean> {
  const { data } = await db.from("referral_rewards").select("referral_user_id").eq("referrer_user_id", userId).eq("kind", "active")
    .gte("created_at", new Date(now.getTime() - 7 * 86_400_000).toISOString()).limit(1);
  return (data ?? []).length > 0;
}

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
      autoCheck: autoCheckOf(task.auto_check),
      link: taskLink(task)
    };
  });
  const socialCodes = views.some((task) => task.autoCheck === "social_post") ? await socialCodesOf(db, user.id) : [];
  let review: Array<{ id: string; taskTitle: string; note: string; period: string; createdAt: string }> = [];
  if (viewer.operator) {
    const { data: waiting } = await db.from("oa_task_runs").select("id,task_id,note,period,created_at").eq("status", "submitted").neq("user_id", user.id).order("created_at").limit(50);
    const titles = new Map<string, string>(((rows ?? []) as TaskRow[]).map((task) => [task.id, text(task.title)]));
    review = (waiting ?? []).map((run: { id: string; task_id: string; note: string; period: string; created_at: string }) => ({ id: run.id, taskTitle: titles.get(run.task_id) ?? "", note: run.note, period: run.period, createdAt: run.created_at }));
  }
  return json({ available: true, tasks: views, review, socialCodes });
}

/** POST /api/project-tasks { taskId, note }: «Готово» for this period. Tasks without review are approved at once. */
export async function POST(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const payload = (await request.json().catch(() => null)) as { taskId?: unknown; note?: unknown; locale?: unknown } | null;
  const locale = payload?.locale === "ru" ? "ru" : "en";
  const note = cleanNote(payload?.note);
  if (note === null) return json({ error: "The note is too long." }, 400);
  const db = createServiceSupabaseClient() as Db;
  const { data: task } = await db.from("oa_tasks").select("*").eq("id", String(payload?.taskId ?? "")).eq("is_active", true).maybeSingle();
  const now = new Date();
  const viewer = await viewerOf(db, user.id);
  if (!task || !isVisible(task as TaskRow, viewer, now)) return json({ error: "Task not found." }, 404);
  if (task.audience === "open" && lockFor(task as TaskRow, viewer)) return json({ error: "This task opens later." }, 403);
  const autoCheck = autoCheckOf(task.auto_check);
  if (task.needs_review && !autoCheck && !note) return json({ error: "Add a short note or a link to the result." }, 400);
  const period = periodFor(task.schedule, now);
  const { data: already } = await db.from("oa_task_runs").select("status").eq("task_id", task.id).eq("user_id", user.id).eq("period", period).maybeSingle();
  if (already && already.status !== "rejected") return json({ error: "Already sent for this period." }, 409);
  let proofUrl: string | null = null;
  if (autoCheck) {
    const failed = (reason: AutoCheckFailure) => {
      void recordProductEvent({ eventName: "project_task_check_failed", source: "server", userId: user.id, entityType: "project_task", entityId: task.id, properties: { reason, auto_check: autoCheck, task_id: task.id } }).catch(() => undefined);
      return json({ error: autoCheckFailureText(reason, locale), code: reason }, 422);
    };
    if (autoCheck === "social_post") {
      const checked = await checkPostTask(db, user.id, note ?? "");
      if (!checked.ok) return failed(checked.reason);
      proofUrl = checked.proofUrl;
    } else if (!(await hasActiveReferral(db, user.id, now))) {
      return failed("no_active_referral");
    }
  }
  const fields: Record<string, unknown> = { task_id: task.id, user_id: user.id, period, note: note ?? "" };
  if (proofUrl) fields.proof_url = proofUrl;
  let { data: run, error: insertError } = await db.from("oa_task_runs").insert(fields).select("id").single();
  if (insertError?.code === "23505") {
    // A returned task may be sent again in the same period with a new note.
    const retry = await db.from("oa_task_runs").update({ ...fields, status: "submitted", reviewed_at: null, reviewed_by: null, created_at: now.toISOString() })
      .eq("task_id", task.id).eq("user_id", user.id).eq("period", period).eq("status", "rejected").select("id").maybeSingle();
    if (!retry.data) return json({ error: "Already sent for this period." }, 409);
    run = retry.data;
    insertError = null;
  }
  if (insertError || !run) return json({ error: insertError?.message ?? "Could not save." }, 500);
  let status: RunStatus = "submitted";
  let waitingForBudget = false;
  if (!task.needs_review || autoCheck) {
    // Checked by the server (no review, or an automatic check that passed): paid now if the weekly budget allows.
    const approved = await approveWithinBudget(db, run.id, task, null);
    if (approved.error) return json({ error: approved.error }, 500);
    status = approved.status;
    waitingForBudget = approved.waitingForBudget;
  }
  await recordProductEvent({
    eventName: "project_task_sent", source: "server", userId: user.id, entityType: "project_task", entityId: task.id,
    properties: { schedule: task.schedule, audience: task.audience, status, task_group: task.task_group ?? null, auto_check: autoCheck, waiting_for_budget: waitingForBudget }
  }).catch(() => undefined);
  return json({ status, waitingForBudget }, 201);
}
