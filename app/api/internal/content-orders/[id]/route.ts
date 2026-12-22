import { NextRequest, NextResponse } from "next/server";
import {
  CLAIM_TIMEOUT_MS,
  IMAGE_EXTENSIONS,
  NOTE_MAX,
  ORDER_WORKER_COLUMNS,
  ORDER_DEEP_LINK,
  ORDER_PUSH,
  RESULT_MAX_BYTES,
  UUID_RE,
  isResultKeyOf,
  resultKey,
  workerView,
  type OrderRow
} from "@/lib/contentOrders";
import { authorizeOrderWorker } from "@/lib/contentOrdersAuth";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { headObject, presignUpload, readR2Config } from "@/lib/r2Media";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

/**
 * One order, by the executor. Body {action}:
 * - claim: take a queued order (or one taken more than CLAIM_TIMEOUT_MS ago and not returned);
 * - release: give it back to the queue;
 * - presign {contentType, size}: a signed URL to PUT the finished picture to R2;
 * - complete {key, note?}: the picture is uploaded, the order is done, the person gets a push;
 * - fail {note}: cannot be made (the note says why), the person gets a push.
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await authorizeOrderWorker(request);
  if (!auth.ok) return json({ error: auth.error }, auth.status);
  const id = params.id;
  if (!UUID_RE.test(id)) return json({ error: "bad_id" }, 400);
  const body = ((await request.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  const action = String(body.action ?? "");
  const note = typeof body.note === "string" ? Array.from(body.note.trim()).slice(0, NOTE_MAX).join("") : "";
  const db = createServiceSupabaseClient() as any;
  const config = readR2Config(process.env);
  const base = config?.publicBaseUrl ?? "";
  const now = new Date();

  const { data: current, error: readError } = await db.from("content_orders").select(`${ORDER_WORKER_COLUMNS},user_id`).eq("id", id).maybeSingle();
  if (readError) return json({ error: readError.message }, 500);
  if (!current) return json({ error: "Not found." }, 404);
  const row = current as OrderRow & { user_id: string };

  if (action === "claim") {
    const staleBefore = new Date(now.getTime() - CLAIM_TIMEOUT_MS).toISOString();
    const free = row.status === "queued" || (row.status === "in_work" && (!row.claimed_at || row.claimed_at < staleBefore));
    if (!free) return json({ error: "not_available", status: row.status }, 409);
    const { data, error } = await db.from("content_orders").update({ status: "in_work", claimed_at: now.toISOString(), updated_at: now.toISOString() })
      .eq("id", id).eq("status", row.status).select(ORDER_WORKER_COLUMNS).maybeSingle();
    if (error) return json({ error: error.message }, 500);
    if (!data) return json({ error: "not_available" }, 409);
    return json({ order: workerView(data as OrderRow, base) });
  }

  if (action === "release") {
    if (row.status !== "in_work") return json({ error: "not_in_work" }, 409);
    await db.from("content_orders").update({ status: "queued", claimed_at: null, updated_at: now.toISOString() }).eq("id", id).eq("status", "in_work");
    return json({ ok: true });
  }

  if (action === "presign") {
    if (!config) return json({ error: "not_configured" }, 503);
    if (row.status !== "in_work") return json({ error: "claim_first" }, 409);
    const contentType = String(body.contentType ?? "");
    const size = Number(body.size);
    const key = resultKey(id, contentType, crypto.randomUUID());
    if (!key || !IMAGE_EXTENSIONS[contentType]) return json({ error: "type_not_allowed" }, 400);
    if (!Number.isFinite(size) || size <= 0 || size > RESULT_MAX_BYTES) return json({ error: "too_large" }, 400);
    return json({ uploadUrl: presignUpload(config, key, contentType), headers: { "Content-Type": contentType }, key });
  }

  if (action === "complete" || action === "fail") {
    if (row.status !== "in_work" && row.status !== "queued") return json({ error: "already_finished", status: row.status }, 409);
    const update: Record<string, unknown> = { worker_note: note, delivered_at: now.toISOString(), updated_at: now.toISOString() };
    if (action === "complete") {
      if (!config) return json({ error: "not_configured" }, 503);
      if (!isResultKeyOf(body.key, id)) return json({ error: "bad_key" }, 400);
      if (!(await headObject(config, body.key))) return json({ error: "result_missing" }, 400);
      update.status = "done";
      update.result_key = body.key;
    } else {
      if (!note) return json({ error: "note_required" }, 400);
      update.status = "failed";
    }
    const { data, error } = await db.from("content_orders").update(update).eq("id", id).in("status", ["in_work", "queued"]).select(ORDER_WORKER_COLUMNS).maybeSingle();
    if (error) return json({ error: error.message }, 500);
    if (!data) return json({ error: "already_finished" }, 409);

    const { data: profile } = await db.from("user_profiles").select("default_locale").eq("user_id", row.user_id).maybeSingle();
    const locale = profile?.default_locale === "ru" ? "ru" : "en";
    const push = action === "complete"
      ? ORDER_PUSH[locale]
      : locale === "ru"
        ? { title: "Открытку не получилось сделать", body: note.slice(0, 140) }
        : { title: "We could not make the postcard", body: note.slice(0, 140) };
    const { error: pushError } = await db.rpc("create_notification_event_raw", {
      p_event_type: "content.order_finished",
      p_category: "system",
      p_source_type: "content_order",
      p_source_id: id,
      p_title: push.title,
      p_body: push.body,
      p_deep_link: ORDER_DEEP_LINK,
      p_recipient_user_ids: [row.user_id],
      p_idempotency_key: `content-order:${id}:${action}`,
      p_metadata: {},
      p_push: true
    });
    return json({ order: workerView(data as OrderRow, base), pushed: !pushError, pushError: pushError?.message ?? null });
  }

  return json({ error: "bad_action" }, 400);
}
