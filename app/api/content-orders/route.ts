import { NextRequest, NextResponse } from "next/server";
import {
  OPEN_ORDERS_MAX,
  ORDERS_PER_DAY,
  ORDER_WORKER_COLUMNS,
  canOrder,
  ownerView,
  parseFeedback,
  parseNewOrder,
  type OrderRow
} from "@/lib/contentOrders";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { headObject, readR2Config } from "@/lib/r2Media";
import { createServiceSupabaseClient, getAuthenticatedUser } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const COLUMNS = ORDER_WORKER_COLUMNS;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

function mediaBase() {
  return readR2Config(process.env)?.publicBaseUrl ?? "";
}

/** The person's own orders and whether ordering is open for them (during the test only for the founder). */
export async function GET(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const allowed = canOrder(user.id, process.env);
  if (!allowed) return json({ canOrder: false, orders: [] });
  const db = createServiceSupabaseClient() as any;
  const { data, error: readError } = await db.from("content_orders").select(COLUMNS).eq("user_id", user.id).order("created_at", { ascending: false }).limit(20);
  if (readError) return json({ canOrder: true, orders: [], error: readError.message }, 200);
  return json({ canOrder: true, orders: (data as OrderRow[]).map((row) => ownerView(row, mediaBase())) });
}

/** A new order: prompt, name for the postcard, optional reference picture (already uploaded, with consent). */
export async function POST(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  if (!canOrder(user.id, process.env)) return json({ error: "Not available yet." }, 403);
  const parsed = parseNewOrder(await request.json().catch(() => null), user.id);
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  const db = createServiceSupabaseClient() as any;

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: recent, error: recentError } = await db.from("content_orders").select("status,created_at").eq("user_id", user.id).gte("created_at", since);
  if (recentError) return json({ error: recentError.message }, 500);
  if ((recent ?? []).length >= ORDERS_PER_DAY) return json({ error: "daily_limit" }, 429);
  const { count: open } = await db.from("content_orders").select("id", { count: "exact", head: true }).eq("user_id", user.id).in("status", ["queued", "in_work"]);
  if ((open ?? 0) >= OPEN_ORDERS_MAX) return json({ error: "open_limit" }, 429);

  const { order } = parsed;
  if (order.referenceKey) {
    const config = readR2Config(process.env);
    const stored = config ? await headObject(config, order.referenceKey) : null;
    if (!stored) return json({ error: "reference_missing" }, 400);
  }
  const { data: row, error: insertError } = await db
    .from("content_orders")
    .insert({
      user_id: user.id,
      kind: order.kind,
      prompt: order.prompt,
      recipient_name: order.recipientName,
      reference_key: order.referenceKey,
      reference_consent_at: order.referenceKey ? new Date().toISOString() : null
    })
    .select(COLUMNS)
    .single();
  if (insertError || !row) return json({ error: insertError?.message ?? "Could not save." }, 500);
  return json({ order: ownerView(row as OrderRow, mediaBase()) }, 201);
}

/** Feedback on a finished order: one tap (love / ok / bad) and an optional text; can be changed. */
export async function PATCH(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const parsed = parseFeedback(await request.json().catch(() => null));
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  const db = createServiceSupabaseClient() as any;
  const now = new Date().toISOString();
  const { data, error: updateError } = await db
    .from("content_orders")
    .update({ rating: parsed.rating, feedback: parsed.text, feedback_at: now, updated_at: now })
    .eq("id", parsed.id)
    .eq("user_id", user.id)
    .in("status", ["done", "failed"])
    .select(COLUMNS)
    .maybeSingle();
  if (updateError) return json({ error: updateError.message }, 500);
  if (!data) return json({ error: "Not found." }, 404);
  return json({ order: ownerView(data as OrderRow, mediaBase()) });
}
