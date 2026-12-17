-- Vercel CPU budget, second pass (Evgen, 2026-12-07: Hobby plan, 4 CPU-hours a month). Measured over ~13 hours, 90% of
-- Active CPU went to four pg_cron jobs, not to people: the USDT and TON safety scans, the coordinator nudges and the
-- treasury check. This migration makes them rarer:
--   * safety deposit scan, run when nobody is depositing: every 30 minutes instead of 15
--     (TON and USDT: 192 -> 96 calls a day at most). Fast 15-second scans while a person is depositing
--     (boost_deposit_scan) or a deposit is crediting stay as they were. Scans are cursor based, so nothing is missed:
--     a payment sent without the app open is credited within ~30 minutes instead of ~15;
--   * coordinator nudges: every 3 hours instead of hourly (24 -> 8 calls a day). Nudges go out in the person's
--     10:00-19:00, so a 3-hour step still reaches everyone that day;
--   * treasury coverage check and reserve guard: every 3 hours instead of hourly (24 -> 8 calls a day). The hours are
--     02, 05, 08 ... UTC, so the daily digest (due after 05:00 UTC) still goes out at 05:07 UTC.

CREATE OR REPLACE FUNCTION public.run_ton_deposit_pipeline()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  -- pg_cron ticks every 15 seconds; this is true on one tick every 30 minutes.
  v_safety_tick boolean := extract(minute from now())::int % 30 = 0 and extract(second from now()) < 15;
  v_ton_fast boolean;
  v_usdt_fast boolean;
begin
  perform pg_advisory_xact_lock(hashtext('open-abundance-ton-deposit-pipeline'));

  v_ton_fast := exists (
    select 1 from public.deposit_scan_boosts where asset_code = 'TON' and boosted_until > now()
  ) or exists (
    select 1
    from public.ton_deposit_invoices
    where status in ('detected', 'finalizing', 'confirmed_pending_credit', 'awaiting_rate')
      and updated_at > now() - interval '1 hour'
  );

  if v_ton_fast or v_safety_tick then
    perform public.dispatch_ton_deposit_scan();
  end if;

  if exists (
    select 1
    from public.ton_deposit_settlement_retries
    where (
      status = 'pending'
      and next_attempt_at <= now()
    ) or (
      status = 'processing'
      and locked_at < now() - interval '2 minutes'
    )
  ) then
    perform public.dispatch_ton_deposit_settlement();
  end if;

  v_usdt_fast := exists (
    select 1 from public.deposit_scan_boosts where asset_code = 'USDT' and boosted_until > now()
  ) or exists (
    select 1
    from public.ton_usdt_deposit_invoices
    where status in ('detected', 'finalizing', 'confirmed_pending_credit', 'awaiting_rate')
      and expires_at > now()
      and updated_at > now() - interval '1 hour'
  );

  if v_usdt_fast or (
    v_safety_tick
    and (
      exists (
        select 1
        from public.ton_usdt_deposit_invoices
        where status in ('waiting', 'detected', 'finalizing', 'confirmed_pending_credit', 'awaiting_rate')
          and expires_at > now()
      )
      or exists (select 1 from public.ton_usdt_bound_senders)
    )
  ) then
    perform public.dispatch_ton_usdt_deposit_scan();
  end if;

  if exists (
    select 1
    from public.ton_usdt_deposit_settlement_retries
    where (
      status = 'pending'
      and next_attempt_at <= now()
    ) or (
      status = 'processing'
      and locked_at < now() - interval '2 minutes'
    )
  ) then
    perform public.dispatch_ton_usdt_deposit_settlement();
  end if;
end;
$function$;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'open-abundance-coordinator-nudges-hourly') then
    perform cron.unschedule('open-abundance-coordinator-nudges-hourly');
  end if;
  if exists (select 1 from cron.job where jobname = 'open-abundance-coordinator-nudges') then
    perform cron.unschedule('open-abundance-coordinator-nudges');
  end if;
  perform cron.schedule(
    'open-abundance-coordinator-nudges',
    '5 */3 * * *',
    'select public.dispatch_coordinator_nudges();'
  );

  if exists (select 1 from cron.job where jobname = 'open-abundance-treasury-coverage-check') then
    perform cron.unschedule('open-abundance-treasury-coverage-check');
  end if;
  perform cron.schedule(
    'open-abundance-treasury-coverage-check',
    '7 2-23/3 * * *',
    'select public.dispatch_treasury_coverage_check();'
  );
end;
$$;
