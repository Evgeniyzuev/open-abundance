import { isDemoHero } from "@/lib/demoHeroes";
import { braveProductFor, HERO_PRIVATE_KEY, HERO_PRODUCT_FIELD } from "@/lib/heroProducts";
import { PRODUCT_ACCESS_STATUSES } from "@/lib/oaProducts";
import { isQaUser } from "@/lib/qaAccounts";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";

/**
 * Who may run «Смелые 20 минут» with a mentor: a buyer of the mentor's brave-session offer (a listing made for them after the
 * free review, deal accepted, delivered or completed), the test and demo accounts. A lookup failure fails closed.
 */
export async function braveAccess(userId: string, mentor: "mark" | "alina"): Promise<boolean> {
  if (isQaUser(userId) || isDemoHero(userId)) return true;
  const product = braveProductFor(mentor);
  const db = createServiceSupabaseClient() as any;
  const { data: listings } = await db
    .from("marketplace_listings")
    .select("id")
    .eq("seller_user_id", product.sellerUserId)
    .eq(`metadata->>${HERO_PRODUCT_FIELD}`, product.key)
    .eq(`metadata->>${HERO_PRIVATE_KEY}`, userId)
    .limit(20);
  const ids = ((listings ?? []) as Array<{ id: string }>).map((row) => row.id);
  if (!ids.length) return false;
  const { count } = await db
    .from("marketplace_deals")
    .select("id", { count: "exact", head: true })
    .eq("buyer_user_id", userId)
    .in("listing_id", ids)
    .in("status", [...PRODUCT_ACCESS_STATUSES]);
  return Number(count ?? 0) > 0;
}
