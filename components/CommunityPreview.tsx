import { communityUi } from "@/lib/communities";
import type { CommunityListItem, CommunityPageData } from "@/lib/communitiesServer";
import type { DiscussionPost } from "@/components/PostDiscussion";

// Public HTML for readers without JavaScript and while the visitor's language downloads.
// Only the same public payload as the interactive page is passed here. No comments or session data.
const ui = communityUi("ru");

export function DirectoryPreview({ items }: { items: CommunityListItem[] }) {
  return (
    <main className="community-page" lang="ru"><div>
      <header className="community-top"><a href="/">Open Abundance</a></header>
      <section className="community-intro"><h1>{ui.communities}</h1><p>{ui.communitiesLead}</p></section>
      <div className="community-list">
        {items.map(({ content }) => (
          <a className="community-post" href={`/c/${content.slug}`} key={content.id}>
            <strong>{content.title.ru}</strong><p>{content.tagline.ru}</p>
          </a>
        ))}
      </div>
    </div></main>
  );
}

export function CommunityPreview({ data: { content, posts } }: { data: CommunityPageData }) {
  return (
    <main className="community-page" lang="ru"><div>
      <header className="community-top"><a href="/c">{ui.back}</a><a href="/">Open Abundance</a></header>
      <section className="community-intro">
        <h1>{content.title.ru}</h1>
        <p>{content.mission.ru}</p>
      </section>
      <div className="community-posts">
        {posts.map((post) => (
          <a className="community-post" href={`/d/${post.id}`} key={post.id}>
            <strong>{post.title || ui.flair[post.flair]}</strong>
            <p>{post.body?.slice(0, 320)}</p>
            <span className="community-post-meta">{post.authorName}</span>
          </a>
        ))}
      </div>
    </div></main>
  );
}

export function DiscussionPreview({ post, community }: { post: DiscussionPost; community: CommunityPageData["content"] | null }) {
  return (
    <main className="discussion-page"><div>
      <header>
        {community && <a href={`/c/${community.slug}`}>{community.title.ru}</a>}
        <a href="/">Open Abundance</a>
      </header>
      <article className="discussion-post">
        <h1>{post.title || post.authorName}</h1>
        <p className="discussion-post-body">{post.body}</p>
        {post.title && <span className="discussion-author">{post.authorName}</span>}
      </article>
    </div></main>
  );
}
