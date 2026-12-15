/**
 * "Разберу лично твою ситуацию": a conversation with an AI mentor (lib/mentors.ts; Alina Agitova, Mark Sokolov).
 * Role "alina" in a message means the mentor, whichever one it is (kept so saved conversations still load).
 *
 * The mentor asks one question at a time and walks the person through seven stages: where they are now, what they really
 * want, what has already worked for them, the contradiction in plain words, a composite story of someone who solved it, a first ten-minute step with a week plan, and saying goodbye until tomorrow.
 * A guest gets her greeting and first question without AI; the AI answers only after sign-in, so a guest costs nothing.
 * Pure and standalone (no imports) so tests and the route can share it.
 */

export const ALINA_STAGES = ["now", "wish", "strengths", "contradiction", "story", "ready", "doing", "anchor", "plan", "done"] as const;
export type AlinaStage = (typeof ALINA_STAGES)[number];

export type AlinaMessage = { role: "alina" | "person"; text: string };

export type AlinaReply = {
  text: string;
  stage: AlinaStage;
  /** A short wish title once the person has named what they want; the page offers to save it. */
  wish: string | null;
  /** The first small step, once agreed. */
  step: string | null;
  /** The contradiction the mentor named between the wish and the daily actions (free review). */
  contradiction: string | null;
  /** «Смелые 20 минут»: the fact-based line «кто я, судя по фактам» the mentor and the person agreed on. */
  anchor: string | null;
};

export const ALINA_MAX_MESSAGE = 600;
export const ALINA_MAX_REPLY = 700;
/** Messages sent to the AI: the opening plus the recent turns are enough to keep the thread. */
export const ALINA_HISTORY_LIMIT = 24;
export const ALINA_DAY_LIMIT = 40;
export const ALINA_MONTH_LIMIT = 400;
/** Set while a guest signs in from a mentor chat: the mentor's page path to come back to ("1" from older builds = /alina). */
export const ALINA_RETURN_KEY = "oa.alina.returnAfterSignIn";

type Text = { ru: string; en: string };

/** The mentor's first messages (lib/mentors.ts opening). */
export function openingMessages(opening: Text[], locale: "ru" | "en"): AlinaMessage[] {
  return opening.map((line) => ({ role: "alina", text: line[locale] }));
}

export function cleanAlinaText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\s+\n/g, "\n").trim().slice(0, max);
}

/** Keeps only well-formed turns, trimmed, the last ALINA_HISTORY_LIMIT of them. */
export function normalizeAlinaHistory(value: unknown): AlinaMessage[] {
  if (!Array.isArray(value)) return [];
  const rows = value
    .map((item) => {
      const role = (item as { role?: unknown })?.role;
      const text = cleanAlinaText((item as { text?: unknown })?.text, role === "alina" ? ALINA_MAX_REPLY : ALINA_MAX_MESSAGE);
      return (role === "alina" || role === "person") && text ? { role, text } as AlinaMessage : null;
    })
    .filter((item): item is AlinaMessage => item !== null);
  return rows.slice(-ALINA_HISTORY_LIMIT);
}

export function isAlinaStage(value: unknown): value is AlinaStage {
  return typeof value === "string" && (ALINA_STAGES as readonly string[]).includes(value);
}

export function normalizeAlinaReply(value: unknown): AlinaReply | null {
  const raw = value as { text?: unknown; stage?: unknown; wish?: unknown; step?: unknown; contradiction?: unknown; anchor?: unknown } | null;
  const text = cleanAlinaText(raw?.text, ALINA_MAX_REPLY);
  if (!text) return null;
  const wish = cleanAlinaText(raw?.wish, 120) || null;
  const step = cleanAlinaText(raw?.step, 200) || null;
  const contradiction = cleanAlinaText(raw?.contradiction, 240) || null;
  const anchor = cleanAlinaText(raw?.anchor, 240) || null;
  return { text, stage: isAlinaStage(raw?.stage) ? raw.stage : "now", wish, step, contradiction, anchor };
}

/** How many times the person has written; the guest gets one answer before signing in. */
export function personTurns(messages: AlinaMessage[]): number {
  return messages.filter((message) => message.role === "person").length;
}

/** Two conversations with a mentor: the free review of a situation and the one-session product «Смелые 20 минут» (docs/mentors/SERVICE_FUNNEL.md). */
export type AlinaFlow = "review" | "brave";

export function isAlinaFlow(value: unknown): value is AlinaFlow {
  return value === "brave" || value === "review";
}

/** The mentor's first message of «Смелые 20 минут» (the mentor's name is put in by the page). */
export function braveOpening(name: string, locale: "ru" | "en"): AlinaMessage[] {
  return locale === "ru"
    ? [
        { role: "alina", text: `Привет, это ${name}. Я ИИ-наставник, и сейчас у нас двадцать минут, чтобы ты сделал(а) то, на что давно не решался(лась). Без долгих разговоров.` },
        { role: "alina", text: "Начнём с главного: чего тебе хочется почувствовать или сделать? Ответь одним предложением, как есть." }
      ]
    : [
        { role: "alina", text: `Hi, it's ${name}. I'm an AI mentor, and we have twenty minutes for you to do something you've put off for a long time. No long talks.` },
        { role: "alina", text: "Let's start with the main thing: what do you want to feel or do? One sentence, as it is." }
      ];
}

/** Rules appended to the task for «Смелые 20 минут»; the mentor's own voice comes from its capability text. */
export const BRAVE_FLOW_RULES = `This conversation is the one-session product «Смелые 20 минут»: a short, lively session that ends with the person having DONE one brave thing today. Stages, report the current one in "stage":
- "wish": what they want to feel or do; ask for one picture of their ideal day in one sentence, do not interview.
- "ready": find the bravest action they are ready to do TODAY (speak aloud for 60 seconds, sing for 20 seconds, send a hard message, take the first step toward a dream). Shrink it until it can be done right now; say plainly, once, how an excuse differs from a real obstacle, on their side and without guilt. Put the agreed action into "step".
- "doing": they do it here and now, in the chat: they record a voice note for themselves, write the message text, or take the first step, and tell you. Support each piece in one or two short sentences; never ask them to upload anything. Stay in this stage until they say it is done.
- "anchor": name three facts from their own words that show they can see things through, and offer one line «кто я, судя по фактам» built only on those facts; put the line into "anchor". Never flatter and never use labels like winner or loser.
- "done": warm short goodbye; say you will ask this evening how it went, and invite them to tell their result.
Keep every message to one to four short sentences and at most one question. Never promise results, income or changes in life; this is a small real action, not therapy, and if the person writes about a crisis, health, violence or self-harm, stop the session, answer with care and point to human help. Do not mention any paid product or price.`;
