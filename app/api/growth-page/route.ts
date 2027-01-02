import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { GROWTH_PAGE_FIELD, parseGrowthPageSetting } from "@/lib/growthPage";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { createServiceSupabaseClient, getAuthenticatedUser } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

async function username(userId: string): Promise<string | null> {
  const { data } = await (createServiceSupabaseClient() as any).from("user_profiles").select("username").eq("user_id", userId).maybeSingle();
  return data?.username ?? null;
}

/** Whether the signed-in person's growth page (/@nick/growth) is public, and their nickname. */
export async function GET(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (error || !user) return NextResponse.json({ error }, { status: 401, headers: NO_STORE_HEADERS });
  return NextResponse.json({ ...parseGrowthPageSetting(user.user_metadata), username: await username(user.id) }, { headers: NO_STORE_HEADERS });
}

/** Turns the growth page on or off: { public: boolean }. Only the owner can, and only for themselves. */
export async function POST(request: NextRequest) {
  try {
    const { user, error } = await getAuthenticatedUser(request);
    if (error || !user) return NextResponse.json({ error }, { status: 401, headers: NO_STORE_HEADERS });
    const body = (await request.json().catch(() => ({}))) as { public?: unknown };
    const makePublic = body.public === true;
    const nick = await username(user.id);
    if (makePublic && !nick) return NextResponse.json({ error: "nickname_required" }, { status: 400, headers: NO_STORE_HEADERS });
    const admin = createServiceSupabaseClient();
    const { data: current } = await admin.auth.admin.getUserById(user.id);
    const setting = { public: makePublic, at: new Date().toISOString() };
    const { error: updateError } = await admin.auth.admin.updateUserById(user.id, {
      user_metadata: { ...(current?.user?.user_metadata ?? {}), [GROWTH_PAGE_FIELD]: setting }
    });
    if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500, headers: NO_STORE_HEADERS });
    if (nick) {
      revalidatePath(`/g/${nick}`);
      revalidatePath(`/api/og/growth/${nick}`);
    }
    return NextResponse.json({ ...setting, username: nick }, { headers: NO_STORE_HEADERS });
  } catch (routeError) {
    return NextResponse.json({ error: routeError instanceof Error ? routeError.message : "Failed to save." }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
