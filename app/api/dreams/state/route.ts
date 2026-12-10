import { NextRequest, NextResponse } from "next/server";
import { dreamLevel } from "@/lib/dreamFeed";
import { DREAM_ROUND_PROOF, DREAM_ROUNDS, type DreamState } from "@/lib/dreamRounds";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { FIRST_STEP_LOGIC } from "@/lib/questPath";
import { getAuthenticatedUser } from "@/lib/serverSupabase";
import { wishLevelForPrice } from "@/lib/wishPrice";

export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;
const isRecord = (value: unknown): value is Row => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** «Карта желаний»: which rounds are done, what the feed already showed, and the person's wishes for the map. */
export async function GET(request: NextRequest) {
  const { supabase, user, error } = await getAuthenticatedUser(request);
  if (error || !user) return NextResponse.json({ error: error ?? "Sign in." }, { status: 401, headers: NO_STORE_HEADERS });

  const logics = [FIRST_STEP_LOGIC, ...DREAM_ROUNDS.map((item) => item.logic)];
  const [challengesResult, wishesResult, coreResult] = await Promise.all([
    supabase.from("challenges").select("id,verification_logic").in("verification_logic", logics).eq("is_active", true),
    supabase.from("wishes").select("id,title,category,target_amount,target_currency,difficulty_level,image_url,status").eq("owner_user_id", user.id).is("deleted_at", null).order("created_at", { ascending: true }).limit(120),
    supabase.from("core_accounts").select("level,balance").eq("user_id", user.id).maybeSingle()
  ]);
  if (challengesResult.error || wishesResult.error) return NextResponse.json({ error: "Could not load the wish map." }, { status: 500, headers: NO_STORE_HEADERS });

  const challenges = challengesResult.data ?? [];
  const ids = challenges.map((item) => item.id);
  const progress = ids.length
    ? await supabase.from("user_challenges").select("challenge_id,status,verification_data").eq("user_id", user.id).in("challenge_id", ids)
    : { data: [], error: null };
  if (progress.error) return NextResponse.json({ error: "Could not load the wish map." }, { status: 500, headers: NO_STORE_HEADERS });

  const state: DreamState = { doneAt: {}, completed: {}, challengeIds: {}, seen: [], obstacle: null, wishes: [], level: Number(coreResult.data?.level ?? 0), core: Number(coreResult.data?.balance ?? 0) };
  const seen = new Set<string>();
  for (const challenge of challenges) {
    const round = challenge.verification_logic === FIRST_STEP_LOGIC ? 1 : DREAM_ROUNDS.find((item) => item.logic === challenge.verification_logic)?.round;
    if (!round) continue;
    state.challengeIds[String(round)] = challenge.id;
    const row = (progress.data ?? []).find((item) => item.challenge_id === challenge.id);
    const data = isRecord(row?.verification_data) ? row.verification_data : {};
    const proof = round === 1 ? "motive_chosen" : DREAM_ROUND_PROOF;
    const at = typeof data[`${proof}_at`] === "string" ? (data[`${proof}_at`] as string) : null;
    state.doneAt[String(round)] = data[proof] === true ? at ?? new Date(0).toISOString() : row?.status === "completed" ? new Date(0).toISOString() : null;
    state.completed[String(round)] = row?.status === "completed";
    if (Array.isArray(data.dream_seen)) for (const id of data.dream_seen) if (typeof id === "string") seen.add(id);
    if (typeof data.dream_obstacle === "string") state.obstacle = data.dream_obstacle;
  }
  state.seen = [...seen];
  state.wishes = (wishesResult.data ?? []).filter((wish) => wish.status !== "archived").map((wish) => {
    const price = wish.target_currency === "USD" || !wish.target_currency ? Number(wish.target_amount) || null : null;
    // Same level the feed shows (installment from Core income); wishes without a price keep their own level.
    const level = price ? dreamLevel(price) : Number(wish.difficulty_level ?? 0) || (price ? wishLevelForPrice(price) : 0);
    return { id: wish.id, title: wish.title ?? "", category: wish.category ?? null, price, level, imageUrl: wish.image_url ?? null };
  });
  return NextResponse.json(state, { headers: NO_STORE_HEADERS });
}
