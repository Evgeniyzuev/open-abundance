// Social accounts in the profile: handle parsing, proof codes and proof text matching (lib/socialAccounts*.ts).
// Set SOCIAL_LIVE=1 to also read Evgen's public TikTok profile through TikTok's oEmbed.
import assert from "node:assert/strict";
import { parseSocialHandle, platformOfLinkType, proofTextHasCode, sameHandle, handleFromProfileUrl, socialLinkType, socialProfileUrl } from "../lib/socialAccounts.ts";
import { checkSocialProof, socialProofCode } from "../lib/socialAccountsServer.ts";

assert.equal(parseSocialHandle("tiktok", "@openabundance"), "openabundance");
assert.equal(parseSocialHandle("tiktok", "https://www.tiktok.com/@openabundance?lang=ru"), "openabundance");
assert.equal(parseSocialHandle("x", "https://x.com/evgenij08824844?s=11"), "evgenij08824844");
assert.equal(parseSocialHandle("x", "twitter.com/evgenij08824844"), "evgenij08824844");
assert.equal(parseSocialHandle("x", "https://www.tiktok.com/@openabundance"), null, "another network's link is refused");
assert.equal(parseSocialHandle("x", "this handle is too long for x"), null);
assert.equal(parseSocialHandle("telegram", "t.me/open_abundance"), "open_abundance");
assert.equal(parseSocialHandle("telegram", "https://t.me/s/open_abundance"), "open_abundance");
assert.equal(parseSocialHandle("youtube", "https://www.youtube.com/@MrBeast"), "MrBeast");
assert.equal(parseSocialHandle("linkedin", "https://www.linkedin.com/in/some-person/"), "some-person");
assert.equal(parseSocialHandle("instagram", "javascript:alert(1)"), null);

assert.equal(platformOfLinkType(socialLinkType("tiktok")), "tiktok");
assert.equal(platformOfLinkType("website"), null);
assert.equal(platformOfLinkType("social:myspace"), null);
assert.equal(socialProfileUrl("x", "evgenij08824844"), "https://x.com/evgenij08824844");
assert.equal(handleFromProfileUrl("tiktok", "https://www.tiktok.com/@openabundance/video/123"), "openabundance");
assert.equal(handleFromProfileUrl("x", "https://evil.example/evgenij08824844"), null);
assert.ok(sameHandle("OpenAbundance", "openabundance"));

const code = socialProofCode("secret", "user-1", "tiktok", "OpenAbundance");
assert.match(code, /^OA-[A-Z2-9]{6}$/);
assert.equal(code, socialProofCode("secret", "user-1", "tiktok", "openabundance"), "handle case doesn't change the code");
assert.notEqual(code, socialProofCode("secret", "user-2", "tiktok", "openabundance"));
assert.notEqual(code, socialProofCode("secret", "user-1", "x", "openabundance"));
assert.ok(proofTextHasCode(`Иду в путь ${code.toLowerCase()} #openabundance`, code));
assert.ok(proofTextHasCode(`код ${code.replace("-", " ")}`, code));
assert.ok(!proofTextHasCode("без кода", code));

assert.deepEqual(await checkSocialProof("instagram", "name", code, null), { ok: false, reason: "unsupported" });
assert.deepEqual(await checkSocialProof("tiktok", "name", code, null), { ok: false, reason: "need_post_link" });
assert.deepEqual(await checkSocialProof("x", "name", code, "https://example.com/name/status/123456"), { ok: false, reason: "bad_link" });

if (process.env.SOCIAL_LIVE === "1") {
  // A real public X post without our code: the author matches, the code is missing.
  assert.deepEqual(await checkSocialProof("x", "jack", code, "https://twitter.com/jack/status/20"), { ok: false, reason: "no_code" });
  assert.deepEqual(await checkSocialProof("x", "someoneelse", code, "https://x.com/jack/status/20"), { ok: false, reason: "wrong_account" });
  // The code is found in a real Telegram description: Durov's bio contains "Telegram".
  assert.deepEqual(await checkSocialProof("telegram", "durov", "Telegram", null), { ok: true, proofUrl: "https://t.me/durov" });
  assert.deepEqual(await checkSocialProof("youtube", "MrBeast", "COOKIE", null), { ok: true, proofUrl: "https://www.youtube.com/@MrBeast" });
  console.log("live checks passed");
}

console.log("social accounts contract passed");
