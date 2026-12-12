import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { runCoordinatorNudges, runTelegramDay2 } from "@/lib/coordinatorNudges";
import { isGrowthOperator } from "@/lib/growthOperator";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { createServiceSupabaseClient, getAuthenticatedUser } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";
export const maxDuration = 30;

/**
 * POST /api/internal/coordinator/nudges
 *
 * Called by pg_cron every 3 hours with the shared scanner secret. Queues one "next step" push for
 * each person stuck on a basic step. It sends only when COORDINATOR_NUDGES_ENABLED=1; otherwise
 * it skips that work (kill switch: unset the variable; GET previews what it would send). The growth path chooses the message
 * (lib/questNudges.ts, founder decision 2026-10-25): Nova about the person's quest, three a week at most, a 10%
 * control group that gets nothing. QUEST_NUDGES_ENABLED=0 goes back to the basic steps.
 *
 * GET /api/internal/coordinator/nudges
 *
 * Operator-only preview. Always a dry run: lists who would get which step, short ids only. ?quest=0 previews the
 * basic steps instead of the growth path.
 */
export async function POST(request: NextRequest) {
  const expected = process.env.TON_SCANNER_SECRET?.trim();
  const provided = request.headers.get("x-ton-scanner-secret")?.trim() ?? "";
  if (!expected || !safeEqual(provided, expected)) return json({ error: "Unauthorized." }, 401);

  const enabled = process.env.COORDINATOR_NUDGES_ENABLED?.trim() === "1";
  // The second-day Telegram message is on by default; TELEGRAM_DAY2_ENABLED=0 switches it off.
  const day2Enabled = process.env.TELEGRAM_DAY2_ENABLED?.trim() !== "0";
  // Vercel Active CPU: a switched-off sender does no work. The dry run (who would get what) is the operator GET below,
  // not this scheduled call.
  if (!enabled && !day2Enabled) return json({ skipped: true, reason: "disabled" }, 200);
  try {
    const db = createServiceSupabaseClient() as any;
    const day2 = day2Enabled
      ? await runTelegramDay2(db, { dryRun: false }).catch((day2Error) => ({ error: day2Error instanceof Error ? day2Error.message : "day2 failed" }))
      : { skipped: true, reason: "disabled" };
    const nudges = enabled ? await runCoordinatorNudges(db, { dryRun: false, questMode: questNudgesEnabled() }) : { skipped: true, reason: "disabled" };
    return json({ ...nudges, day2 }, 200);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Nudge run failed." }, 500);
  }
}

export async function GET(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  if (!isGrowthOperator(user.id)) return json({ error: "Not found." }, 404);
  try {
    const questMode = questNudgesEnabled() && request.nextUrl.searchParams.get("quest") !== "0";
    return json(await runCoordinatorNudges(createServiceSupabaseClient() as any, { dryRun: true, questMode }), 200);
  } catch (runError) {
    return json({ error: runError instanceof Error ? runError.message : "Nudge preview failed." }, 500);
  }
}

function questNudgesEnabled(): boolean {
  return process.env.QUEST_NUDGES_ENABLED?.trim() !== "0";
}

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function json(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}
