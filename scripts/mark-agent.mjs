// Fixed-scope editorial inputs. No account impersonation, financial operations or auto-publication.
import { mentorExperiment } from "../lib/mentorExperiment.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canAcceptChallenge } from "../lib/challengeEligibility.ts";

const user = "3dbbec5f-2f5a-4004-80cd-210405e24121";
const actions = new Set(["calculate_time_to_goal", "abundance_quiz", "first_comment_posted", "first_post_published", "first_growth_post_published", "today_core_target_reached"]);
function candidates(quests, progress, level) {
  const done = new Set(progress.filter(p => p.status === "completed").map(p => p.challenge_id));
  return quests.filter(q => actions.has(q.verification_logic) && !done.has(q.id)
    && (q.unlock_at_completed ?? 0) <= done.size
    && canAcceptChallenge({ ...q, humanity_confirmed: false,
      prerequisite_completed: !q.prerequisite_challenge_id || done.has(q.prerequisite_challenge_id) }, level))
    .map(q => ({ title: q.title.ru, check: q.verification_logic, possibleCore: q.core_reward_amount }));
}

function episodeWindow(posts) {
  const live = posts.filter(p => p.feed_posts?.status === "published" && p.feed_posts.visibility === "public" && !p.feed_posts.deleted_at);
  const last = Math.max(0, ...live.map(p => p.series_order));
  const pending = posts.filter(p => p.series_order > last && p.autopost_queued && p.feed_posts?.status === "draft" && !p.feed_posts.deleted_at);
  const queued = pending.map(p => p.series_order).sort((a,b) => a-b);
  let next = last + 1;
  while (queued.includes(next)) next++;
  return { last, queued, firstGap: next, occupied: posts.some(p => p.series_order === next),
    context: [...live.sort((a,b) => b.series_order - a.series_order).slice(0,2), ...pending.filter(p => p.series_order < next).slice(0,5)]
      .sort((a,b) => a.series_order - b.series_order)
      .map(p => ({ day: p.series_order, state: p.feed_posts.status, scene: p.feed_posts.feed_post_translations.find(t => t.locale === "ru")?.body?.slice(-500) })) };
}

if (process.argv.includes("--test")) {
  const q = { id:"x", title:{ru:"test"}, verification_logic:"calculate_time_to_goal", difficulty_level:2, category:"start_path", core_reward_amount:2 };
  assert.equal(candidates([q], [], 2).length,1);
  assert.equal(candidates([q], [{challenge_id:"x",status:"completed"}], 2).length,0);
  assert.equal(candidates([q, {...q,difficulty_level:1,category:"other"}, {...q,difficulty_level:1,verification_logic:"humanity_confirmed"}], [], 1).length,0);
  const post = (day,status) => ({ series_order:day, autopost_queued:true, feed_posts:{status,visibility:"public",feed_post_translations:[]} });
  const result = episodeWindow([post(18,"published"),post(19,"draft"),post(21,"draft"),post(20,"archived")]);
  assert.equal(result.firstGap,20);
  assert.equal(result.occupied,true);
  assert.deepEqual(result.context.map(p=>p.day),[18,19]);
  console.log("Mark agent checks passed");
} else {
  const { SUPABASE_URL: base, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (!base || !key) throw Error("No database access. Do not infer results.");
  async function get(table, select, filter) {
    const url = new URL("/rest/v1/" + table, base);
    url.search = new URLSearchParams({select, ...filter});
    const r = await fetch(url, {headers:{apikey:key,Authorization:"Bearer " + key},redirect:"error",signal:AbortSignal.timeout(12000)});
    if (!r.ok) throw Error(table + " HTTP " + r.status);
    return r.json();
  }
  const own = { user_id:"eq." + user };
  const [accounts, plans, days, progress, quests, posts, settings, runs, purchases] = await Promise.all([
    get("core_accounts","balance,level",own),
    get("user_core_growth_plans","daily_additions,target_value,target_type",{...own,is_active:"eq.true"}),
    get("daily_core_accruals","accrual_date,core_before,core_after,core_amount",{...own,order:"accrual_date.desc",accrual_date:"gte.2026-12-15",limit:"1000"}),
    get("user_challenges","status,challenge_id",own),
    get("challenges","id,title,category,difficulty_level,verification_logic,prerequisite_challenge_id,core_reward_amount,wallet_reward_amount,unlock_at_completed",{is_active:"eq.true",verification_logic:"in.("+[...actions].join(",")+")",order:"path_order.asc"}),
    get("feed_system_story_metadata","series_order,autopost_queued,feed_posts(status,visibility,deleted_at,feed_post_translations(body,locale))",{series_key:"eq.mark_season",system_account_key:"eq.mark_sokolov",order:"series_order.desc",limit:"60"}),
    get("core_afterburn_settings","enabled,keep_amount",own),
    get("core_afterburn_runs","run_date,status,amount",{...own,order:"run_date.desc",limit:"1"}),
    get("core_installments","created_at,status,amount,remaining",{buyer_user_id:own.user_id,order:"created_at.desc",limit:"5"})
  ]);
  assert.equal(accounts.length,1);
  const today = new Date().toISOString().slice(0,10);
  const yesterday = new Date(Date.parse(today)-86400000).toISOString().slice(0,10);
  const { history, ...simulation } = mentorExperiment("mark", Number(accounts[0].balance), days.slice().reverse(), today);
  const [end,start] = days;
  const closed = end?.accrual_date === today && start?.accrual_date === yesterday ?
    { date:yesterday, balance:end.core_before, reinvested:start.core_amount, otherGrowth:Number((end.core_before-start.core_after).toFixed(12)) } : null;
  const schedule = readFileSync(new URL("../docs/mentors/MARK_MONTH.md",import.meta.url),"utf8").split("\n");
  const calendar = today >= "2026-12-19" && today <= "2027-01-17" ? schedule.find(s=>s.startsWith("| "+today.slice(5).split("-").reverse().join(".")+" |")) : null;
  const season = episodeWindow(posts);
  if (!season.last) throw Error("No public Mark episode found");
  console.log(JSON.stringify({today, closed, simulation, lastDemoGrant:history.at(-1)?.grant, afterburn:settings[0] ?? null, lastRun:runs[0] ?? null, purchases, now:accounts[0], plans, calendar, candidates:candidates(quests,progress,accounts[0].level), season}, null, 2));
}
