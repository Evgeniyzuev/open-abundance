import { isDemoHero } from "@/lib/demoHeroes";
import { braveProductFor, HERO_PRODUCT_FIELD } from "@/lib/heroProducts";
import { PRODUCT_ACCESS_STATUSES } from "@/lib/oaProducts";
import { isQaUser } from "@/lib/qaAccounts";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";

export type BraveAccess = { allowed: boolean; listingId: string | null; price: number };

/**
 * Who may run «Смелые 20 минут» with a mentor: a buyer of the mentor's brave-session listing (deal accepted, delivered or
 * completed), the test and demo accounts. Everyone else gets the listing to buy. A lookup failure fails closed.
 */
export async function braveAccess(userId: string, mentor: "mark" | "alina"): Promise<BraveAccess> {
  const product = braveProductFor(mentor);
  if (isQaUser(userId) || isDemoHero(userId)) return { allowed: true, listingId: null, price: product.price };
  const db = createServiceSupabaseClient() as any;
  const { data: listings } = await db
    .from("marketplace_listings")
    .select("id,status,price_amount")
    .eq("seller_user_id", product.sellerUserId)
    .eq(`metadata->>${HERO_PRODUCT_FIELD}`, product.key)
    .limit(20);
  const rows = (listings ?? []) as Array<{ id: string; status: string; price_amount: number }>;
  const open = rows.find((row) => row.status === "active") ?? rows[0] ?? null;
  const price = open ? Number(open.price_amount) : product.price;
  if (!rows.length) return { allowed: false, listingId: null, price };
  const { count } = await db
    .from("marketplace_deals")
    .select("id", { count: "exact", head: true })
    .eq("buyer_user_id", userId)
    .in("listing_id", rows.map((row) => row.id))
    .in("status", [...PRODUCT_ACCESS_STATUSES]);
  return { allowed: Number(count ?? 0) > 0, listingId: open?.id ?? null, price };
}
