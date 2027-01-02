import { cache } from "react";
import { loadCoreSourceTotals } from "@/lib/coreSourcesServer";
import { parseGrowthPageSetting, summarizeGrowth, type GrowthSummary } from "@/lib/growthPage";
import { personName } from "@/lib/personName";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";

export type PublicGrowthPage = {
  username: string;
  displayName: string;
  avatarUrl: string | null;
  level: number;
  locale: "ru" | "en";
  inviteCode: string | null;
  tasksDone: number;
  wishesDone: number;
  /** Titles of completed wishes the person made public themselves. */
  publicWishes: string[];
  growth: GrowthSummary;
  updatedAt: string;
};

const NICK = /^[a-z0-9_.-]{2,40}$/i;

/** The growth page of a nickname, or null when there is no such member or they have not turned the page on. */
export const loadPublicGrowthPage = cache(async (rawUsername: string): Promise<PublicGrowthPage | null> => {
  const username = rawUsername.replace(/^@/, "").trim().toLowerCase();
  if (!NICK.test(username)) return null;
  const db = createServiceSupabaseClient() as any;
  const { data: profile } = await db
    .from("user_profiles")
    .select("user_id,username,display_name,avatar_url,level,default_locale,created_at")
    .eq("username", username)
    .is("deleted_at", null)
    .maybeSingle();
  if (!profile?.user_id) return null;

  const { data: authData } = await db.auth.admin.getUserById(profile.user_id);
  if (!parseGrowthPageSetting(authData?.user?.user_metadata).public) return null;

  const [sources, accruals, tasks, wishes, publicWishes, invite] = await Promise.all([
    loadCoreSourceTotals(db, profile.user_id),
    db.from("daily_core_accruals").select("accrual_date,core_before,core_after").eq("user_id", profile.user_id).order("accrual_date", { ascending: true }).limit(3000),
    db.from("user_challenges").select("id", { count: "exact", head: true }).eq("user_id", profile.user_id).eq("status", "completed"),
    db.from("wishes").select("id", { count: "exact", head: true }).eq("owner_user_id", profile.user_id).eq("status", "completed").is("deleted_at", null),
    db.from("wishes").select("title").eq("owner_user_id", profile.user_id).eq("status", "completed").eq("visibility", "public").is("deleted_at", null).order("completed_at", { ascending: false }).limit(5),
    db.from("referral_codes").select("code").eq("user_id", profile.user_id).eq("is_active", true).order("created_at", { ascending: false }).limit(1).maybeSingle()
  ]);

  const now = new Date();
  return {
    username: profile.username,
    displayName: personName(profile, profile.username),
    avatarUrl: typeof profile.avatar_url === "string" && /^https:\/\//.test(profile.avatar_url) ? profile.avatar_url : null,
    level: Number(profile.level ?? 0),
    locale: profile.default_locale === "ru" ? "ru" : "en",
    inviteCode: invite.data?.code ?? null,
    tasksDone: tasks.count ?? 0,
    wishesDone: wishes.count ?? 0,
    publicWishes: ((publicWishes.data ?? []) as Array<{ title: string }>).map((row) => row.title).filter(Boolean),
    growth: summarizeGrowth({ balance: sources.balance, totals: sources.totals, accruals: accruals.data ?? [], joinedAt: profile.created_at, now }),
    updatedAt: now.toISOString()
  };
});
