import { NextRequest, NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { createServiceSupabaseClient, getAuthenticatedUser } from "@/lib/serverSupabase";
import { cleanFeedback, DAILY_FEEDBACK_LIMIT } from "@/lib/taskFeedFeedback";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE_HEADERS });

/** POST /api/task-feed/feedback { kind, ref, action, rating?, reason?, comment? }: one thing a person did with a feed card. */
export async function POST(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const input = cleanFeedback(await request.json().catch(() => null));
  if (!input) return json({ error: "Unknown feedback." }, 400);
  const db = createServiceSupabaseClient() as any;
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count, error: countError } = await db.from("task_feed_feedback").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", since);
  // Before the migration the table is missing: the feed keeps working, nothing is stored.
  if (countError) return json({ stored: false });
  if ((count ?? 0) >= DAILY_FEEDBACK_LIMIT) return json({ stored: false });
  const { error: insertError } = await db.from("task_feed_feedback").insert({
    user_id: user.id, card_kind: input.kind, card_ref: input.ref, action: input.action, rating: input.rating, reason: input.reason, comment: input.comment
  });
  return json({ stored: !insertError });
}
