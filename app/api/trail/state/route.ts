import { NextRequest, NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { createServiceSupabaseClient, getAuthenticatedUser } from "@/lib/serverSupabase";
import { cleanTrailState, mergeTrailState } from "@/lib/trailSync";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE_HEADERS });

/** GET /api/trail/state: the backpack, journal and forage counters of the person (null before the first save or the migration). */
export async function GET(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const db = createServiceSupabaseClient() as any;
  const { data, error: readError } = await db.from("trail_state").select("pack, journal, forage").eq("user_id", user.id).maybeSingle();
  if (readError || !data) return json({ state: null });
  return json({ state: cleanTrailState(data) });
}

/** PUT /api/trail/state { pack, journal, forage }: the device's copy; the server keeps the join of both (nothing found is lost). */
export async function PUT(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const text = await request.text();
  if (text.length > 60_000) return json({ error: "Too large." }, 413);
  let body: unknown = null;
  try { body = JSON.parse(text); } catch { /* handled below */ }
  const state = cleanTrailState(body);
  if (!state) return json({ error: "Unknown state." }, 400);
  const db = createServiceSupabaseClient() as any;
  // Joined with what is stored, so two phones that write turn by turn never take things away from each other.
  const { data, error: readError } = await db.from("trail_state").select("pack, journal, forage").eq("user_id", user.id).maybeSingle();
  // Before the migration the table is missing: the trail keeps working from the device alone.
  if (readError) return json({ stored: false, state: null });
  const next = data ? mergeTrailState(state, cleanTrailState(data) ?? state) : state;
  const { error: writeError } = await db.from("trail_state").upsert({ user_id: user.id, pack: next.pack, journal: next.journal, forage: next.forage, updated_at: new Date().toISOString() });
  return json({ stored: !writeError, state: writeError ? null : next });
}
