import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import type { Database } from "@/lib/database.types";
import { isNicheTaskKey, nicheKeyForTask } from "@/lib/nicheTasks";
import { recordProductEvent } from "@/lib/serverAnalytics";
import { ABUNDANCE_QUIZ_LOGIC, ABUNDANCE_QUIZ_PROOF, cleanOpinions, gradeKnowledge } from "@/lib/abundanceQuiz";
import { APP_INSTALLED_LOGIC, FIRST_STEP_LOGIC, MOTIVE_NOTE_MAX, QUEST_MOTIVES, parseMotives } from "@/lib/questPath";
import { DREAM_ROUND_PROOF, DREAM_ROUNDS } from "@/lib/dreamRounds";

type ProgressRequest = {
  proofKey?: string;
  score?: number;
  minutesPerDay?: number;
  hourlyValueUsd?: number;
  verificationLogic?: string;
  taskKey?: string;
  motive?: string;
  motives?: string[];
  note?: string;
  /** «Карта желаний»: card ids the feed showed and the «…, но» answer, kept so later rounds never repeat. */
  dream?: { seen?: unknown; obstacle?: unknown };
  /** «Про изобилие»: the first answer to each knowledge question, and the opinion answers. */
  answers?: Record<string, string>;
  opinions?: Record<string, string>;
};

const PROGRESS_PROOF_KEYS: Record<string, string[]> = {
  calculate_time_to_goal: ["calculated", "compound_quiz_passed", "future_seen"],
  ai_message_sent: ["ai_message_sent"],
  attention_value_audit: ["attention_audit_completed"],
  core_law_understood: ["core_law_understood"],
  niche_task_chosen: ["niche_task_chosen"],
  [FIRST_STEP_LOGIC]: ["motive_chosen"],
  // «Будем на связи»: sent by the task opened inside the installed app (standalone display).
  [APP_INSTALLED_LOGIC]: ["app_installed"],
  [ABUNDANCE_QUIZ_LOGIC]: [ABUNDANCE_QUIZ_PROOF],
  ...Object.fromEntries(DREAM_ROUNDS.map((item) => [item.logic, [DREAM_ROUND_PROOF]]))
};

const DREAM_LOGICS = new Set<string>([FIRST_STEP_LOGIC, ...DREAM_ROUNDS.map((item) => item.logic)]);

function cleanDream(input: ProgressRequest["dream"]): { dream_seen: string[]; dream_obstacle: string | null } | null {
  if (!input || typeof input !== "object") return null;
  const seen = Array.isArray(input.seen) ? input.seen.filter((item): item is string => typeof item === "string" && /^[a-z0-9-]{1,24}$/i.test(item)).slice(0, 40) : [];
  const obstacle = typeof input.obstacle === "string" && /^[a-z]{1,12}$/.test(input.obstacle) ? input.obstacle : null;
  return { dream_seen: seen, dream_obstacle: obstacle };
}

export async function POST(request: NextRequest) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const accessToken = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "Supabase server environment variables are missing." }, { status: 500 });
  }

  if (!accessToken) {
    return NextResponse.json({ error: "Sign in to record challenge progress." }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as ProgressRequest;
  const allowedProofKeys = body.verificationLogic ? PROGRESS_PROOF_KEYS[body.verificationLogic] : undefined;
  const proofKey = body.proofKey ?? allowedProofKeys?.[0];
  if (!body.verificationLogic || !proofKey) {
    return NextResponse.json({ error: "Unsupported challenge progress." }, { status: 400 });
  }

  if (!allowedProofKeys?.includes(proofKey)) {
    return NextResponse.json({ error: "Unsupported challenge proof." }, { status: 400 });
  }

  const minutesPerDay = normalizeBoundedNumber(body.minutesPerDay, 15, 720);
  const hourlyValueUsd = normalizeBoundedNumber(body.hourlyValueUsd, 1, 1000);
  if (body.verificationLogic === "attention_value_audit" && (minutesPerDay === null || hourlyValueUsd === null)) {
    return NextResponse.json({ error: "Choose valid attention values before saving the scenario." }, { status: 400 });
  }

  if (body.verificationLogic === "core_law_understood" && normalizeScore(body.score) < 4) {
    return NextResponse.json({ error: "Pass at least 4 of 5 Core law questions before saving the result." }, { status: 400 });
  }

  if (body.verificationLogic === "niche_task_chosen" && !isNicheTaskKey(body.taskKey)) {
    return NextResponse.json({ error: "Choose one of the suggested tasks." }, { status: 400 });
  }

  // Several answers are allowed; the first one stays the main motive.
  const motives = parseMotives(body.motives ?? body.motive);
  const motive = motives[0] ?? null;
  const motiveNote = typeof body.note === "string" ? body.note.trim().slice(0, MOTIVE_NOTE_MAX) : "";
  if (body.verificationLogic === FIRST_STEP_LOGIC && (!motive || (motives.includes("own") && !motiveNote))) {
    return NextResponse.json({ error: "Choose an answer or write your own." }, { status: 400 });
  }

  const supabase = createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });

  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser(accessToken);

  if (userError || !user) {
    return NextResponse.json({ error: "Session expired. Sign in again." }, { status: 401 });
  }

  const { data: challenge, error: challengeError } = await supabase
    .from("challenges")
    .select("id")
    .eq("is_active", true)
    .eq("verification_logic", body.verificationLogic)
    .order("sort_order", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (challengeError) {
    return NextResponse.json({ error: challengeError.message }, { status: 500 });
  }

  if (!challenge) {
    return NextResponse.json({ recorded: false, reason: "Challenge not found." });
  }

  const { data: existing, error: existingError } = await supabase
    .from("user_challenges")
    .select("status,verification_data")
    .eq("user_id", user.id)
    .eq("challenge_id", challenge.id)
    .maybeSingle();

  if (existingError) {
    return NextResponse.json({ error: existingError.message }, { status: 500 });
  }

  if (["attention_value_audit", "core_law_understood", "niche_task_chosen", ABUNDANCE_QUIZ_LOGIC].includes(body.verificationLogic) && !["accepted", "completed"].includes(existing?.status ?? "")) {
    return NextResponse.json({ error: "Accept the challenge before recording its proof." }, { status: 409 });
  }

  if (existing?.status === "completed") {
    return NextResponse.json({ recorded: true, status: "completed" });
  }

  // «Про изобилие» is graded once, from the first answers, on the server; a second send does not change the grade.
  const previousData = isRecord(existing?.verification_data) ? existing.verification_data : {};
  const quizGrade = body.verificationLogic === ABUNDANCE_QUIZ_LOGIC && previousData[ABUNDANCE_QUIZ_PROOF] !== true ? gradeKnowledge(body.answers) : null;
  const quizOpinions = quizGrade ? cleanOpinions(body.opinions) : null;
  if (body.verificationLogic === ABUNDANCE_QUIZ_LOGIC && !quizGrade) {
    return NextResponse.json({ recorded: true, status: existing?.status ?? "accepted", quizCorrect: Number(previousData.abundance_correct ?? 0) });
  }
  const verificationData = {
    ...previousData,
    ...(quizGrade ? { abundance_correct: quizGrade.correct, abundance_first: quizGrade.perQuestion, abundance_opinions: quizOpinions } : {}),
    [proofKey]: true,
    [`${proofKey}_at`]: new Date().toISOString(),
    ...(proofKey === "compound_quiz_passed" ? { compound_quiz_score: normalizeScore(body.score) } : {}),
    ...(body.verificationLogic === "core_law_understood" ? { core_law_score: normalizeScore(body.score) } : {}),
    ...(body.verificationLogic === "niche_task_chosen" && body.taskKey
      ? { niche_task_key: body.taskKey, niche_key: nicheKeyForTask(body.taskKey) }
      : {}),
    ...(body.verificationLogic === "attention_value_audit"
      ? { attention_minutes_per_day: minutesPerDay, attention_hourly_value_usd: hourlyValueUsd }
      : {}),
    ...(body.verificationLogic === FIRST_STEP_LOGIC ? { motive, motives } : {}),
    ...(DREAM_LOGICS.has(body.verificationLogic) ? cleanDream(body.dream) ?? {} : {})
  };
  const nextStatus = existing?.status && existing.status !== "declined" ? existing.status : "accepted";

  const { error: upsertError } = await supabase.from("user_challenges").upsert(
    {
      user_id: user.id,
      challenge_id: challenge.id,
      status: nextStatus,
      verification_data: verificationData,
      updated_at: new Date().toISOString()
    },
    { onConflict: "user_id,challenge_id" }
  );

  if (upsertError) {
    return NextResponse.json({ error: upsertError.message }, { status: 500 });
  }

  // Expedition milestones are optional for legacy challenges. A milestone is
  // settled only when this server-side proof flow has accepted the proof key;
  // the client never supplies the reward amount or completion percentage.
  const milestoneAwards: unknown[] = [];
  let motivePeers: Record<string, number> | undefined;
  const db = supabase as any;
  const { data: milestones, error: milestoneError } = await db
    .from("challenge_milestones")
    .select("milestone_key,verification_logic")
    .eq("challenge_id", challenge.id)
    .eq("is_active", true)
    .like("verification_logic", "proof:%");
  if (!milestoneError) {
    for (const milestone of (milestones ?? []) as Array<{ milestone_key?: unknown; verification_logic?: unknown }>) {
      if (milestone.verification_logic !== `proof:${proofKey}` || typeof milestone.milestone_key !== "string") continue;
      const { data: award, error: awardError } = await db.rpc("settle_user_challenge_milestone", {
        p_user_id: user.id,
        p_challenge_id: challenge.id,
        p_milestone_key: milestone.milestone_key,
        p_verified: true
      });
      if (awardError) {
        return NextResponse.json({ error: awardError.message }, { status: 500 });
      }
      if (award?.[0]) milestoneAwards.push(award[0]);
    }
  }

  if (body.verificationLogic === FIRST_STEP_LOGIC && motive) {
    // The answer lives on the profile so quests, Nova and the daily analytics can use it; it can be changed later.
    const { error: profileError } = await (supabase as any)
      .from("user_profiles")
      .update({ quest_motive: motive, quest_motives: motives, quest_motive_note: motives.includes("own") ? motiveNote : null })
      .eq("user_id", user.id);
    if (profileError) return NextResponse.json({ error: profileError.message }, { status: 500 });
    await recordProductEvent({ entityId: challenge.id, entityType: "challenge", eventName: "quest_motive_chosen", properties: { motive, motives }, source: "server", userId: user.id });
    // For the summary scene: how many others came for the same reasons. Counts only, nobody is named.
    motivePeers = await countMotivePeers(supabase, user.id, motives);
  }

  if (body.verificationLogic === "niche_task_chosen" && body.taskKey) {
    await recordProductEvent({
      entityId: challenge.id,
      entityType: "challenge",
      eventName: "niche_task_chosen",
      properties: { niche_key: nicheKeyForTask(body.taskKey), task_key: body.taskKey },
      source: "server",
      userId: user.id
    });
  }

  if (quizGrade) {
    await recordProductEvent({
      entityId: challenge.id,
      entityType: "challenge",
      eventName: "abundance_quiz_answered",
      properties: { correct: quizGrade.correct, ...Object.fromEntries(Object.entries(quizGrade.perQuestion).map(([key, right]) => [`k_${key}`, right])), ...Object.fromEntries(Object.entries(quizOpinions ?? {}).map(([key, answer]) => [`o_${key}`, answer])) },
      source: "server",
      userId: user.id
    });
  }

  return NextResponse.json({ recorded: true, status: nextStatus, milestoneAwards, ...(motivePeers ? { motivePeers } : {}), ...(quizGrade ? { quizCorrect: quizGrade.correct } : {}) });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeScore(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(5, Math.round(value))) : 0;
}

function normalizeBoundedNumber(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < min || value > max) return null;
  return Math.round(value * 100) / 100;
}

/** Other people who gave each of these answers. A failed count leaves that answer out rather than failing the save. */
async function countMotivePeers(supabase: unknown, userId: string, motives: string[]): Promise<Record<string, number>> {
  const db = supabase as any;
  const result: Record<string, number> = {};
  await Promise.all(motives.filter((motive) => (QUEST_MOTIVES as readonly string[]).includes(motive)).map(async (motive) => {
    const { count, error } = await db.from("user_profiles").select("user_id", { count: "exact", head: true }).contains("quest_motives", [motive]).neq("user_id", userId);
    if (!error) result[motive] = Number(count ?? 0);
  }));
  return result;
}
