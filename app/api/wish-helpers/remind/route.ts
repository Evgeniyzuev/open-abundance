import { NextRequest, NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { cleanTimes } from "@/lib/noticed";
import { createServiceSupabaseClient, getAuthenticatedUser } from "@/lib/serverSupabase";
import { findHelper, pick, type HelperLocale } from "@/lib/wishHelpers";

export const dynamic = "force-dynamic";

// noticed_entries is newer than lib/database.types.ts, so the client is used untyped here.
type Db = { from: (table: string) => any };

/**
 * Turns on the daily reminders of a wish helper (/wish/<slug>) as a «Заметил» entry, with fixed texts and no AI call,
 * so it works even when the AI is down. One active entry per helper: a repeat call updates it.
 */
export async function POST(request: NextRequest) {
  const { user } = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: "Sign in." }, { status: 401, headers: NO_STORE_HEADERS });
  const body = (await request.json().catch(() => null)) as { slug?: unknown; locale?: unknown; timezone?: unknown; times?: unknown; off?: unknown } | null;
  const helper = findHelper(typeof body?.slug === "string" ? body.slug : "");
  if (!helper) return NextResponse.json({ error: "Unknown helper." }, { status: 400, headers: NO_STORE_HEADERS });
  const locale: HelperLocale = body?.locale === "ru" ? "ru" : "en";
  const timezone = typeof body?.timezone === "string" && body.timezone.length <= 100 ? body.timezone : "UTC";
  const times = cleanTimes(body?.times);
  const marker = `${helper.emoji} ${pick(helper.title, locale)}`;
  const row = {
    text: `${marker}: /wish/${helper.slug}`,
    reply: pick(helper.remind.pushBody, locale),
    action: locale === "ru" ? "Открыть план на сегодня" : "Open today's plan",
    push_title: pick(helper.remind.pushTitle, locale),
    push_body: pick(helper.remind.pushBody, locale),
    times: times.length ? times : helper.remind.times,
    weekdays_only: false,
    reminders_on: body?.off !== true,
    timezone,
    locale
  };
  const db = createServiceSupabaseClient() as unknown as Db;
  const { data: existing, error: findError } = await db.from("noticed_entries").select("id").eq("user_id", user.id).eq("status", "active").like("text", `%/wish/${helper.slug}`).limit(1);
  if (findError) return NextResponse.json({ error: findError.message }, { status: 500, headers: NO_STORE_HEADERS });
  const id = (existing as Array<{ id: string }> | null)?.[0]?.id;
  const result = id
    ? await db.from("noticed_entries").update({ ...row, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id).select("id,times,reminders_on").single()
    : await db.from("noticed_entries").insert({ ...row, user_id: user.id }).select("id,times,reminders_on").single();
  if (result.error || !result.data) return NextResponse.json({ error: result.error?.message ?? "Not saved." }, { status: 500, headers: NO_STORE_HEADERS });
  return NextResponse.json({ id: result.data.id, times: result.data.times, remindersOn: result.data.reminders_on }, { headers: NO_STORE_HEADERS });
}
