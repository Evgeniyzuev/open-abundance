import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";
import { findHelper, helperLocale, pick, shareMode, type HelperLocale } from "@/lib/wishHelpers";
import WishHelperPage from "../WishHelperPage";

type Props = { params: { slug: string }; searchParams: Record<string, string | string[] | undefined> };

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

function localeOf(searchParams: Props["searchParams"]): HelperLocale {
  const lang = one(searchParams.lang);
  if (lang) return helperLocale(lang);
  return helperLocale(headers().get("accept-language"));
}

/** The sender's name from their referral code, for «Алексей зовёт тебя бросать вместе». */
async function senderName(ref: string | undefined): Promise<string | null> {
  if (!ref || !/^[A-Za-z0-9_-]{4,64}$/.test(ref)) return null;
  try {
    const db = createServiceSupabaseClient();
    const { data: row } = await db.from("referral_codes").select("user_id").eq("code", ref).eq("is_active", true).maybeSingle();
    if (!row?.user_id) return null;
    const { data: profile } = await db.from("user_profiles").select("display_name,username").eq("user_id", row.user_id).maybeSingle();
    const name = profile?.display_name?.trim() || (profile?.username ? `@${profile.username}` : null);
    return name ? name.slice(0, 40) : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const helper = findHelper(params.slug);
  if (!helper) return {};
  const locale = localeOf(searchParams);
  const mode = shareMode(one(searchParams.m));
  const name = mode === "self" ? null : await senderName(one(searchParams.ref));
  const intro = helper.intro[mode];
  const headline = pick(intro.headline, locale);
  const title = name
    ? locale === "ru"
      ? mode === "together" ? `${name} бросает курить и зовёт тебя` : `${name} прислал(а) это тебе`
      : mode === "together" ? `${name} is quitting and invites you` : `${name} sent you this`
    : headline;
  const description = name ? `${headline}. ${pick(intro.text, locale)}` : pick(intro.text, locale);
  const image = { url: `/og/wish-${helper.slug}-${locale}.jpg?v=1`, width: 1200, height: 630, alt: headline };
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `/wish/${helper.slug}` },
    // Shared copies with a sender are personal; the plain page may be found in search.
    robots: mode === "self" ? undefined : { index: false, follow: true },
    openGraph: { type: "website", siteName: "Open Abundance", title, description, images: [image], locale: locale === "ru" ? "ru_RU" : "en_US" },
    twitter: { card: "summary_large_image", title, description, images: [image.url] }
  };
}

export default async function Page({ params, searchParams }: Props) {
  const helper = findHelper(params.slug);
  if (!helper) notFound();
  const mode = shareMode(one(searchParams.m));
  const name = mode === "self" ? null : await senderName(one(searchParams.ref));
  return <WishHelperPage slug={helper.slug} locale={localeOf(searchParams)} mode={mode} sender={name} />;
}
