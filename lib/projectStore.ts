import { generateAiJson } from "@/lib/ai/providerGateway";
import { PROJECT_PREFIX, summarizeSignals, type ProjectStore } from "./projectCycle";
import type { createServiceSupabaseClient } from "./serverSupabase";

export function projectStore(client: ReturnType<typeof createServiceSupabaseClient>): ProjectStore {
  // The generated Database type predates the coordinator tables.
  const db = client as any;
  const queue = () => db.from("coordinator_recommendations");
  return {
    async recent() {
      const { data, error } = await queue()
        .select("id,status,strategy_key,payload,decided_at")
        .like("dedupe_key", PROJECT_PREFIX + "%")
        .order("created_at", { ascending: false })
        .limit(32);
      if (error) throw error;
      return data;
    },
    async signals(from, until) {
      const [answers, surveys] = await Promise.all([
        db
          .from("product_events")
          .select("user_id,answer:properties->>answer", { count: "exact" })
          .eq("event_name", "wish_outcome_answered")
          .not("user_id", "is", null)
          .gte("occurred_at", from)
          .lt("occurred_at", until)
          .order("occurred_at", { ascending: false })
          .limit(1000),
        db
          .from("challenge_feedback_submissions")
          .select("user_id,project_clarity_rating", { count: "exact" })
          .eq("status", "submitted")
          .gte("submitted_at", from)
          .lt("submitted_at", until)
          .order("submitted_at", { ascending: false })
          .limit(1000)
      ]);
      for (const result of [answers, surveys]) {
        if (result.error) throw result.error;
        if (result.count !== result.data.length) throw new Error("Incomplete project sample");
      }
      return summarizeSignals(answers.data, surveys.data);
    },
    async propose({ key, week, title, step, metric, baseline }) {
      const { data, error } = await queue()
        .upsert(
          {
            dedupe_key: PROJECT_PREFIX + week,
            strategy_key: PROJECT_PREFIX + key,
            kind: "experiment",
            source: "rules",
            title,
            rationale: step,
            expected_effect: metric,
            risk: "Самоотбор участников. Не связывать оценку с размером награды.",
            payload: { baseline, journal: [] }
          },
          { onConflict: "dedupe_key", ignoreDuplicates: true }
        )
        .select("id");
      if (error) throw error;
      // Only the winner of the unique insert can request a draft. No user text or
      // account data goes to a model. A failed generation never loses the rule-based plan.
      if (data.length && process.env.PROJECT_DRAFTS_ENABLED !== "0") {
        try {
          const draft = await generateAiJson({
            systemPrompt:
              "Ты редактор экспериментов Open Abundance. Предложи один конкретный текст интерфейса и один способ проверить, что он не давит на человека. Без обещаний, денег, ссылок, призывов публиковать или контактов с людьми. Только JSON {copy:string,check:string}, по одной короткой фразе на русском.",
            userPrompt: [title, step, metric].join("\n"),
            maxOutputTokens: 400,
            validate: (v: unknown) => {
              const { copy, check } = v as Record<string, unknown>;
              if (typeof copy !== "string" || typeof check !== "string" || !copy.trim() || !check.trim())
                throw new Error("Invalid draft");
              return [copy.slice(0, 300), check.slice(0, 300)].join(" ");
            }
          });
          await queue()
            .update({ rationale: step + " · Черновик ИИ. " + draft.value })
            .eq("id", data[0].id)
            .eq("status", "proposed");
        } catch {
          console.warn("Project coordinator kept the original experiment draft");
        }
      }
      return Boolean(data.length);
    },
    async review(id, memory) {
      const { data, error } = await queue()
        .update({ payload: memory })
        .eq("id", id)
        .like("dedupe_key", PROJECT_PREFIX + "%")
        .eq("status", "done")
        .is("payload->review", null)
        .select("id");
      if (error) throw error;
      return Boolean(data.length);
    }
  };
}
