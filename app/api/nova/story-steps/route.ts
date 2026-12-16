import { NextRequest, NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { getAuthenticatedUser } from "@/lib/serverSupabase";
import { nextAgreement, type Agreement } from "@/lib/storyAgreements";
import { whyStory } from "@/lib/whyStories";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const columns = "story_key,revision,status,due_at,smaller";
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
const failure = () => json({ error: "Unavailable" }, 503);
const conflict = () => json({ error: "Refresh" }, 409);

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthenticatedUser(request);
  if (!user) return json({}, 401);
  const { data, error } = await (supabase as any).from("nova_story_steps").select(columns).eq("user_id", user.id);
  return error ? failure() : json({ owner: user.id, steps: data, now: Date.now() });
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthenticatedUser(request);
  if (!user) return json({}, 401);
  const body = await request.json().catch(() => null);
  if (body?.owner !== user.id || typeof body.key !== "string" || !whyStory(body.key)) return json({}, 400);
  const table = () => (supabase as any).from("nova_story_steps");
  const owner = { user_id: user.id, story_key: body.key };
  const { data, error } = await table().select(columns).match(owner).maybeSingle();
  if (error) return failure();
  const prior: Agreement | null = data;
  if ((prior?.revision ?? null) !== body.revision) return conflict();
  const change = nextAgreement(prior, body.action, body.key, body.due, Date.now());
  if (!change) return json({}, 400);
  // Compare-and-swap also guards against a delayed response on a second device.
  const mutation = prior
    ? ("remove" in change ? table().delete() : table().update({ ...change, revision: crypto.randomUUID() })).match({
        ...owner,
        revision: prior.revision
      })
    : table().insert({ ...owner, ...change });
  const result = await mutation.select(columns).maybeSingle();
  if (result.error) return result.error.code === "23505" ? conflict() : failure();
  if (!result.data) return conflict();
  return json({
    step: "remove" in change ? null : result.data,
    now: Date.now()
  });
}
