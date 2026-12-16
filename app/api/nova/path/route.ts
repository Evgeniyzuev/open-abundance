import { NextRequest, NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { getAuthenticatedUser } from "@/lib/serverSupabase";
import { guidanceChange, mentorGroup, type Guidance } from "@/lib/novaPath";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const columns = "revision,interest,target_kind,target_id,due_at,outcome";
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: NO_STORE_HEADERS });

async function handle(request: NextRequest, write: boolean) {
  const { supabase, user } = await getAuthenticatedUser(request);
  if (!user) return json({}, 401);
  if (!mentorGroup(user.id, user.created_at)) return json({}, 403);
  const db = supabase as any;
  const table = () => db.from("nova_path_guidance");
  const { data, error } = await table().select(columns).eq("user_id", user.id).maybeSingle();
  if (error) return json({}, 503);
  const prior: Guidance | null = data;
  const result = (plan: Guidance | null) => json({ plan, owner: user.id, now: Date.now() });
  if (!write) return result(prior);
  const body = await request.json().catch(() => null);
  if (body?.owner !== user.id) return json({}, 400);
  if (body.revision !== (prior?.revision ?? null)) return json({}, 409);
  const patch = guidanceChange(prior, body, Date.now());
  if (!patch) return json({}, 400);
  if (body.type === "ask") {
    const query =
      body.kind === "wish"
        ? db.from("wishes").select("id").eq("owner_user_id", user.id).eq("status", "active").is("deleted_at", null)
        : db.from("challenges").select("id").eq("is_active", true);
    const target = await query.eq("id", body.id).maybeSingle();
    if (target.error || !target.data) return json({}, target.error ? 503 : 404);
  }
  const remove = "remove" in patch;
  const mutation = prior
    ? (remove ? table().delete() : table().update({ ...patch, revision: crypto.randomUUID() })).match({
        user_id: user.id,
        revision: prior.revision
      })
    : table().insert({ user_id: user.id, ...patch });
  const saved = await mutation.select(columns).maybeSingle();
  if (saved.error || !saved.data) return json({}, saved.error && saved.error.code !== "23505" ? 503 : 409);
  return result(remove ? null : saved.data);
}
export function GET(request: NextRequest) {
  return handle(request, false);
}
export function POST(request: NextRequest) {
  return handle(request, true);
}
