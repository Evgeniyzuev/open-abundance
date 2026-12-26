import { NextRequest, NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { loadTonUsdtConfig, normalizeTonUsdtAddress, parseTonUsdtUnits } from "@/lib/tonUsdt";
import { getAuthenticatedUser } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const LOOKBACK_DAYS = 14;
/** USDT that arrived a little below the stated amount (an exchange fee taken from it) still counts as a candidate. */
const AMOUNT_TOLERANCE = 0.05;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

/**
 * POST /api/wallet/deposits/usdt/claim — «I sent USDT, but it has not arrived».
 *
 * Finds unattributed (status unmatched) transfers of the last two weeks that fit the stated amount and, when given,
 * the sending address, and sends the claim with those candidates to the operators (push + Telegram copy). It never
 * credits anything itself: an amount and an address are public on the chain, so only a person who checks the claim
 * may assign a transfer (assign_unmatched_ton_usdt_deposit). One claim per person per amount a day.
 */
export async function POST(request: NextRequest) {
  try {
    const { supabase, user, error } = await getAuthenticatedUser(request);
    if (error || !user) return json({ error }, 401);
    const config = await loadTonUsdtConfig(supabase as any);
    if (!config?.ready) return json({ error: "USDT top-ups are not configured yet." }, 503);
    const body = (await request.json().catch(() => ({}))) as { amountUsdt?: unknown; senderAddress?: unknown; note?: unknown };
    const amountText = typeof body.amountUsdt === "string" || typeof body.amountUsdt === "number" ? String(body.amountUsdt).trim().replace(",", ".") : "";
    if (!/^\d+(?:\.\d{1,6})?$/.test(amountText) || !(Number(amountText) > 0) || Number(amountText) > 100_000) return json({ error: "Укажите сумму перевода в USDT." }, 400);
    const parsedUnits = parseTonUsdtUnits(amountText, config.decimals);
    if (!parsedUnits) return json({ error: "Укажите сумму перевода в USDT." }, 400);
    const amountUnits = BigInt(parsedUnits);
    const senderInput = typeof body.senderAddress === "string" ? body.senderAddress.trim() : "";
    const sender = senderInput ? normalizeTonUsdtAddress(senderInput, config.network) : null;
    if (senderInput && !sender) return json({ error: "Адрес отправителя не похож на адрес в сети TON." }, 400);
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 300) : "";

    const db = supabase as any;
    const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60_000).toISOString();
    let query = db.from("ton_usdt_chain_events")
      .select("id,amount_units,sender_owner_address,finalized_at,comment")
      .eq("network", config.network)
      .eq("status", "unmatched")
      .is("settlement_user_id", null)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(50);
    if (sender) query = query.eq("sender_owner_address", sender.raw);
    const { data: events, error: eventsError } = await query;
    if (eventsError) return json({ error: eventsError.message }, 500);
    const low = amountUnits - (amountUnits * BigInt(Math.round(AMOUNT_TOLERANCE * 100))) / BigInt(100);
    const candidates = (events ?? []).filter((event: Record<string, any>) => {
      const units = BigInt(String(event.amount_units ?? "0"));
      return units >= low && units <= amountUnits + BigInt(10_000);
    }).slice(0, 5);

    const operatorIds = (process.env.GROWTH_OPERATOR_USER_IDS ?? "").split(",").map((value) => value.trim()).filter((value) => /^[0-9a-f-]{36}$/i.test(value));
    if (operatorIds.length === 0) return json({ error: "Проверка вручную сейчас недоступна. Напишите Нове, мы разберёмся." }, 503);
    const day = new Date().toISOString().slice(0, 10);
    const candidateText = candidates.length
      ? candidates.map((event: Record<string, any>) => `${(Number(event.amount_units) / 1e6).toFixed(6)} USDT · ${String(event.finalized_at ?? "").slice(0, 16)} · ${event.id}`).join("; ")
      : "подходящих нераспознанных переводов не найдено";
    const { error: notifyError } = await db.rpc("create_notification_event_raw", {
      p_event_type: "treasury.deposit_claim",
      p_category: "system",
      p_source_type: "deposit_claim",
      p_source_id: user.id,
      p_title: `Пополнение не дошло: ${amountText} USDT`,
      p_body: `Пользователь ${user.id}${sender ? `, отправитель ${sender.friendly}` : ""}${note ? `, «${note}»` : ""}. Кандидаты: ${candidateText}`.slice(0, 500),
      p_deep_link: "/?operator=1",
      p_recipient_user_ids: operatorIds,
      p_idempotency_key: `deposit-claim:${user.id}:${amountUnits.toString()}:${day}`,
      p_metadata: { userId: user.id, amountUsdt: amountText, sender: sender?.raw ?? null, note, candidateEventIds: candidates.map((event: Record<string, any>) => event.id) },
      p_push: true
    });
    if (notifyError) return json({ error: notifyError.message }, 500);
    return json({ received: true, matches: candidates.length });
  } catch (routeError) {
    return json({ error: routeError instanceof Error ? routeError.message : "Could not send the claim." }, 500);
  }
}
