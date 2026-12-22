import { NextRequest, NextResponse } from "next/server";
import { REFERENCES_PER_DAY, REFERENCE_MAX_BYTES, canOrder, ownerTag, referenceKey } from "@/lib/contentOrders";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { listObjects, presignUpload, readR2Config } from "@/lib/r2Media";
import { getAuthenticatedUser } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

/**
 * Signs a direct upload of an order's reference picture to R2 (orders/ref/{owner tag}/{uuid}). The key carries a
 * one-way tag instead of the user id, so the executor who opens the picture does not learn who ordered it.
 */
export async function POST(request: NextRequest) {
  const config = readR2Config(process.env);
  if (!config) return NextResponse.json({ error: "not_configured" }, { status: 503, headers: NO_STORE_HEADERS });
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error }, { status: 401, headers: NO_STORE_HEADERS });
  if (!canOrder(user.id, process.env)) return NextResponse.json({ error: "Not available yet." }, { status: 403, headers: NO_STORE_HEADERS });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const contentType = String(body.contentType ?? "");
  const size = Number(body.size);
  const key = referenceKey(user.id, contentType, crypto.randomUUID());
  if (!key) return NextResponse.json({ error: "type_not_allowed" }, { status: 400, headers: NO_STORE_HEADERS });
  if (!Number.isFinite(size) || size <= 0 || size > REFERENCE_MAX_BYTES) return NextResponse.json({ error: "too_large" }, { status: 400, headers: NO_STORE_HEADERS });

  const stored = await listObjects(config, `orders/ref/${ownerTag(user.id)}/`);
  const since = Date.now() - 24 * 60 * 60 * 1000;
  if (stored.filter((object) => Date.parse(object.lastModified) >= since).length >= REFERENCES_PER_DAY) {
    return NextResponse.json({ error: "daily_limit" }, { status: 429, headers: NO_STORE_HEADERS });
  }
  return NextResponse.json({ uploadUrl: presignUpload(config, key, contentType), headers: { "Content-Type": contentType }, key }, { headers: NO_STORE_HEADERS });
}
