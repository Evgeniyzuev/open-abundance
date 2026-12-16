import type { Metadata } from "next";
import CommunityList from "@/components/CommunityList";
import { DirectoryPreview } from "@/components/CommunityPreview";
import { UserProvider } from "@/components/UserProvider";
import { loadCommunityList } from "@/lib/communitiesServer";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Сообщества · Communities",
  description: "Люди, которые вместе решают общие проблемы. People solving shared problems together.",
  alternates: { canonical: "/c" }
};

export default async function CommunitiesRoute() {
  const items = await loadCommunityList();
  return <UserProvider publicPreview={<DirectoryPreview items={items} />}><CommunityList items={items} /></UserProvider>;
}
