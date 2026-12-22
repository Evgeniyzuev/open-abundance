import { NextRequest, NextResponse } from "next/server";
import type { FirstMoneyFacts } from "@/lib/firstMoney";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { getAuthenticatedUser } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

type Db = { from: (table: string) => any };

/**
 * GET /api/first-money: progress facts for the route «Первые деньги с ИИ за 14 дней» (lib/firstMoney.ts).
 * Read-only, only the person's own rows, a few small head counts. A failed table reads as "not yet".
 */
export async function GET(request: NextRequest) {
  const { supabase, user, error } = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error }, { status: 401, headers: NO_STORE_HEADERS });
  const db = supabase as unknown as Db;
  const count = async (query: PromiseLike<{ count: number | null; error: unknown }>) => {
    try {
      const { count: value, error: queryError } = await query;
      return !queryError && Number(value ?? 0) > 0;
    } catch {
      return false;
    }
  };
  const head = { count: "exact" as const, head: true };

  const [profile, offer, sample, task, deal, paid, bought, shop, spend] = await Promise.all([
    db.from("user_help_profiles").select("offers").eq("user_id", user.id).maybeSingle().then(
      (result: { data: { offers?: unknown } | null }) => Array.isArray(result.data?.offers) && result.data!.offers.length > 0,
      () => false
    ),
    count(db.from("marketplace_listings").select("id", head).eq("seller_user_id", user.id).in("status", ["active", "reserved", "sold"])),
    count(db.from("feed_posts").select("id", head).eq("author_user_id", user.id).eq("status", "published").is("deleted_at", null)),
    count(db.from("oa_task_runs").select("id", head).eq("user_id", user.id).eq("status", "approved")),
    count(db.from("marketplace_deals").select("id", head).eq("seller_user_id", user.id).eq("status", "completed")),
    count(db.from("marketplace_deals").select("id", head).eq("seller_user_id", user.id).eq("status", "completed").gt("price_amount", 0)),
    count(db.from("marketplace_deals").select("id", head).eq("buyer_user_id", user.id).eq("status", "completed").gt("price_amount", 0)),
    count(db.from("wallet_ledger").select("id", head).eq("user_id", user.id).eq("operation_type", "system_shop_purchase")),
    db.from("user_spend_intents").select("categories").eq("user_id", user.id).maybeSingle().then(
      (result: { data: { categories?: unknown } | null }) => Array.isArray(result.data?.categories) && result.data!.categories.length > 0,
      () => false
    )
  ]);

  const facts: FirstMoneyFacts = { skill: profile, offer, sample, work: task || deal, paid, buy: bought || shop, spend };
  return NextResponse.json({ owner: user.id, facts }, { headers: NO_STORE_HEADERS });
}
