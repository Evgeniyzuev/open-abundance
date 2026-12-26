import { NextRequest, NextResponse } from "next/server";
import { buildAiSystemPrompt } from "@/lib/ai/knowledge";
import { AiGatewayError, generateAiJson } from "@/lib/ai/providerGateway";
import { buildSafetyPayload, hasSafetyText } from "@/lib/ai/safety";
import { guardAiTool } from "@/lib/ai/toolGuard";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import {
  cleanFindRequest,
  cleanRating,
  cleanSavedAmount,
  FIND_COOLDOWN_MS,
  findGroup,
  findPrompt,
  findReadyAt,
  findsEnabled,
  matchFindListings,
  normalizeFindAnswer,
  safeTimezone,
  type FindListing,
  type FindVariant,
  type NovaFind
} from "@/lib/novaFinds";
import { matchFindOffers } from "@/lib/findOffers";
import { isPublicForGuests } from "@/lib/marketplaceGuestVisibility";
import { isQaUser } from "@/lib/qaAccounts";
import { createServiceSupabaseClient, getAuthenticatedUser } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  request: string;
  locale: string | null;
  say: string | null;
  variants: FindVariant[] | null;
  listings: FindListing[] | null;
  ready_at: string;
  rating: NovaFind["rating"];
  saved_amount: number | string | null;
  created_at: string;
};

// nova_finds is newer than lib/database.types.ts, so the client is used untyped here.
type Db = { from: (table: string) => any };
const serviceDb = () => createServiceSupabaseClient() as unknown as Db;
const SELECT = "id,request,locale,say,variants,listings,ready_at,rating,saved_amount,created_at";

function missingTable(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error && (error.code === "42P01" || error.code === "PGRST205" || /nova_finds/.test(error.message ?? "")));
}

function toFind(row: Row, now: number): NovaFind {
  const ready = Date.parse(row.ready_at) <= now;
  return {
    id: row.id,
    request: row.request,
    createdAt: row.created_at,
    readyAt: row.ready_at,
    ready,
    say: ready ? row.say ?? "" : "",
    variants: ready ? row.variants ?? [] : [],
    listings: ready ? row.listings ?? [] : [],
    offers: ready ? matchFindOffers(row.request, row.locale ?? "ru") : [],
    rating: row.rating,
    savedAmount: row.saved_amount === null ? null : Number(row.saved_amount)
  };
}

/** Members' offers are looked up when the morning comes, so listings added overnight count too. Stored once. */
async function attachListings(db: Db, row: Row, userId: string): Promise<Row> {
  if (row.listings !== null || Date.parse(row.ready_at) > Date.now()) return row;
  const { data } = await db.from("marketplace_listings")
    .select("id,title,description,price_amount,currency_code,seller_user_id,metadata")
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(300);
  const visible = ((data ?? []) as Array<Parameters<typeof matchFindListings>[1][number] & { metadata: unknown }>).filter((listing) => isPublicForGuests(listing.metadata));
  const listings = matchFindListings(row.request, visible, userId);
  await db.from("nova_finds").update({ listings }).eq("id", row.id).eq("user_id", userId);
  return { ...row, listings };
}

async function access(request: NextRequest) {
  const { user } = await getAuthenticatedUser(request);
  if (!user) return null;
  const qa = isQaUser(user.id);
  return { user, qa, inGroup: findsEnabled() && findGroup(user.id, user.created_at ?? "", qa) };
}

export async function GET(request: NextRequest) {
  const who = await access(request);
  if (!who) return NextResponse.json({ error: "Sign in." }, { status: 401, headers: NO_STORE_HEADERS });
  if (!who.inGroup) return NextResponse.json({ available: false }, { headers: NO_STORE_HEADERS });
  const db = serviceDb();
  const { data, error } = await db.from("nova_finds").select(SELECT).eq("user_id", who.user.id).order("created_at", { ascending: false }).limit(30);
  if (missingTable(error)) return NextResponse.json({ available: false }, { headers: NO_STORE_HEADERS });
  if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE_HEADERS });
  const rows = (data ?? []) as Row[];
  const now = Date.now();
  const latest = rows[0] ? await attachListings(db, rows[0], who.user.id) : null;
  const savedTotal = rows.reduce((sum, row) => sum + (row.saved_amount === null ? 0 : Number(row.saved_amount)), 0);
  const nextAskAt = latest ? Math.max(Date.parse(latest.created_at) + FIND_COOLDOWN_MS, Date.parse(latest.ready_at)) : 0;
  return NextResponse.json({
    available: true,
    find: latest ? toFind(latest, now) : null,
    count: rows.length,
    savedTotal: Math.round(savedTotal * 100) / 100,
    canAsk: who.qa || now >= nextAskAt
  }, { headers: NO_STORE_HEADERS });
}

export async function POST(request: NextRequest) {
  const who = await access(request);
  if (!who) return NextResponse.json({ error: "Sign in." }, { status: 401, headers: NO_STORE_HEADERS });
  if (!who.inGroup) return NextResponse.json({ available: false }, { status: 404, headers: NO_STORE_HEADERS });
  const body = (await request.json().catch(() => null)) as { text?: unknown; locale?: unknown; timezone?: unknown } | null;
  const locale = body?.locale === "en" ? "en" : "ru";
  const text = cleanFindRequest(body?.text);
  if (!text) return NextResponse.json({ error: "Empty." }, { status: 400, headers: NO_STORE_HEADERS });
  if (hasSafetyText(text)) return NextResponse.json({ safety: buildSafetyPayload(locale) }, { headers: NO_STORE_HEADERS });
  const timezone = safeTimezone(body?.timezone);

  const db = serviceDb();
  const { data: last, error: lastError } = await db.from("nova_finds").select("created_at,ready_at").eq("user_id", who.user.id).order("created_at", { ascending: false }).limit(1);
  if (missingTable(lastError)) return NextResponse.json({ available: false }, { status: 503, headers: NO_STORE_HEADERS });
  const previous = (last ?? [])[0] as { created_at: string; ready_at: string } | undefined;
  if (previous && !who.qa && Date.now() < Math.max(Date.parse(previous.created_at) + FIND_COOLDOWN_MS, Date.parse(previous.ready_at))) {
    return NextResponse.json({ error: "One ask a day." }, { status: 429, headers: NO_STORE_HEADERS });
  }

  const guard = await guardAiTool(request, "tools.finds");
  if (!guard.ok) return guard.response;
  let answer: { say: string; variants: FindVariant[] };
  try {
    const result = await generateAiJson<{ say: string; variants: FindVariant[] }>({
      systemPrompt: buildAiSystemPrompt({ locale, capability: "finds.search" }),
      userPrompt: findPrompt(text, locale),
      maxOutputTokens: 1_500,
      validate: (value) => {
        const normalized = normalizeFindAnswer(value);
        if (!normalized) throw new Error("No usable variants.");
        return normalized;
      }
    });
    answer = result.value;
  } catch (error) {
    await guard.refund();
    const status = error instanceof AiGatewayError && error.code === "not_configured" ? 503 : 502;
    return NextResponse.json({ error: "AI could not answer." }, { status, headers: NO_STORE_HEADERS });
  }

  // QA accounts see the morning in two minutes so a live walk does not wait a night.
  const readyAt = who.qa ? Date.now() + 2 * 60 * 1000 : findReadyAt(Date.now(), timezone);
  const { data, error } = await db.from("nova_finds").insert({
    user_id: who.user.id,
    request: text,
    locale,
    timezone,
    say: answer.say,
    variants: answer.variants,
    ready_at: new Date(readyAt).toISOString()
  }).select(SELECT).single();
  if (error || !data) return NextResponse.json({ error: error?.message ?? "Not saved." }, { status: 500, headers: NO_STORE_HEADERS });
  return NextResponse.json({ find: toFind(data as Row, Date.now()) }, { headers: NO_STORE_HEADERS });
}

/** The person's verdict on an opened find: fit, saved (with an optional amount) or not. */
export async function PATCH(request: NextRequest) {
  const who = await access(request);
  if (!who) return NextResponse.json({ error: "Sign in." }, { status: 401, headers: NO_STORE_HEADERS });
  const body = (await request.json().catch(() => null)) as { id?: unknown; rating?: unknown; savedAmount?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  const rating = cleanRating(body?.rating);
  if (!/^[0-9a-f-]{36}$/i.test(id) || !rating) return NextResponse.json({ error: "Bad input." }, { status: 400, headers: NO_STORE_HEADERS });
  const db = serviceDb();
  const { data, error } = await db.from("nova_finds")
    .update({ rating, saved_amount: rating === "saved" ? cleanSavedAmount(body?.savedAmount) : null, status: "rated", rated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", who.user.id)
    .lte("ready_at", new Date().toISOString())
    .select(SELECT)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE_HEADERS });
  if (!data) return NextResponse.json({ error: "Not found." }, { status: 404, headers: NO_STORE_HEADERS });
  return NextResponse.json({ find: toFind(data as Row, Date.now()) }, { headers: NO_STORE_HEADERS });
}
