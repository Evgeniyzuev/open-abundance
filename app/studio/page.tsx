import { UserProvider } from "@/components/UserProvider";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";
import Studio from "./Studio";

export const revalidate = 1800;
export const metadata = {
  title: "OA Studio · Моя жизнь через 10 лет",
  description:
    "Создай короткое видео о своём будущем, выбери направление и посмотри задания Open Abundance.",
  alternates: { canonical: "/studio" },
  openGraph: { images: ["/why/evening.webp"] },
};

export default async function StudioPage() {
  const { data } = await createServiceSupabaseClient()
    .from("challenges")
    .select(
      "id,title,verification_logic,core_reward_amount,wallet_reward_amount,difficulty_level",
    )
    .eq("is_active", true)
    .in("verification_logic", [
      "first_post_published",
      "app_testing_feedback",
      "acquisition_publications_milestone",
      "skill_profile_completed",
      "ai_essay_review",
      "has_referral",
    ])
    .order("sort_order")
    .limit(15);
  return (
    <UserProvider
      publicPreview={
        <main className="legal-page">
          <article className="legal-document">
            <h1>OA Studio · Моя жизнь через 10 лет</h1>
            <p>
              Покажи один день из будущего в трёх кадрах. Для монтажа включи
              JavaScript. Можно начать без регистрации.
            </p>
            <a href="/why">Об Open Abundance</a>
          </article>
        </main>
      }
    >
      <Studio
        tasks={(data ?? []).map((t) => ({
          id: t.id,
          logic: t.verification_logic,
          ru: (t.title as Record<string, string>).ru,
          en: (t.title as Record<string, string>).en,
          core: Number(t.core_reward_amount),
          wallet: Number(t.wallet_reward_amount),
          level: t.difficulty_level,
        }))}
      />
    </UserProvider>
  );
}
