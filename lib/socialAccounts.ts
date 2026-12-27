// A person's own accounts in other networks, kept as rows of user_profile_links whose link_type is "social:<platform>".
// How each network can prove that the account is theirs: a short code in a public post (TikTok, X) read through the
// network's official oEmbed, or in the public description (Telegram channel or username page, YouTube channel).
// No "@/" imports: tested by node.

export type SocialPlatform = "tiktok" | "x" | "instagram" | "youtube" | "telegram" | "vk" | "threads" | "facebook" | "linkedin";
/** "post": the code goes into a public post whose link is pasted back; "bio": into the public description; null: not checked yet. */
export type SocialProofMethod = "post" | "bio" | null;

type PlatformRule = {
  key: SocialPlatform;
  label: string;
  hosts: string[];
  proof: SocialProofMethod;
  /** Profile address for a handle. */
  url: (handle: string) => string;
  /** Allowed handle characters, after any leading @ is dropped. */
  handle: RegExp;
};

export const SOCIAL_PLATFORMS: PlatformRule[] = [
  { key: "tiktok", label: "TikTok", hosts: ["tiktok.com"], proof: "post", url: (h) => `https://www.tiktok.com/@${h}`, handle: /^[A-Za-z0-9._]{2,24}$/ },
  { key: "x", label: "X", hosts: ["x.com", "twitter.com"], proof: "post", url: (h) => `https://x.com/${h}`, handle: /^[A-Za-z0-9_]{1,15}$/ },
  { key: "telegram", label: "Telegram", hosts: ["t.me", "telegram.me"], proof: "bio", url: (h) => `https://t.me/${h}`, handle: /^[A-Za-z][A-Za-z0-9_]{3,31}$/ },
  { key: "youtube", label: "YouTube", hosts: ["youtube.com", "m.youtube.com"], proof: "bio", url: (h) => `https://www.youtube.com/@${h}`, handle: /^[A-Za-z0-9._-]{3,30}$/ },
  { key: "instagram", label: "Instagram", hosts: ["instagram.com"], proof: null, url: (h) => `https://www.instagram.com/${h}`, handle: /^[A-Za-z0-9._]{1,30}$/ },
  { key: "threads", label: "Threads", hosts: ["threads.net", "threads.com"], proof: null, url: (h) => `https://www.threads.net/@${h}`, handle: /^[A-Za-z0-9._]{1,30}$/ },
  { key: "vk", label: "VK", hosts: ["vk.com", "m.vk.com"], proof: null, url: (h) => `https://vk.com/${h}`, handle: /^[A-Za-z0-9._]{2,32}$/ },
  { key: "facebook", label: "Facebook", hosts: ["facebook.com", "m.facebook.com", "fb.com"], proof: null, url: (h) => `https://www.facebook.com/${h}`, handle: /^[A-Za-z0-9.]{3,50}$/ },
  { key: "linkedin", label: "LinkedIn", hosts: ["linkedin.com"], proof: null, url: (h) => `https://www.linkedin.com/in/${h}`, handle: /^[A-Za-z0-9-]{3,100}$/ }
];

export const SOCIAL_LINK_PREFIX = "social:";
export const MAX_SOCIAL_ACCOUNTS = SOCIAL_PLATFORMS.length;

export function socialPlatform(key: unknown): PlatformRule | null {
  return SOCIAL_PLATFORMS.find((rule) => rule.key === key) ?? null;
}

export function socialLinkType(platform: SocialPlatform): string {
  return `${SOCIAL_LINK_PREFIX}${platform}`;
}

/** The platform of a user_profile_links row, or null for an ordinary link. */
export function platformOfLinkType(linkType: string | null | undefined): SocialPlatform | null {
  if (!linkType?.startsWith(SOCIAL_LINK_PREFIX)) return null;
  return socialPlatform(linkType.slice(SOCIAL_LINK_PREFIX.length))?.key ?? null;
}

function hostMatches(host: string, rule: PlatformRule): boolean {
  const bare = host.toLowerCase().replace(/^www\./, "");
  return rule.hosts.some((h) => bare === h);
}

/**
 * The handle from what a person typed: "@name", "name" or a profile link of that network
 * (https://x.com/name?s=11, tiktok.com/@name, t.me/name, youtube.com/@name, linkedin.com/in/name).
 */
export function parseSocialHandle(platform: SocialPlatform, raw: unknown): string | null {
  const rule = socialPlatform(platform);
  if (!rule || typeof raw !== "string") return null;
  let value = raw.trim();
  if (!value) return null;
  if (/^(https?:\/\/)?([a-z0-9-]+\.)*[a-z0-9-]+\.[a-z]{2,}\//i.test(value)) {
    let url: URL;
    try {
      url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    } catch {
      return null;
    }
    if (!hostMatches(url.hostname, rule)) return null;
    const parts = url.pathname.split("/").filter(Boolean);
    if (rule.key === "linkedin") value = parts[0] === "in" ? parts[1] ?? "" : "";
    else if (rule.key === "telegram" && parts[0] === "s") value = parts[1] ?? "";
    else value = parts[0] ?? "";
    try {
      value = decodeURIComponent(value);
    } catch {
      return null;
    }
  }
  value = value.replace(/^@/, "");
  return rule.handle.test(value) ? value : null;
}

export function socialProfileUrl(platform: SocialPlatform, handle: string): string {
  return socialPlatform(platform)!.url(handle);
}

/** Handles compare without case: networks treat @Name and @name as one account. */
export function sameHandle(a: string | null | undefined, b: string | null | undefined): boolean {
  return Boolean(a && b && a.toLowerCase() === b.toLowerCase());
}

/** The code the person puts into a post or description, compared without case, spaces or dashes. */
export function proofTextHasCode(text: string | null | undefined, code: string): boolean {
  if (!text) return false;
  const squash = (value: string) => value.toUpperCase().replace(/[\s\-‐-―]/g, "");
  return squash(text).includes(squash(code));
}

/** The handle in a profile or post link of the network, such as https://www.tiktok.com/@name/video/1 → name. */
export function handleFromProfileUrl(platform: SocialPlatform, url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const rule = socialPlatform(platform);
    if (!rule || !hostMatches(parsed.hostname, rule)) return null;
    const first = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
    return first.replace(/^@/, "") || null;
  } catch {
    return null;
  }
}
