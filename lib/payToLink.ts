// A person's permanent payment link: /pay/@nickname, optionally with ?amount=5&note=...
// A streamer puts it (or its QR) on their page, a shop prints it at the till. Whoever opens it
// signs in, tops up if needed and sends a fee-free Wallet transfer; the intent survives sign-in
// and the top-up, so the person comes back to the started transfer.
// Pure helpers plus small storage wrappers (no imports, tested by scripts/verify-pay-to-link.mjs).

export const PAY_TO_NOTE_MAX = 140;
export const PAY_TO_MAX_AMOUNT = 100_000;
export const PENDING_PAY_TO_KEY = "oa-pending-payto";
/** How long an unfinished transfer is remembered: long enough for a crypto or P2P top-up. */
export const PENDING_PAY_TO_TTL_MS = 24 * 60 * 60_000;

const NICKNAME = /^[a-z][a-z0-9]{4,23}$/;

export type PendingPayTo = {
  nickname: string;
  amount: string | null;
  note: string | null;
  /** Set when the payer went to top up: the transfer reopens once the balance covers the amount. */
  awaitingTopup: boolean;
  savedAt: number;
};

export function cleanPayToNickname(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const nick = value.trim().replace(/^@+/, "").toLowerCase();
  return NICKNAME.test(nick) ? nick : null;
}

/** An amount as typed in a link or form: digits with up to 2 decimals, above 0, below the cap. */
export function cleanPayToAmount(value: unknown): string | null {
  const text = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim().replace(",", ".") : "";
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(text)) return null;
  const amount = Number(text);
  return amount > 0 && amount <= PAY_TO_MAX_AMOUNT ? String(amount) : null;
}

export function cleanPayToNote(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, PAY_TO_NOTE_MAX);
  return text || null;
}

/** /pay/@nick?amount=5&note=... (relative when origin is empty). */
export function payToLink(origin: string, nickname: string, amount?: string | null, note?: string | null): string {
  const params = new URLSearchParams();
  const cleanAmount = cleanPayToAmount(amount);
  const cleanNote = cleanPayToNote(note);
  if (cleanAmount) params.set("amount", cleanAmount);
  if (cleanNote) params.set("note", cleanNote);
  const query = params.toString();
  return `${origin.replace(/\/+$/, "")}/pay/@${nickname}${query ? `?${query}` : ""}`;
}

/** Reads payto/amount/note from an app address (/?payto=nick&amount=5&note=...). */
export function payToFromSearch(search: string, now: number): PendingPayTo | null {
  const params = new URLSearchParams(search);
  const nickname = cleanPayToNickname(params.get("payto"));
  if (!nickname) return null;
  return {
    nickname,
    amount: cleanPayToAmount(params.get("amount")),
    note: cleanPayToNote(params.get("note")),
    awaitingTopup: false,
    savedAt: now
  };
}

export function parsePendingPayTo(raw: string | null, now: number): PendingPayTo | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<PendingPayTo>;
    const nickname = cleanPayToNickname(value.nickname);
    const savedAt = typeof value.savedAt === "number" ? value.savedAt : 0;
    if (!nickname || now - savedAt > PENDING_PAY_TO_TTL_MS || savedAt > now + 60_000) return null;
    return {
      nickname,
      amount: cleanPayToAmount(value.amount),
      note: cleanPayToNote(value.note),
      awaitingTopup: value.awaitingTopup === true,
      savedAt
    };
  } catch {
    // An old format (a bare nickname) still works.
    const nickname = cleanPayToNickname(raw);
    return nickname ? { nickname, amount: null, note: null, awaitingTopup: false, savedAt: now } : null;
  }
}

/** True when the pending transfer should open now. */
export function shouldOpenPendingPayTo(pending: PendingPayTo, balance: number): boolean {
  if (!pending.awaitingTopup) return true;
  const amount = Number(pending.amount ?? "0");
  return amount > 0 ? balance + 1e-9 >= amount : balance > 0;
}

// Storage wrappers: localStorage, because Telegram or email sign-in can come back in a new tab.

export function readPendingPayTo(): PendingPayTo | null {
  try {
    return parsePendingPayTo(window.localStorage.getItem(PENDING_PAY_TO_KEY), Date.now());
  } catch {
    return null;
  }
}

export function savePendingPayTo(pending: Omit<PendingPayTo, "savedAt">): void {
  try {
    window.localStorage.setItem(PENDING_PAY_TO_KEY, JSON.stringify({ ...pending, savedAt: Date.now() }));
  } catch {
    // Without storage the link still works while the address keeps the query.
  }
}

/** A payment link is being followed: the app should not jump to the quests after sign-in. */
const PAY_FLOW_KEY = "oa-payto-flow";
const PAY_FLOW_TTL_MS = 30 * 60_000;

export function markPayFlow(): void {
  try {
    window.localStorage.setItem(PAY_FLOW_KEY, String(Date.now()));
  } catch {
    // The quests may then open first; the transfer still waits in the Wallet.
  }
}

export function isPayFlowActive(): boolean {
  try {
    const at = Number(window.localStorage.getItem(PAY_FLOW_KEY) ?? "0");
    return at > 0 && Date.now() - at < PAY_FLOW_TTL_MS;
  } catch {
    return false;
  }
}

export function clearPendingPayTo(): void {
  try {
    window.localStorage.removeItem(PENDING_PAY_TO_KEY);
    window.sessionStorage.removeItem(PENDING_PAY_TO_KEY);
  } catch {
    // Nothing to clear.
  }
}
