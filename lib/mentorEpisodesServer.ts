import { OA_RELAY_LEAD_ID } from "@/lib/qaAccounts";
import { MENTORS } from "@/lib/mentors";
import { loadAlinaStories } from "@/lib/alinaStoriesServer";

// Undefined means an ordinary account. An empty list still belongs to the mentor.
export async function publishedMentorEpisodes(targetUserId: string) {
  if (targetUserId !== OA_RELAY_LEAD_ID) return undefined;
  const stories = await loadAlinaStories(MENTORS.alina.systemAccountKey);
  return stories.filter(story => story.series === "alina_season")
    .map(({ day, id, cover, title }) => ({ day, id, cover, title }));
}
