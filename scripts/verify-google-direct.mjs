import assert from "node:assert/strict";
import {
  buildGoogleAuthUrl,
  googleDirectRedirectUri,
  isEmbeddedBrowser,
  parseGoogleDirectHash
} from "../lib/googleDirectSignIn.ts";

const url = new URL(buildGoogleAuthUrl({ clientId: "cid.apps.googleusercontent.com", redirectUri: googleDirectRedirectUri("https://open-abundance.vercel.app"), hashedNonce: "abc", state: "gid.s1" }));
assert.equal(url.origin + url.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
assert.equal(url.searchParams.get("redirect_uri"), "https://open-abundance.vercel.app/auth/callback");
assert.equal(url.searchParams.get("response_type"), "id_token");
assert.equal(url.searchParams.get("nonce"), "abc");
assert.ok(url.searchParams.get("scope").includes("openid"));

const stored = { sessionState: "gid.s1", sessionNonce: "raw1", localPair: null };
assert.deepEqual(parseGoogleDirectHash("#state=gid.s1&id_token=T", stored), { kind: "token", idToken: "T", nonce: "raw1" });
// PWA reopened in a fresh session: nonce from localStorage pair
assert.deepEqual(parseGoogleDirectHash("#state=gid.s2&id_token=T", { sessionState: null, sessionNonce: null, localPair: "gid.s2:raw2" }), { kind: "token", idToken: "T", nonce: "raw2" });
assert.equal(parseGoogleDirectHash("#state=gid.zz&id_token=T", stored).kind, "error");
assert.equal(parseGoogleDirectHash("#state=gid.s1&error=access_denied", stored).kind, "error");
// Supabase's own implicit hash or foreign state is not ours
assert.equal(parseGoogleDirectHash("#access_token=x&refresh_token=y", stored).kind, "none");
assert.equal(parseGoogleDirectHash("#state=other&id_token=T", stored).kind, "none");

const iphoneSafari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
assert.equal(isEmbeddedBrowser(iphoneSafari, false), false);
assert.equal(isEmbeddedBrowser(iphoneSafari, true), true);
assert.equal(isEmbeddedBrowser(iphoneSafari + " Instagram 300.0", false), true);
assert.equal(isEmbeddedBrowser("Mozilla/5.0 (Linux; Android 14; wv) ... Chrome/120 Mobile Safari/537.36 Telegram-Android/11", false), true);
assert.equal(isEmbeddedBrowser("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36", false), false);
console.log("google direct sign-in: ok");
