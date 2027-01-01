import { NextRequest, NextResponse } from "next/server";
import { authorizeClaudeOrOperator } from "@/lib/claudeActionsAuth";
import { ASK_DEEP_LINK, askPushText, normalizeNewAsk, type AskRow } from "@/lib/coordinatorAsks";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";
import { sendQueuedTelegramCopies, telegramCopiesBotToken } from "@/lib/telegramNotificationQueue";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE_HEADERS });

/** For now asks go only to the founder: the first id in GROWTH_OPERATOR_USER_IDS. Wider reach comes later. */
function founderId(): string | null {
  return (process.env.GROWTH_OPERATOR_USER_IDS ?? "").split(",").map((value) => value.trim()).filter(Boolean)[0] ?? null;
}

/**
 * GET /api/internal/coordinator/asks?days=7: asks of the last days with their answers, for the strategist.
 * Callers: Claude with CLAUDE_ACTIONS_TOKEN or a signed-in operator.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeClaudeOrOperator(request);
  if (!auth.ok) return json({ error: auth.error }, auth.status);
  const days = Math.min(60, Math.max(1, Number(request.nextUrl.searchParams.get("days") ?? 7) || 7));
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const db = createServiceSupabaseClient() as any;
  const { data, error } = await db.from("coordinator_asks").select("*").gte("created_at", since).order("created_at", { ascending: false }).limit(100);
  if (error) return json({ error: error.message }, 500);
  const founder = founderId();
  const asks = ((data ?? []) as AskRow[]).map((row) => ({
    id: row.id, to: row.user_id === founder ? "founder" : "member", title: row.title, why: row.why, question: row.question,
    loopRef: row.loop_ref, dueOn: row.due_on, active: row.is_active, createdAt: row.created_at,
    outcome: row.outcome, answer: row.answer, approachNote: row.approach_note, answeredAt: row.answered_at,
    steps: row.steps?.length ?? 0, stepIndex: row.step_index ?? 0
  }));
  return json({ asks });
}

/**
 * POST /api/internal/coordinator/asks { title, body?, why, question?, loopRef?, dueOn?, steps?, replace?, dryRun? }
 * Gives the founder one new ask and sends a push (with its Telegram copy). One open ask at a time: with an open
 * unanswered ask the call is refused unless replace is true, which retires the old one. A step plan (steps: [{ title,
 * text?, link?, copy? }]) counts apart: one open plan and one open plain ask can stand side by side.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeClaudeOrOperator(request);
  if (!auth.ok) return json({ error: auth.error }, auth.status);
  const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const parsed = normalizeNewAsk(payload);
  if ("error" in parsed) return json({ error: parsed.error }, 400);
  const userId = founderId();
  if (!userId) return json({ error: "GROWTH_OPERATOR_USER_IDS is not set." }, 500);
  const db = createServiceSupabaseClient() as any;
  const { ask } = parsed;
  const sameKind = db.from("coordinator_asks").select("id,title").eq("user_id", userId).eq("is_active", true).is("answered_at", null);
  const { data: open, error: openError } = await (ask.steps ? sameKind.not("steps", "is", null) : sameKind.is("steps", null));
  if (openError) return json({ error: openError.message }, 500);
  if ((open ?? []).length && payload?.replace !== true) return json({ error: "An unanswered ask is still open.", open }, 409);
  if (payload?.dryRun === true) return json({ dryRun: true, ask: parsed.ask, wouldRetire: (open ?? []).length });
  if ((open ?? []).length) await db.from("coordinator_asks").update({ is_active: false }).in("id", (open ?? []).map((row: { id: string }) => row.id));
  const { data: row, error } = await db.from("coordinator_asks")
    .insert({ user_id: userId, title: ask.title, body: ask.body, why: ask.why, question: ask.question, loop_ref: ask.loopRef, due_on: ask.dueOn, ...(ask.steps ? { steps: ask.steps, step_index: 0 } : {}) })
    .select("id").single();
  if (error || !row) return json({ error: error?.message ?? "Could not save." }, 500);
  const push = askPushText(ask.title);
  const { error: pushError } = await db.rpc("create_notification_event_raw", {
    p_event_type: "coordinator.ask", p_category: "system", p_source_type: "coordinator_ask", p_source_id: row.id,
    p_title: push.title, p_body: push.body, p_deep_link: ASK_DEEP_LINK, p_recipient_user_ids: [userId],
    p_idempotency_key: `coordinator-ask:${row.id}`, p_metadata: { copy: { ru: push, en: push } }, p_push: true
  });
  const botToken = telegramCopiesBotToken();
  if (!pushError && botToken) await sendQueuedTelegramCopies(db, botToken, 5).catch(() => undefined);
  return json({ id: row.id, pushed: !pushError, pushError: pushError?.message ?? null }, 201);
}
