-- Dormant accounts: after 365 days without any sign of the person, the daily accrual is fully reinvested into Core.
-- Founder decision 2026-12-20 (docs/SOVEREIGN_TREASURY_PLAN.md, section 5): Core of a departed member stays and keeps
-- growing, but its Wallet share must not grow reserve liabilities. The person's own reinvest_percent is not changed,
-- so it applies again from the first night after they come back.

create or replace function public.is_core_account_dormant(p_user_id uuid, p_days integer default 365)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    (select u.last_sign_in_at from auth.users u where u.id = p_user_id),
    (select u.created_at from auth.users u where u.id = p_user_id),
    (select max(e.occurred_at) from public.product_events e where e.user_id = p_user_id)
  ) < now() - make_interval(days => p_days);
$$;

revoke all on function public.is_core_account_dormant(uuid, integer) from public, anon, authenticated;

create or replace function public.run_daily_core_accrual(
  p_accrual_date date default ((now() at time zone 'utc')::date)
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  account record;
  daily_rate constant numeric(12, 10) := 0.0006330000;
  gross_amount numeric(30, 12);
  distributable_amount numeric(30, 12);
  recovery_amount numeric(30, 12);
  recovery_result jsonb;
  installment_amount numeric(30, 12);
  core_amount numeric(30, 12);
  wallet_amount numeric(30, 12);
  obligation_id uuid;
  effective_reinvest numeric;
  inserted boolean;
begin
  perform public.refresh_core_emission_safety();
  if exists (select 1 from public.core_redemption_controls where id = true and system_emissions_paused) then return; end if;
  for account in
    select core.user_id, core.balance, core.reinvest_percent
    from public.core_accounts core
    where not exists (
      select 1 from public.core_redemption_requests request
      where request.user_id = core.user_id and request.status in ('requested', 'reserved', 'processing', 'paid', 'failed')
    )
    order by core.user_id
  loop
    if exists (select 1 from public.daily_core_accruals existing where existing.accrual_date = p_accrual_date and existing.user_id = account.user_id) then continue; end if;
    gross_amount := round(account.balance * daily_rate, 12);
    recovery_result := public.p2p_apply_core_recovery(account.user_id, gross_amount, 'daily-core:' || p_accrual_date::text || ':' || account.user_id::text);
    recovery_amount := round(coalesce((recovery_result->>'withheldAmount')::numeric, 0), 12);
    distributable_amount := gross_amount - recovery_amount;
    installment_amount := public.apply_core_installment_repayment(account.user_id, distributable_amount, 'daily-core:' || p_accrual_date::text || ':' || account.user_id::text);
    distributable_amount := distributable_amount - installment_amount;
    -- A year without any sign of the person: the whole share goes to Core, so Wallet liabilities do not pile up.
    effective_reinvest := case when public.is_core_account_dormant(account.user_id) then 100 else account.reinvest_percent end;
    core_amount := round(distributable_amount * (effective_reinvest / 100), 12);
    wallet_amount := distributable_amount - core_amount;

    insert into public.core_accrual_obligations (
      accrual_date, user_id, core_before, daily_rate, expected_gross_amount,
      expected_core_amount, expected_wallet_amount, expected_p2p_recovery_amount
    ) values (
      p_accrual_date, account.user_id, account.balance, daily_rate, gross_amount,
      core_amount, wallet_amount, recovery_amount
    )
    on conflict (accrual_date, user_id) do nothing;
    select id into obligation_id from public.core_accrual_obligations where accrual_date = p_accrual_date and user_id = account.user_id;

    inserted := false;
    insert into public.daily_core_accruals (
      accrual_date, user_id, core_before, daily_rate, gross_amount, reinvest_percent,
      core_amount, wallet_amount, core_after, obligation_id, p2p_recovery_amount, installment_amount
    ) values (
      p_accrual_date, account.user_id, account.balance, daily_rate, gross_amount, effective_reinvest,
      core_amount, wallet_amount, account.balance + core_amount, obligation_id, recovery_amount, installment_amount
    )
    on conflict (accrual_date, user_id) do nothing returning true into inserted;

    if coalesce(inserted, false) then
      update public.core_accrual_obligations set status = case when status = 'breached' then status else 'settled' end,
        settled_at = coalesce(settled_at, now()), updated_at = now() where id = obligation_id;
      if core_amount > 0 then update public.core_accounts set balance = balance + core_amount, updated_at = now() where user_id = account.user_id; end if;
      if wallet_amount > 0 then update public.wallet_accounts set balance = balance + wallet_amount, updated_at = now() where user_id = account.user_id; end if;
    end if;
  end loop;
end;
$$;

