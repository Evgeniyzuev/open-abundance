// Server side of the social accounts: the person's proof code and the checks that read a post or a description
// from the network itself. Only fixed network hosts are fetched, so a pasted link can't point the server elsewhere.
// No "@/" imports: tested by node.
import { createHmac } from "node:crypto";
import { loadTikTokOembed, resolveTikTokLink } from "./tiktokLinks.ts";
import { videoEmbedFromUrl } from "./videoEmbed.ts";
import { handleFromProfileUrl, proofTextHasCode, sameHandle, socialPlatform, type SocialPlatform } from "./socialAccounts.ts";

const TIMEOUT_MS = 6_000;
const MAX_BYTES = 3_000_000; // a YouTube channel page is ~1.5 MB with the description near its end
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** "OA-XXXXXX": the same for this person, network and handle, so it can stay in a description. */
export function socialProofCode(secret: string, userId: string, platform: SocialPlatform, handle: string): string {
  const digest = createHmac("sha256", `social-proof:${secret}`).update(`${userId}:${platform}:${handle.toLowerCase()}`).digest();
  let code = "";
  for (let index = 0; index < 6; index += 1) code += CODE_ALPHABET[digest[index] % CODE_ALPHABET.length];
  return `OA-${code}`;
}

export type SocialProofResult =
  | { ok: true; proofUrl: string }
  | { ok: false; reason: "unsupported" | "need_post_link" | "bad_link" | "not_found" | "wrong_account" | "no_code" | "unreachable" };

async function fetchText(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; OpenAbundance-ProfileCheck/1.0)", "Accept-Language": "en" }
    });
    if (!response.ok) return null;
    const text = await response.text();
    return text.slice(0, MAX_BYTES);
  } catch {
    return null;
  }
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&quot;/g, "\"").replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

function metaContent(html: string, name: string): string | null {
  const match = html.match(new RegExp(`<meta[^>]+(?:property|name)="${name}"[^>]*content="([^"]*)"`, "i"));
  return match ? decodeEntities(match[1]) : null;
}

function parseUrl(raw: unknown): URL | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

async function checkTikTokPost(handle: string, code: string, link: URL): Promise<SocialProofResult> {
  const full = await resolveTikTokLink(link.href).catch(() => null);
  if (!full || videoEmbedFromUrl(full)?.provider !== "tiktok") return { ok: false, reason: "bad_link" };
  const oembed = await loadTikTokOembed(full).catch(() => null);
  if (!oembed) return { ok: false, reason: "not_found" };
  if (!sameHandle(handleFromProfileUrl("tiktok", oembed.authorUrl), handle)) return { ok: false, reason: "wrong_account" };
  if (!proofTextHasCode(oembed.title, code)) return { ok: false, reason: "no_code" };
  return { ok: true, proofUrl: full };
}

async function checkXPost(handle: string, code: string, link: URL): Promise<SocialProofResult> {
  const host = link.hostname.toLowerCase().replace(/^(www\.|mobile\.)/, "");
  const match = link.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/status\/(\d{1,25})/);
  if (!["x.com", "twitter.com"].includes(host) || !match) return { ok: false, reason: "bad_link" };
  const postUrl = `https://x.com/${match[1]}/status/${match[2]}`;
  const text = await fetchText(`https://publish.twitter.com/oembed?omit_script=1&dnt=true&url=${encodeURIComponent(postUrl)}`);
  if (!text) return { ok: false, reason: "not_found" };
  let payload: { author_url?: unknown; html?: unknown } = {};
  try {
    payload = JSON.parse(text);
  } catch {
    return { ok: false, reason: "unreachable" };
  }
  const authorHandle = handleFromProfileUrl("x", typeof payload.author_url === "string" ? payload.author_url : null);
  if (!sameHandle(authorHandle, handle)) return { ok: false, reason: "wrong_account" };
  const body = typeof payload.html === "string" ? decodeEntities(payload.html.replace(/<[^>]+>/g, " ")) : "";
  if (!proofTextHasCode(body, code)) return { ok: false, reason: "no_code" };
  return { ok: true, proofUrl: postUrl };
}

async function checkTelegram(handle: string, code: string, link: URL | null): Promise<SocialProofResult> {
  // A post of a public channel (t.me/name/123) or the description on t.me/name.
  const postMatch = link?.pathname.match(/^\/(?:s\/)?([A-Za-z0-9_]{4,32})\/(\d{1,9})/);
  if (link && postMatch && ["t.me", "telegram.me"].includes(link.hostname.toLowerCase())) {
    if (!sameHandle(postMatch[1], handle)) return { ok: false, reason: "wrong_account" };
    const postUrl = `https://t.me/${postMatch[1]}/${postMatch[2]}`;
    const html = await fetchText(`${postUrl}?embed=1&mode=tme`);
    if (!html) return { ok: false, reason: "not_found" };
    const textMatch = html.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    const body = textMatch ? decodeEntities(textMatch[1].replace(/<[^>]+>/g, " ")) : "";
    return proofTextHasCode(body, code) ? { ok: true, proofUrl: postUrl } : { ok: false, reason: "no_code" };
  }
  const html = await fetchText(`https://t.me/${handle}`);
  if (!html) return { ok: false, reason: "unreachable" };
  const description = metaContent(html, "og:description");
  if (!description && !/tgme_page_title/.test(html)) return { ok: false, reason: "not_found" };
  return proofTextHasCode(description, code) ? { ok: true, proofUrl: `https://t.me/${handle}` } : { ok: false, reason: "no_code" };
}

async function checkYouTube(handle: string, code: string): Promise<SocialProofResult> {
  const url = `https://www.youtube.com/@${handle}`;
  const html = await fetchText(url);
  if (!html) return { ok: false, reason: "not_found" };
  const description = [metaContent(html, "description"), metaContent(html, "og:description")].filter(Boolean).join(" ");
  // The meta description is cut at ~160 characters; the full one is in the page data.
  const fullDescription = html.match(/"description":"((?:[^"\\]|\\.){0,5000})"/)?.[1] ?? "";
  return proofTextHasCode(`${description} ${fullDescription}`, code) ? { ok: true, proofUrl: url } : { ok: false, reason: "no_code" };
}

/** Reads the code from the network: a post for TikTok and X, the description (or a channel post) for Telegram, the channel description for YouTube. */
export async function checkSocialProof(platform: SocialPlatform, handle: string, code: string, proofLink: unknown): Promise<SocialProofResult> {
  const rule = socialPlatform(platform);
  if (!rule?.proof) return { ok: false, reason: "unsupported" };
  const link = parseUrl(proofLink);
  if (platform === "tiktok") return link ? checkTikTokPost(handle, code, link) : { ok: false, reason: "need_post_link" };
  if (platform === "x") return link ? checkXPost(handle, code, link) : { ok: false, reason: "need_post_link" };
  if (platform === "telegram") return checkTelegram(handle, code, link);
  if (platform === "youtube") return checkYouTube(handle, code);
  return { ok: false, reason: "unsupported" };
}

/** A YouTube video or Short: the channel handle in the page data must be the person's, and the code in the video description. */
async function checkYouTubeVideo(handle: string, code: string, link: URL): Promise<SocialProofResult> {
  const host = link.hostname.toLowerCase().replace(/^(www\.|m\.)/, "");
  let id: string | null = null;
  if (host === "youtu.be") id = link.pathname.split("/").filter(Boolean)[0] ?? null;
  else if (host === "youtube.com") id = link.pathname === "/watch" ? link.searchParams.get("v") : link.pathname.match(/^\/(?:shorts|live)\/([^/?#]+)/)?.[1] ?? null;
  if (!id || !/^[A-Za-z0-9_-]{6,20}$/.test(id)) return { ok: false, reason: "bad_link" };
  const videoUrl = `https://www.youtube.com/watch?v=${id}`;
  const html = await fetchText(videoUrl);
  // YouTube answers busy servers with a 429 page now and then: ask to try again rather than call the video missing.
  if (!html) return { ok: false, reason: "unreachable" };
  const owner = html.match(/"ownerProfileUrl":"https?:\/\/www\.youtube\.com\/@([^"\/]+)"/)?.[1] ?? null;
  if (!owner) return { ok: false, reason: "not_found" };
  let ownerHandle = owner;
  try { ownerHandle = decodeURIComponent(owner); } catch { /* keep as is */ }
  if (!sameHandle(ownerHandle, handle)) return { ok: false, reason: "wrong_account" };
  const raw = html.match(/"shortDescription":"((?:[^"\\]|\\.){0,6000})"/)?.[1] ?? "";
  let description = raw;
  try { description = JSON.parse(`"${raw}"`); } catch { /* keep the escaped text */ }
  return proofTextHasCode(description, code) ? { ok: true, proofUrl: videoUrl } : { ok: false, reason: "no_code" };
}

/**
 * A public post of the person's own account that carries their code (the «Ролик о своём результате» task):
 * a TikTok video, an X post, a post of their public Telegram channel or a YouTube video. A profile description
 * does not count here, only a post, and proofUrl is the post's canonical address so one post is paid once.
 */
export async function checkSocialPost(platform: SocialPlatform, handle: string, code: string, postLink: unknown): Promise<SocialProofResult> {
  const link = parseUrl(postLink);
  if (!link) return { ok: false, reason: "need_post_link" };
  if (platform === "tiktok") return checkTikTokPost(handle, code, link);
  if (platform === "x") return checkXPost(handle, code, link);
  if (platform === "youtube") return checkYouTubeVideo(handle, code, link);
  if (platform === "telegram") {
    if (!["t.me", "telegram.me"].includes(link.hostname.toLowerCase())) return { ok: false, reason: "bad_link" };
    if (!/^\/(?:s\/)?[A-Za-z0-9_]{4,32}\/\d{1,9}/.test(link.pathname)) return { ok: false, reason: "need_post_link" };
    return checkTelegram(handle, code, link);
  }
  return { ok: false, reason: "unsupported" };
}
