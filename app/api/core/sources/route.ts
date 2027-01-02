import { NextRequest, NextResponse } from "next/server";
import { summarizeCoreSources } from "@/lib/coreSources";
import { loadCoreSourceTotals } from "@/lib/coreSourcesServer";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { getAuthenticatedUser } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

// Where the signed-in person's Core came from: top-ups, purchases (Garden, shop), % income kept in Core, rewards for actions.
// Same sources as /api/core/history, summed over all time. Read only.
export async function GET(request: NextRequest) {
  try {
    const { supabase, user, error } = await getAuthenticatedUser(request);
    if (error || !user) return NextResponse.json({ error }, { status: 401, headers: NO_STORE_HEADERS });
    const { balance, totals } = await loadCoreSourceTotals(supabase as any, user.id);
    return NextResponse.json(
      summarizeCoreSources(balance, totals),
      { headers: NO_STORE_HEADERS }
    );
  } catch (routeError) {
    return NextResponse.json(
      { error: routeError instanceof Error ? routeError.message : "Failed to load Core sources." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
