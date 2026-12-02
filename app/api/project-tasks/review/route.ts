import { NextRequest, NextResponse } from "next/server";
import { isGrowthOperator } from "@/lib/growthOperator";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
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
  const { data, error: reviewError } = await db.rpc("review_project_task_run", { p_run_id: String(payload?.runId ?? ""), p_approve: payload?.approve === true, p_reviewer: user.id });
  if (reviewError) return json({ error: reviewError.message }, 500);
  const result = data?.[0] ?? null;
  await recordProductEvent({ eventName: "project_task_reviewed", source: "server", userId: user.id, properties: { status: String(result?.run_status ?? "") } }).catch(() => undefined);
  return json({ status: result?.run_status ?? null, paidCore: Number(result?.paid_core ?? 0), paidWallet: Number(result?.paid_wallet ?? 0) });
}
