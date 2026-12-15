-- Free Market listings (founder decision 2026-12-15): help, gifts and free services have price 0. A deal on a free listing
-- moves no money: the zero-amount wallet rows of the escrow functions are skipped by a trigger, so the existing
-- accept/deliver/confirm flow works unchanged. Free deals do not count towards rewards (checked in the app) and give no
-- trust points (trust v2 already treats price <= 0 as unsupported).

do $$
declare
  c record;
begin
  for c in
    select conrelid::regclass as table_name, conname
    from pg_constraint
    where contype = 'c'
      and conrelid in ('public.marketplace_listings'::regclass, 'public.marketplace_deals'::regclass)
      and pg_get_constraintdef(oid) ~ 'price_amount > \(?0'
  loop
    execute format('alter table %s drop constraint %I', c.table_name, c.conname);
  end loop;
end;
$$;

alter table public.marketplace_listings
  add constraint marketplace_listings_price_amount_check check (price_amount >= 0);
alter table public.marketplace_deals
  add constraint marketplace_deals_price_amount_check check (price_amount >= 0);

create or replace function public.skip_zero_marketplace_ledger()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.amount = 0 and new.operation_type like 'marketplace\_%' then
    return null;
  end if;
  return new;
end;
$$;

drop trigger if exists skip_zero_marketplace_ledger on public.wallet_ledger;
create trigger skip_zero_marketplace_ledger
  before insert on public.wallet_ledger
  for each row execute function public.skip_zero_marketplace_ledger();
