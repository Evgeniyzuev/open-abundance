import { NextRequest, NextResponse } from "next/server";
import { isDemoHero } from "@/lib/demoHeroes";
import { braveAccess } from "@/lib/heroAccess";
import { braveProductFor, HERO_PRIVATE_KEY, HERO_PRODUCT_FIELD, offerPriceFor } from "@/lib/heroProducts";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { buildTerms, hashTerms } from "@/lib/marketplaceTerms";
import { isMentorKey } from "@/lib/mentors";
import { createServiceSupabaseClient, getAuthenticatedUser } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

/**
 * POST /api/mentors/offer { mentor }: the offer a mentor makes at the end of the free review (docs/mentors/SERVICE_FUNNEL.md).
 * It is a Market listing of the hero's demo account made for this person only (metadata.private_for): not in the Market
 * lists, not public, opened by link (/offer/<id>) and bought by this person only. One open offer per person and mentor.
 */
export async function POST(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error }, { status: 401, headers: NO_STORE_HEADERS });
  const body = await request.json().catch(() => ({})) as { mentor?: unknown };
  if (!isMentorKey(body.mentor) || isDemoHero(user.id)) return NextResponse.json({ error: "Not available." }, { status: 400, headers: NO_STORE_HEADERS });
  const product = braveProductFor(body.mentor);

  if (await braveAccess(user.id, body.mentor).catch(() => false)) return NextResponse.json({ purchased: true }, { headers: NO_STORE_HEADERS });

  const db = createServiceSupabaseClient() as any;
  const { data: existing, error: existingError } = await db
    .from("marketplace_listings")
    .select("id,price_amount")
    .eq("seller_user_id", product.sellerUserId)
    .eq(`metadata->>${HERO_PRODUCT_FIELD}`, product.key)
    .eq(`metadata->>${HERO_PRIVATE_KEY}`, user.id)
    .in("status", ["draft", "active", "reserved"])
    .limit(1);
  if (existingError) return NextResponse.json({ error: "Could not prepare the offer." }, { status: 500, headers: NO_STORE_HEADERS });
  if (existing?.length) return NextResponse.json({ listingId: existing[0].id, price: Number(existing[0].price_amount) }, { headers: NO_STORE_HEADERS });

  const price = offerPriceFor(user.id, body.mentor);
  const terms = buildTerms({ artifact: null, description: product.description, priceAmount: price, title: product.title, listingKind: "service", fulfillmentDays: product.fulfillmentDays, category: product.category });
  const { data: listing, error: insertError } = await db
    .from("marketplace_listings")
    .insert({
      artifact_id: null,
      currency_code: "$",
      description: product.description,
      image_url: `/feed/mentors/${product.mentor === "mark" ? "mark-sokolov" : "alina-agitova"}-avatar.jpg`,
      listing_kind: "service",
      category: product.category,
      fulfillment_days: product.fulfillmentDays,
      price_amount: price,
      seller_user_id: product.sellerUserId,
      status: "active",
      terms_hash: hashTerms(terms),
      terms_json: terms,
      terms_version: 1,
      title: product.title,
      metadata: { [HERO_PRODUCT_FIELD]: product.key, [HERO_PRIVATE_KEY]: user.id }
    })
    .select("id")
    .single();
  if (insertError) return NextResponse.json({ error: "Could not prepare the offer." }, { status: 500, headers: NO_STORE_HEADERS });
  return NextResponse.json({ listingId: listing.id, price }, { status: 201, headers: NO_STORE_HEADERS });
}
