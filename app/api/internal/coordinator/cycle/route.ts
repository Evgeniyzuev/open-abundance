import { NextRequest, NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { runProjectCycle } from "@/lib/projectCycle";
import { projectStore } from "@/lib/projectStore";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";

export const maxDuration = 60;
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: secret ? 401 : 503, headers: NO_STORE_HEADERS });
  }
  if (process.env.PROJECT_CYCLE_ENABLED === "0")
    return NextResponse.json({ paused: true }, { headers: NO_STORE_HEADERS });
  try {
    const result = await runProjectCycle(projectStore(createServiceSupabaseClient()));
    console.info("project-cycle", { evaluated: result.evaluated, proposed: result.proposed });
    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ error: "Project cycle failed" }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
