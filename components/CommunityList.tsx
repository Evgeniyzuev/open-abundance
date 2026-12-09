"use client";

import { Users } from "lucide-react";
import { CommunityBadge } from "@/components/CommunityPage";
import { useUserContext } from "@/components/UserProvider";
import { communityLang, communityUi } from "@/lib/communities";
import type { CommunityListItem } from "@/lib/communitiesServer";

export default function CommunityList({ items }: { items: CommunityListItem[] }) {
  const { locale } = useUserContext();
  const ui = communityUi(locale);
  const lang = communityLang(locale);
  return (
    <main className="community-page">
      <div>
        <header className="community-top">
          <a href="/">Open Abundance</a>
        </header>
        <section className="community-intro">
          <h1>{ui.communities}</h1>
          <p>{ui.communitiesLead}</p>
        </section>
        <div className="community-list">
          {items.map(({ content, members, posts }) => (
            <a key={content.id} className="community-card" href={`/c/${content.slug}`}>
              <CommunityBadge content={content} />
              <span>
                <strong>{content.title[lang]}</strong>
                <small>{content.tagline[lang]}</small>
                <span className="community-meta"><Users size={13} aria-hidden="true" /> {members} {ui.members} · {posts} {ui.posts}</span>
              </span>
            </a>
          ))}
        </div>
      </div>
    </main>
  );
}
