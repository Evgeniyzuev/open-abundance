// Google sign-in straight from our own domain: Google's consent screen shows
// this site instead of «…supabase.co». We ask Google for an id_token on
// /auth/callback and hand it to Supabase (signInWithIdToken). Supabase finds
// the user by the Google account id, so existing accounts open as before.
//
// Off unless NEXT_PUBLIC_GOOGLE_CLIENT_ID is set (the OAuth client already
// used by Supabase, with this site's /auth/callback in its redirect URIs).
// Rolling back = removing that env var. Telegram Mini App and in-app
// browsers keep the old flow.

export const GOOGLE_DIRECT_STATE_PREFIX = "gid.";
const NONCE_KEY = "oa.googleDirect.nonce";
const STATE_KEY = "oa.googleDirect.state";
const DISABLED_KEY = "oa.googleDirect.off";

export function googleDirectClientId(): string | null {
  const value = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  return value ? value : null;
}

export function isEmbeddedBrowser(userAgent: string, hasTelegramWebApp: boolean): boolean {
  if (hasTelegramWebApp) return true;
  return /Telegram|FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|VKClient|; wv\)|TikTok|musical_ly|Bytedance/i.test(userAgent);
}

export function canUseGoogleDirect(): boolean {
  if (typeof window === "undefined") return false;
  if (!googleDirectClientId()) return false;
  try {
    if (window.localStorage.getItem(DISABLED_KEY) === "1") return false;
  } catch {
    // storage blocked: nonce can't be kept either
    return false;
  }
  const telegram = (window as unknown as { Telegram?: { WebApp?: { initData?: string } } }).Telegram;
  return !isEmbeddedBrowser(window.navigator.userAgent, Boolean(telegram?.WebApp?.initData));
}

/** After a failure on this device, go back to the old flow here. */
export function disableGoogleDirectOnThisDevice(): void {
  try {
    window.localStorage.setItem(DISABLED_KEY, "1");
  } catch {
    // ignore
  }
}

function randomToken(bytes = 24): string {
  const data = new Uint8Array(bytes);
  window.crypto.getRandomValues(data);
  return Array.from(data, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function googleDirectRedirectUri(origin: string): string {
  return new URL("/auth/callback", origin).toString();
}

export function buildGoogleAuthUrl(params: { clientId: string; redirectUri: string; hashedNonce: string; state: string; loginHint?: string }): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "id_token");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("nonce", params.hashedNonce);
  url.searchParams.set("state", params.state);
  url.searchParams.set("prompt", "select_account");
  if (params.loginHint) url.searchParams.set("login_hint", params.loginHint);
  return url.toString();
}

/** Sends the browser to Google. Returns false when the direct flow can't be used here. */
export async function startGoogleDirectSignIn(): Promise<boolean> {
  const clientId = googleDirectClientId();
  if (!clientId || !canUseGoogleDirect() || !window.crypto?.subtle) return false;
  const nonce = randomToken();
  const state = GOOGLE_DIRECT_STATE_PREFIX + randomToken(12);
  window.sessionStorage.setItem(NONCE_KEY, nonce);
  window.sessionStorage.setItem(STATE_KEY, state);
  // localStorage copy: iOS PWA may reopen the callback in a fresh session
  window.localStorage.setItem(NONCE_KEY, `${state}:${nonce}`);
  window.location.assign(
    buildGoogleAuthUrl({
      clientId,
      redirectUri: googleDirectRedirectUri(window.location.origin),
      hashedNonce: await sha256Hex(nonce),
      state
    })
  );
  return true;
}

export type GoogleDirectCallback =
  | { kind: "none" }
  | { kind: "error"; message: string }
  | { kind: "token"; idToken: string; nonce: string };

export function parseGoogleDirectHash(
  hash: string,
  stored: { sessionState: string | null; sessionNonce: string | null; localPair: string | null }
): GoogleDirectCallback {
  const params = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  const state = params.get("state");
  if (!state || !state.startsWith(GOOGLE_DIRECT_STATE_PREFIX)) return { kind: "none" };
  const error = params.get("error");
  if (error) return { kind: "error", message: params.get("error_description") ?? error };
  const idToken = params.get("id_token");
  if (!idToken) return { kind: "error", message: "Google did not return a token." };
  let nonce: string | null = null;
  if (stored.sessionState === state && stored.sessionNonce) nonce = stored.sessionNonce;
  else if (stored.localPair?.startsWith(`${state}:`)) nonce = stored.localPair.slice(state.length + 1);
  if (!nonce) return { kind: "error", message: "Sign-in state mismatch." };
  return { kind: "token", idToken, nonce };
}

export function readGoogleDirectCallback(): GoogleDirectCallback {
  if (typeof window === "undefined" || !window.location.hash) return { kind: "none" };
  let sessionState: string | null = null;
  let sessionNonce: string | null = null;
  let localPair: string | null = null;
  try {
    sessionState = window.sessionStorage.getItem(STATE_KEY);
    sessionNonce = window.sessionStorage.getItem(NONCE_KEY);
    localPair = window.localStorage.getItem(NONCE_KEY);
  } catch {
    // ignore
  }
  return parseGoogleDirectHash(window.location.hash, { sessionState, sessionNonce, localPair });
}

export function clearGoogleDirectState(): void {
  try {
    window.sessionStorage.removeItem(NONCE_KEY);
    window.sessionStorage.removeItem(STATE_KEY);
    window.localStorage.removeItem(NONCE_KEY);
  } catch {
    // ignore
  }
  if (window.location.hash) {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }
}
