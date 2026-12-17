import type { JourneyChallenge } from "./journeyAction";

export type SeasonQuest = JourneyChallenge & {
  path_order?: number | null;
  verification_logic?: string | null;
  quest_placement?: string | null;
  access_reasons?: string[] | null;
  quests_missing?: number | null;
};

const focusTasks = {
  personal: [
    "attention_value_audit",
    "values_goals_defined",
    "ai_message_sent",
    "dream_round_2",
    "dream_round_3",
  ],
  creator: [
    "niche_task_chosen",
    "story_comment_useful",
    "ai_essay_review",
    "acquisition_publications_milestone",
    "acquisition_metric_views",
  ],
  developer: [
    "niche_task_chosen",
    "ai_message_sent",
    "app_testing_feedback",
    "skill_profile_completed",
    "first_team_task_done",
  ],
  designer: [
    "values_goals_defined",
    "ai_message_sent",
    "skill_profile_completed",
    "acquisition_publications_milestone",
    "acquisition_metric_reactions",
  ],
  mentor: [
    "values_goals_defined",
    "story_comment_useful",
    "ai_essay_review",
    "skill_profile_completed",
    "first_team_task_done",
  ],
  organizer: [
    "attention_value_audit",
    "niche_task_chosen",
    "referrals_confirmed_1",
    "first_team_task_done",
    "story_comment_useful",
  ],
};
export type Focus = keyof typeof focusTasks;
export const focuses = Object.keys(focusTasks) as Focus[];
const market = [
  "first_marketplace_listing",
  "first_sale",
  "trust_event_confirmed:proof_added",
  "business_second_buyer",
  "business_reviews_3",
  "business_stranger_buyer",
  "business_external_buyer",
];
const growth = [
  "three_day_focus",
  "duo_week",
  "team_contact_active",
  "trust_event_confirmed:help_given",
  "team_task_help_completed",
  "first_wish_fulfilled",
];

export function seasonChapters(rows: SeasonQuest[], focus: Focus) {
  const ordered = [...rows].sort(
    (a, b) =>
      a.difficulty_level - b.difficulty_level ||
      a.sort_order - b.sort_order ||
      a.id.localeCompare(b.id),
  );
  const start = ordered
    .filter((q) => q.path_order != null)
    .sort((a, b) => Number(a.path_order) - Number(b.path_order))
    .slice(0, 12);
  const byLogic = (keys: string[]) =>
    keys.flatMap(
      (key) =>
        ordered.find(
          (q) =>
            !q.is_permanent &&
            q.path_order == null &&
            q.verification_logic === key,
        ) ?? [],
    );
  return [start, byLogic(focusTasks[focus]), byLogic(market), byLogic(growth)];
}

export function canOpen(q: SeasonQuest) {
  return (
    q.user_challenge_status !== "completed" &&
    q.can_accept !== false &&
    !q.access_reasons?.length &&
    !q.quests_missing &&
    ["active", "accepted", "path_next", "available", "more"].includes(
      q.quest_placement ?? "",
    )
  );
}

export function suggested(rows: SeasonQuest[], later: string[]) {
  const eligible = rows.filter(
    (q) =>
      canOpen(q) &&
      q.user_challenge_status !== "declined" &&
      !later.includes(q.id),
  );
  return eligible.find((q) => q.quest_placement === "active") ?? eligible[0];
}
