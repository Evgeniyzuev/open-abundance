import { NextRequest, NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { getAuthenticatedUser } from "@/lib/serverSupabase";
import { normalizeProfileVisibility } from "@/lib/socialProfile";
import {
  MAX_SOCIAL_ACCOUNTS,
  SOCIAL_LINK_PREFIX,
  parseSocialHandle,
  platformOfLinkType,
  socialLinkType,
  socialPlatform,
  socialProfileUrl,
  type SocialPlatform
} from "@/lib/socialAccounts";
import { checkSocialProof, socialProofCode } from "@/lib/socialAccountsServer";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

/**
 * The person's own accounts in other networks (lib/socialAccounts.ts).
 * GET → accounts with their proof codes; PUT { accounts: [{ platform, handle, visibility }] } saves the list;
 * POST { platform, proofLink? } reads the proof code on the network and marks the account as the person's own.
 */

type LinkRow = {
  id: string;
  link_type: string;
  label: string | null;
  url: string;
  visibility: string;
  sort_order: number;
  verified_at?: string | null;
  verified_proof_url?: string | null;
};

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

function handleOf(row: LinkRow): string {
  return (row.label ?? "").replace(/^@/, "");
}

function present(row: LinkRow, userId: string, secret: string) {
  const platform = platformOfLinkType(row.link_type)!;
  const handle = handleOf(row);
  return {
    platform,
    handle,
    url: row.url,
    visibility: row.visibility,
    verifiedAt: row.verified_at ?? null,
    proofUrl: row.verified_proof_url ?? null,
    proof: socialPlatform(platform)?.proof ?? null,
    code: socialProofCode(secret, userId, platform, handle)
  };
}

async function loadRows(db: any, userId: string): Promise<LinkRow[]> {
  const { data, error } = await db
    .from("user_profile_links")
    .select("*")
    .eq("user_id", userId)
    .like("link_type", `${SOCIAL_LINK_PREFIX}%`)
    .order("sort_order", { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as LinkRow[]).filter((row) => platformOfLinkType(row.link_type));
}

export async function GET(request: NextRequest) {
  const { supabase, user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return json({ error: "Not configured." }, 500);
  try {
    const rows = await loadRows(supabase, user.id);
    return json({ accounts: rows.map((row) => present(row, user.id, secret)) });
  } catch (loadError) {
    return json({ error: loadError instanceof Error ? loadError.message : "Failed to load accounts." }, 500);
  }
}

export async function PUT(request: NextRequest) {
  const { supabase, user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return json({ error: "Not configured." }, 500);
  const db = supabase as any;
  const body = (await request.json().catch(() => null)) as { accounts?: unknown } | null;
  const drafts = Array.isArray(body?.accounts) ? body.accounts.slice(0, MAX_SOCIAL_ACCOUNTS * 2) : [];

  const wanted = new Map<SocialPlatform, { handle: string; visibility: string }>();
  const invalid: string[] = [];
  for (const draft of drafts) {
    if (!draft || typeof draft !== "object") continue;
    const { platform, handle, visibility } = draft as Record<string, unknown>;
    const rule = socialPlatform(platform);
    if (!rule || typeof handle !== "string" || !handle.trim()) continue;
    const parsed = parseSocialHandle(rule.key, handle);
    if (!parsed) {
      invalid.push(rule.key);
      continue;
    }
    wanted.set(rule.key, { handle: parsed, visibility: normalizeProfileVisibility(visibility, "public") });
  }
  if (invalid.length) return json({ error: "invalid_handle", platforms: invalid }, 400);

  try {
    const rows = await loadRows(db, user.id);
    const now = new Date().toISOString();
    const existing = new Map(rows.map((row) => [platformOfLinkType(row.link_type)!, row]));

    const removed = rows.filter((row) => !wanted.has(platformOfLinkType(row.link_type)!)).map((row) => row.id);
    if (removed.length) {
      const { error: deleteError } = await db.from("user_profile_links").delete().in("id", removed).eq("user_id", user.id);
      if (deleteError) throw new Error(deleteError.message);
    }

    let order = 100;
    for (const [platform, { handle, visibility }] of wanted) {
      order += 1;
      const url = socialProfileUrl(platform, handle);
      const row = existing.get(platform);
      if (row) {
        const changed = handleOf(row).toLowerCase() !== handle.toLowerCase();
        const patch: Record<string, unknown> = { label: `@${handle}`, url, visibility, sort_order: order, updated_at: now };
        // A new handle is a different account: the old proof no longer counts.
        if (changed && "verified_at" in row) Object.assign(patch, { verified_at: null, verified_proof_url: null });
        const { error: updateError } = await db.from("user_profile_links").update(patch).eq("id", row.id).eq("user_id", user.id);
        if (updateError) throw new Error(updateError.message);
      } else {
        const { error: insertError } = await db.from("user_profile_links").insert({
          user_id: user.id,
          link_type: socialLinkType(platform),
          label: `@${handle}`,
          url,
          visibility,
          sort_order: order
        });
        if (insertError) throw new Error(insertError.message);
      }
    }

    const saved = await loadRows(db, user.id);
    return json({ accounts: saved.map((row) => present(row, user.id, secret)) });
  } catch (saveError) {
    return json({ error: saveError instanceof Error ? saveError.message : "Failed to save accounts." }, 500);
  }
}

export async function POST(request: NextRequest) {
  const { supabase, user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return json({ error: "Not configured." }, 500);
  const db = supabase as any;
  const body = (await request.json().catch(() => null)) as { platform?: unknown; proofLink?: unknown } | null;
  const rule = socialPlatform(body?.platform);
  if (!rule) return json({ error: "unknown_platform" }, 400);

  try {
    const row = (await loadRows(db, user.id)).find((item) => platformOfLinkType(item.link_type) === rule.key);
    if (!row) return json({ error: "not_saved" }, 404);
    // Until the migration that adds the mark is applied, the rows have no such column.
    if (!("verified_at" in row)) return json({ ok: false, reason: "not_ready" }, 503);
    const handle = handleOf(row);
    const code = socialProofCode(secret, user.id, rule.key, handle);
    const result = await checkSocialProof(rule.key, handle, code, body?.proofLink);
    if (!result.ok) return json({ ok: false, reason: result.reason, code });

    const now = new Date().toISOString();
    const { error: updateError } = await db
      .from("user_profile_links")
      .update({ verified_at: now, verified_proof_url: result.proofUrl, updated_at: now })
      .eq("id", row.id)
      .eq("user_id", user.id);
    if (updateError) throw new Error(updateError.message);
    return json({ ok: true, verifiedAt: now, proofUrl: result.proofUrl });
  } catch (verifyError) {
    return json({ error: verifyError instanceof Error ? verifyError.message : "Failed to check the account." }, 500);
  }
}
