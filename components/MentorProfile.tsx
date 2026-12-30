// ru-only-file: the mentors' pages /alina and /mark are in Russian only for now
import { loadMentorCore } from "@/lib/mentorCoreServer";
import { MentorPortrait } from "./ProfilePortrait";
import { MentorGrowth } from "./ProfileGrowth";
import Link from "next/link";
import MentorChatTabs from "@/components/MentorChatTabs";
import { loadAlinaStories } from "@/lib/alinaStoriesServer";
import { MENTORS, type MentorKey } from "@/lib/mentors";

/** A mentor's public profile (lib/mentors.ts, docs/mentors/): who they are, their invitation and chat, their stories. */
export default async function MentorProfile({ mentorKey }: { mentorKey: MentorKey }) {
  const mentor = MENTORS[mentorKey];
  const [stories, core] = await Promise.all([loadAlinaStories(mentor.systemAccountKey), loadMentorCore(mentorKey)]);
  const season = stories.filter((s) => s.series === mentor.key + "_season").sort((a, b) => b.day - a.day);
  const latest = season[0];
  const cta = `/?utm_source=${mentor.key}&utm_medium=profile`;
  return (
    <main className="legal-page alina-page">
      <article className="oa-mentor">
        <MentorPortrait mentor={mentor} level={core?.level}>
          <Link href={cta}>Open Abundance</Link>
        </MentorPortrait>
        <p>{mentor.hero}</p>
        <nav>
          <a href="#chat">{mentor.writeTo.ru}</a>
          {stories.length ? <a href={stories.length === 1 && latest ? `/d/${latest.id}` : "#stories"}>Истории</a> : null}
        </nav>
        <MentorGrowth core={core} />
        {latest ? (
          <Link className="oa-latest" href={`/d/${latest.id}`}>
            {latest.cover ? <img alt="" src={latest.cover} /> : null}
            <div>
              <small>Реалити роста · День {latest.day}</small>
              <strong>{latest.title}</strong>
            </div>
          </Link>
        ) : null}
        {stories.length > (latest ? 1 : 0) ? (
          <section className="alina-stories" id="stories">
            <h2>Мои истории</h2>
            <div className="alina-story-grid">
              {stories
                .filter((s) => s.id !== latest?.id)
                .map((story) => (
                  <Link key={story.id} className="alina-story-card" href={`/d/${story.id}`}>
                    {story.cover ? <img alt="" src={story.cover} /> : null}
                    <strong>{story.title ?? "История"}</strong>
                    <span>{story.excerpt}</span>
                  </Link>
                ))}
            </div>
          </section>
        ) : null}

        <section className="alina-invite">
          <h2>{mentor.invite.title.ru}</h2>
          <p>{mentor.invite.text.ru}</p>
          <MentorChatTabs mentorKey={mentor.key} />
        </section>

        <p className="alina-note">{mentor.note}</p>
      </article>
    </main>
  );
}
