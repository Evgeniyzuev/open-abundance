import { NextRequest, NextResponse } from "next/server";
import { authorizeClaudeOrOperator } from "@/lib/claudeActionsAuth";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

/**
 * GET /api/internal/feed/autopost — the mentors' season queue: per series whether autoposting is on, the hour (UTC),
 * the last day it posted and how many queued drafts are left (= days of stock). POST {seriesKey, enabled?, publishHourUtc?}
 * turns a series on or off. Publishing itself runs in the database (pg_cron publish_autopost_stories, hourly), see
 * docs/mentors/AUTOPOST.md. Callers: operator or Claude (CLAUDE_ACTIONS_TOKEN); Claude turns a series on only after
 * the operator said so in the project.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeClaudeOrOperator(request);
  if (!auth.ok) return json({ error: auth.error }, auth.status);
  const db = createServiceSupabaseClient() as any;
  const { data, error } = await db.rpc("autopost_stock");
  if (error) return json({ error: error.message }, 500);
  return json({ series: data ?? [] }, 200);
}

export async function POST(request: NextRequest) {
  const auth = await authorizeClaudeOrOperator(request);
  if (!auth.ok) return json({ error: auth.error }, auth.status);
  const body = await request.json().catch(() => null) as { seriesKey?: unknown; enabled?: unknown; publishHourUtc?: unknown } | null;
  const seriesKey = typeof body?.seriesKey === "string" ? body.seriesKey.trim() : "";
  if (!/^[a-z0-9_]{1,64}$/.test(seriesKey)) return json({ error: "seriesKey is required." }, 400);
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body?.enabled === "boolean") patch.enabled = body.enabled;
  const hour = Number(body?.publishHourUtc);
  if (body?.publishHourUtc !== undefined) {
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) return json({ error: "publishHourUtc must be 0-23." }, 400);
    patch.publish_hour_utc = hour;
  }
  const db = createServiceSupabaseClient() as any;
  const { data, error } = await db.from("feed_autopost_series").update(patch).eq("series_key", seriesKey).select("series_key,enabled,publish_hour_utc").maybeSingle();
  if (error) return json({ error: error.message }, 500);
  if (!data) return json({ error: "Unknown series." }, 404);
  return json({ ok: true, series: data }, 200);
}

function json(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}
