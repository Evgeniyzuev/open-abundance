import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { isGrowthOperator } from "@/lib/growthOperator";
import { getAuthenticatedUser } from "@/lib/serverSupabase";

/**
 * Who may act as the executor of content orders: a worker with CONTENT_WORKER_TOKEN (narrow: only the order queue),
 * Claude with CLAUDE_ACTIONS_TOKEN, or a signed-in growth operator (the operator screen /made/queue).
 * Tokens shorter than 32 characters are ignored.
 */
export async function authorizeOrderWorker(request: NextRequest): Promise<{ ok: true; by: "worker" | "claude" | "operator" } | { ok: false; status: number; error: string }> {
  const provided = request.headers.get("x-worker-token")?.trim() || request.headers.get("x-claude-actions-token")?.trim() || "";
  if (provided) {
    if (matches(provided, process.env.CONTENT_WORKER_TOKEN)) return { ok: true, by: "worker" };
    if (matches(provided, process.env.CLAUDE_ACTIONS_TOKEN)) return { ok: true, by: "claude" };
    return { ok: false, status: 401, error: "Unauthorized." };
  }
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return { ok: false, status: 401, error: error ?? "Unauthorized." };
  if (!isGrowthOperator(user.id)) return { ok: false, status: 404, error: "Not found." };
  return { ok: true, by: "operator" };
}

function matches(provided: string, expected: string | undefined): boolean {
  const value = expected?.trim();
  if (!value || value.length < 32) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(value);
  return a.length === b.length && timingSafeEqual(a, b);
}
