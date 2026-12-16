const day = 86400000;
export const PILOT_START = Date.parse("2026-12-16T17:21:28Z");

// Stable assignment by one random UUID bit. No cookies and no dependence on referral channel.
export function mentorGroup(id: string, registered: string) {
  return Date.parse(registered) >= PILOT_START && /^[\da-f]{8}-/i.test(id) && parseInt(id[0], 16) < 8;
}

export function dayTwo(registered: number, opens: Iterable<string>, now: number, since: number) {
  if (!Number.isFinite(registered) || registered < since || registered + 2 * day > now) return null;
  for (const time of opens) {
    const elapsed = Date.parse(time) - registered;
    if (elapsed >= day && elapsed < 2 * day) return true;
  }
  return false;
}

export type Choice = "wallet" | "wish" | "skip";
export type Guidance = {
  revision: string;
  interest: Choice;
  target_kind: "wish" | "task" | null;
  target_id: string | null;
  due_at: string | null;
  outcome: "done" | "smaller" | null;
};
const cleared = { target_kind: null, target_id: null, due_at: null, outcome: null };
export function guidanceChange(row: Guidance | null, action: Record<string, unknown>, now: number) {
  if (action.type === "forget" && row) return { remove: true } as const;
  if (
    action.type === "choose" &&
    !row &&
    typeof action.choice === "string" &&
    ["wallet", "wish", "skip"].includes(action.choice)
  )
    return { ...cleared, interest: action.choice as Choice };
  if (!row || row.interest === "skip") return null;
  if (action.type === "clear") return cleared;
  if (
    action.type === "answer" &&
    row.due_at &&
    Date.parse(row.due_at) <= now &&
    (action.answer === "done" || action.answer === "smaller")
  )
    return { due_at: null, outcome: action.answer };
  if (
    action.type === "ask" &&
    (row.interest === "wish" ? action.kind === "wish" : action.kind === "task") &&
    !row.due_at &&
    (action.kind === "wish" || action.kind === "task") &&
    typeof action.id === "string" &&
    /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(action.id) &&
    typeof action.due === "number" &&
    Number.isSafeInteger(action.due) &&
    action.due > now &&
    action.due <= now + 26 * 3600000
  )
    return {
      target_kind: action.kind,
      target_id: action.id,
      due_at: new Date(action.due).toISOString(),
      outcome: null
    };
  return null;
}
