import { NextRequest, NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { isQaUser } from "@/lib/qaAccounts";
import { recordProductEvent } from "@/lib/serverAnalytics";
import { createServiceSupabaseClient, getAuthenticatedUser } from "@/lib/serverSupabase";
import {
  MAX_OWN_RESOURCES,
  isResourceKind,
  isResourceMode,
  parseResourceTitle,
  pickDailyPair,
  pickOthersResources,
  viewResource,
  type ResourceRow
} from "@/lib/sharedResources";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
const COLUMNS = "id,user_id,title,kind,mode,status,asked_count,created_at";
type Db = { from: (table: string) => any };

/**
 * GET /api/resources: the person's own «Что у меня простаивает» list and what other consenting members offer
 * (title, kind and mode only). Before the migration is applied the answer is { available: false }.
 */
export async function GET(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const db = createServiceSupabaseClient() as unknown as Db;
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const [own, others, consent, wishes, requests] = await Promise.all([
    db.from("user_resources").select(COLUMNS).eq("user_id", user.id).neq("status", "done").order("created_at", { ascending: false }).limit(MAX_OWN_RESOURCES),
    db.from("user_resources").select(COLUMNS).eq("status", "active").neq("user_id", user.id).order("created_at", { ascending: false }).limit(300),
    db.from("user_help_profiles").select("user_id,match_consent").eq("match_consent", true).limit(2000),
    db.from("wishes").select("id,title").eq("owner_user_id", user.id).eq("status", "active").is("deleted_at", null).limit(30),
    db.from("nova_requests").select("id,requester_user_id,body,status,created_at").eq("status", "open").gte("created_at", since).order("created_at", { ascending: false }).limit(100)
  ]);
  if (own.error || others.error) return json({ available: false, mine: [], others: [], consent: false });
  const consented = new Set<string>((consent.data ?? []).map((row: { user_id: string }) => row.user_id));
  const excluded = isQaUser(user.id) ? undefined : isQaUser;
  const mine = ((own.data ?? []) as ResourceRow[]).map(viewResource);
  const othersShown = pickOthersResources((others.data ?? []) as ResourceRow[], { viewerId: user.id, consented, excluded });
  // The pair may use any consenting member's item, not only the few shown in the list.
  const othersAll = pickOthersResources((others.data ?? []) as ResourceRow[], { viewerId: user.id, consented, excluded, limit: 300 });
  const requestRows = (requests.data ?? []) as Array<{ id: string; requester_user_id: string; body: string }>;
  const pair = pickDailyPair({
    viewerId: user.id,
    day: new Date().toISOString().slice(0, 10),
    viewerNeeds: [
      ...((wishes.data ?? []) as Array<{ id: string; title: string }>).map((row) => ({ id: row.id, userId: user.id, text: String(row.title ?? "") })),
      ...requestRows.filter((row) => row.requester_user_id === user.id).map((row) => ({ id: row.id, userId: user.id, text: row.body }))
    ],
    others: othersAll,
    ownResources: mine,
    openRequests: requestRows.filter((row) => row.requester_user_id !== user.id && !excluded?.(row.requester_user_id)).map((row) => ({ id: row.id, userId: row.requester_user_id, text: row.body }))
  });
  return json({ available: true, consent: consented.has(user.id), mine, others: othersShown, pair });
}

/** POST /api/resources { title, kind, mode }: add one item. */
export async function POST(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const parsed = parseResourceTitle(body?.title);
  if ("problem" in parsed) return json({ error: parsed.problem === "contacts" ? "Remove contacts and links." : "2 to 80 characters.", problem: parsed.problem }, 400);
  if (!isResourceKind(body?.kind) || !isResourceMode(body?.mode)) return json({ error: "kind and mode are required." }, 400);
  const db = createServiceSupabaseClient() as unknown as Db;
  const { count, error: countError } = await db.from("user_resources").select("id", { count: "exact", head: true }).eq("user_id", user.id).neq("status", "done");
  if (countError) return json({ error: "Not available yet." }, 503);
  if ((count ?? 0) >= MAX_OWN_RESOURCES) return json({ error: "Up to 20 items.", problem: "limit" }, 409);
  const { data, error: insertError } = await db.from("user_resources").insert({ user_id: user.id, title: parsed.title, kind: body!.kind, mode: body!.mode }).select(COLUMNS).single();
  if (insertError || !data) return json({ error: "Could not save." }, 500);
  await recordProductEvent({ eventName: "resource_added", source: "server", userId: user.id, properties: { kind: String(body!.kind), mode: String(body!.mode) } }).catch(() => undefined);
  return json({ item: viewResource(data as ResourceRow) }, 201);
}

/** PATCH /api/resources { id, status }: pause, resume or mark given / done (done hides it). */
export async function PATCH(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const status = body?.status;
  if (!isUuid(body?.id) || (status !== "active" && status !== "paused" && status !== "done")) return json({ error: "id and status are required." }, 400);
  const db = createServiceSupabaseClient() as unknown as Db;
  const { data, error: updateError } = await db.from("user_resources").update({ status, updated_at: new Date().toISOString() }).eq("id", body!.id).eq("user_id", user.id).select("id").maybeSingle();
  if (updateError) return json({ error: "Could not save." }, 500);
  if (!data) return json({ error: "Not found." }, 404);
  if (status === "done") await recordProductEvent({ eventName: "resource_done", source: "server", userId: user.id, properties: {} }).catch(() => undefined);
  return json({ ok: true });
}
