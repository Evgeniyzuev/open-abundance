import { NextRequest, NextResponse } from "next/server";
import { communityBySlug } from "@/lib/communities";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { getAuthenticatedUser } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";

// Membership in a community is the project application row: "approved" = member, "withdrawn" = left.
export async function GET(request: NextRequest, { params }: { params: { slug: string } }) {
  const community = communityBySlug(params.slug);
  if (!community) return NextResponse.json({ error: "Community not found." }, { status: 404, headers: NO_STORE_HEADERS });
  const { supabase, user } = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ member: false, authenticated: false }, { headers: NO_STORE_HEADERS });
  const { data } = await supabase.from("project_applications").select("status").eq("project_id", community.id).eq("user_id", user.id).maybeSingle();
  return NextResponse.json({ member: data?.status === "approved", authenticated: true }, { headers: NO_STORE_HEADERS });
}

export async function POST(request: NextRequest, { params }: { params: { slug: string } }) {
  const community = communityBySlug(params.slug);
  if (!community) return NextResponse.json({ error: "Community not found." }, { status: 404, headers: NO_STORE_HEADERS });
  const { supabase, user, error } = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error }, { status: 401, headers: NO_STORE_HEADERS });
  const body = await request.json().catch(() => ({})) as { leave?: unknown };
  const leave = body.leave === true;
  const { error: upsertError } = await supabase.from("project_applications").upsert(
    { project_id: community.id, user_id: user.id, status: leave ? "withdrawn" : "approved", updated_at: new Date().toISOString() },
    { onConflict: "project_id,user_id" }
  );
  if (upsertError) return NextResponse.json({ error: upsertError.message }, { status: 500, headers: NO_STORE_HEADERS });
  return NextResponse.json({ member: !leave }, { headers: NO_STORE_HEADERS });
}
