import { NextRequest, NextResponse } from "next/server";
import { clampStepIndex, cleanAskText, isOutcome, isStepPlan, pickOpenAsk, toView, type AskRow } from "@/lib/coordinatorAsks";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { recordProductEvent } from "@/lib/serverAnalytics";
import { createServiceSupabaseClient, getAuthenticatedUser } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE_HEADERS });

/**
 * GET /api/coordinator/ask: this person's open «Дело от координатора» (ask) and open step plan (plan), each if any.
 * Hidden until the migration is applied.
 */
export async function GET(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const db = createServiceSupabaseClient() as any;
  const { data, error: readError } = await db.from("coordinator_asks").select("*").eq("user_id", user.id).eq("is_active", true).is("answered_at", null).order("created_at", { ascending: false }).limit(10);
  if (readError) return json({ ask: null, plan: null });
  const rows = (data ?? []) as AskRow[];
  const now = new Date();
  const open = pickOpenAsk(rows.filter((row) => !isStepPlan(row)), now);
  const plan = pickOpenAsk(rows.filter(isStepPlan), now);
  return json({ ask: open ? toView(open) : null, plan: plan ? toView(plan) : null });
}

/** PATCH /api/coordinator/ask { askId, stepIndex }: remembers how far the person got in a step plan. */
export async function PATCH(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const db = createServiceSupabaseClient() as any;
  const { data: row, error: readError } = await db.from("coordinator_asks").select("id,steps,step_index")
    .eq("id", String(payload?.askId ?? "")).eq("user_id", user.id).is("answered_at", null).maybeSingle();
  if (readError) return json({ error: readError.message }, 500);
  if (!row || !isStepPlan(row)) return json({ error: "Not found." }, 404);
  const stepIndex = clampStepIndex(payload?.stepIndex, (row.steps as unknown[]).length);
  const { error: saveError } = await db.from("coordinator_asks").update({ step_index: stepIndex }).eq("id", row.id).eq("user_id", user.id);
  if (saveError) return json({ error: saveError.message }, 500);
  await recordProductEvent({ eventName: "coordinator_ask_step", source: "server", userId: user.id, entityType: "coordinator_ask", entityId: row.id, properties: { stepIndex, from: row.step_index ?? 0 } }).catch(() => undefined);
  return json({ ok: true, stepIndex });
}

/** POST /api/coordinator/ask { askId, outcome, answer?, approachNote? }: the person's answer, once. */
export async function POST(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!isOutcome(payload?.outcome)) return json({ error: "Pick how it went." }, 400);
  const answer = cleanAskText(payload?.answer);
  const approachNote = cleanAskText(payload?.approachNote);
  if (answer === null || approachNote === null) return json({ error: "The text is too long." }, 400);
  const db = createServiceSupabaseClient() as any;
  const { data, error: saveError } = await db.from("coordinator_asks")
    .update({ outcome: payload.outcome, answer, approach_note: approachNote, answered_at: new Date().toISOString() })
    .eq("id", String(payload?.askId ?? "")).eq("user_id", user.id).is("answered_at", null).select("id,loop_ref").maybeSingle();
  if (saveError) return json({ error: saveError.message }, 500);
  if (!data) return json({ error: "Already answered or not found." }, 409);
  await recordProductEvent({ eventName: "coordinator_ask_answered", source: "server", userId: user.id, entityType: "coordinator_ask", entityId: data.id, properties: { outcome: payload.outcome, loopRef: data.loop_ref, hasAnswer: Boolean(answer), hasApproachNote: Boolean(approachNote) } }).catch(() => undefined);
  return json({ ok: true }, 200);
}
