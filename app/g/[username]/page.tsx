import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { growthPagePath } from "@/lib/growthPage";
import { GROWTH_LABELS, growthMoney } from "@/lib/growthPageLabels";
import { loadPublicGrowthPage } from "@/lib/growthPageServer";
import GrowthView from "./GrowthView";

// Fresh enough for a shared link, light on the server: the numbers move once a day with the Core accrual anyway.
export const revalidate = 600;

export async function generateMetadata({ params }: { params: { username: string } }): Promise<Metadata> {
  const page = await loadPublicGrowthPage(decodeURIComponent(params.username));
  if (!page) return { title: "Open Abundance", robots: { index: false, follow: false } };
  const labels = GROWTH_LABELS[page.locale];
  const title = `${page.displayName}: ${labels.eyebrow.toLowerCase()}`;
  const description = `${labels.coreNow}: ${growthMoney(page.growth.balance, page.locale)}. ${labels.earned}: ${growthMoney(page.growth.earned, page.locale)}. ${labels.verified}.`;
  const image = `/api/og/growth/${encodeURIComponent(page.username)}`;
  return {
    title,
    description,
    alternates: { canonical: growthPagePath(page.username) },
    robots: { index: false, follow: true },
    openGraph: { type: "profile", title, description, url: growthPagePath(page.username), images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description, images: [image] }
  };
}

/** «Моё изобилие растёт» (/@nick/growth): a member's growth, counted by OA, with one button to start the same path. */
export default async function GrowthPage({ params }: { params: { username: string } }) {
  const page = await loadPublicGrowthPage(decodeURIComponent(params.username));
  if (!page) notFound();
  return <GrowthView page={page} />;
}
