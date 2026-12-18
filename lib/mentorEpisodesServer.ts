import { MENTORS } from "@/lib/mentors";
import { loadAlinaStories } from "@/lib/alinaStoriesServer";
import { loadMentorCore, mentorForProfile } from "@/lib/mentorCoreServer";

export async function publishedMentorEpisodes(targetUserId: string) {
  const mentorKey = mentorForProfile(targetUserId);
  if (!mentorKey) return;
  const [stories, mentorCore] = await Promise.all([
    loadAlinaStories(MENTORS[mentorKey].systemAccountKey), loadMentorCore(mentorKey)
  ]);
  const mentorEpisodes = stories.filter(story => story.series === mentorKey + "_season")
    .map(({ day, id, cover, title }) => ({ day, id, cover, title }));
  return { mentorKey, mentorCore, mentorEpisodes };
}
