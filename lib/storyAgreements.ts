import { whyStory } from "./whyStories.ts";

export type Agreement = {
  story_key: string;
  revision: string;
  status: "pending" | "done" | "not_yet";
  due_at: string;
  smaller: boolean;
};

export function nextAgreement(previous: Agreement | null, action: unknown, key: string, due: unknown, now: number) {
  if (!whyStory(key) || (previous && previous.story_key !== key)) return null;
  if (action === "forget" && previous) return { remove: true } as const;
  if (action === "schedule") {
    if (
      previous?.status === "pending" ||
      typeof due !== "number" ||
      !Number.isSafeInteger(due) ||
      due <= now ||
      due > now + 26 * 3600000
    )
      return null;
    return {
      status: "pending",
      due_at: new Date(due).toISOString(),
      smaller: previous?.status === "not_yet"
    } as const;
  }
  if (
    (action === "done" || action === "not_yet") &&
    previous?.status === "pending" &&
    Date.parse(previous.due_at) <= now
  )
    return { status: action } as const;
  return null;
}
