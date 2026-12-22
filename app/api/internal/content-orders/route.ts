import { NextRequest, NextResponse } from "next/server";
import { ORDER_WORKER_COLUMNS, isStaleClaim, workerView, type OrderRow } from "@/lib/contentOrders";
import { authorizeOrderWorker } from "@/lib/contentOrdersAuth";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { readR2Config } from "@/lib/r2Media";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

/**
 * The executor's queue: orders waiting (queued) and taken (in_work), oldest first, plus the last finished ones with
 * the person's feedback (?done=1). No user ids, only the task (lib/contentOrders.ts workerView).
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeOrderWorker(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status, headers: NO_STORE_HEADERS });
  const db = createServiceSupabaseClient() as any;
  const base = readR2Config(process.env)?.publicBaseUrl ?? "";
  const { data, error } = await db.from("content_orders").select(ORDER_WORKER_COLUMNS).in("status", ["queued", "in_work"]).order("created_at").limit(30);
  if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE_HEADERS });
  const now = Date.now();
  const orders = (data as OrderRow[]).map((row) => ({ ...workerView(row, base), stale: isStaleClaim(row, now) }));
  let finished: unknown[] = [];
  if (request.nextUrl.searchParams.get("done") === "1") {
    const { data: done } = await db.from("content_orders").select(ORDER_WORKER_COLUMNS).in("status", ["done", "failed"]).order("delivered_at", { ascending: false }).limit(20);
    finished = ((done ?? []) as OrderRow[]).map((row) => ({
      ...workerView(row, base),
      resultUrl: row.result_key && base ? `${base}/${row.result_key}` : null,
      note: row.worker_note,
      rating: row.rating,
      feedback: row.feedback,
      deliveredAt: row.delivered_at
    }));
  }
  return NextResponse.json({ orders, finished }, { headers: NO_STORE_HEADERS });
}
