import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CommunityPage from "@/components/CommunityPage";
import { CommunityPreview } from "@/components/CommunityPreview";
import { UserProvider } from "@/components/UserProvider";
import { communityBySlug } from "@/lib/communities";
import { loadCommunity } from "@/lib/communitiesServer";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const content = communityBySlug(params.slug);
  if (!content) return { title: "Open Abundance", robots: { index: false, follow: false } };
  return {
    title: `${content.title.ru} · ${content.title.en}`,
    description: `${content.tagline.ru} ${content.tagline.en}`,
    alternates: { canonical: `/c/${content.slug}` },
    openGraph: { type: "website", title: content.title.ru, description: content.tagline.ru, url: `/c/${content.slug}` }
  };
}

export default async function CommunityRoute({ params }: { params: { slug: string } }) {
  const data = await loadCommunity(params.slug);
  if (!data) notFound();
  return <UserProvider publicPreview={<CommunityPreview data={data} />}><CommunityPage data={data} /></UserProvider>;
}
