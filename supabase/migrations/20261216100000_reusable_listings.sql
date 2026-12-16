-- Reusable Market listings (founder decision 2026-12-16: free and paid offers may be one-off or reusable).
-- metadata.reusable = true on a service listing keeps it open for many buyers: every deal is independent (own escrow, own
-- accept/deliver/confirm), the listing stays active, a buyer cannot hold two open deals on it, sales are counted on completion.
-- One-off listings behave exactly as before.

alter table public.marketplace_deals add column if not exists reusable boolean not null default false;

drop index if exists public.marketplace_deals_open_listing_unique_idx;
create unique index if not exists marketplace_deals_open_listing_unique_idx
  on public.marketplace_deals (listing_id)
  where status not in ('completed', 'cancelled', 'expired', 'refunded') and not reusable;

create or replace function public.marketplace_release_escrow(
  p_deal_id uuid,
  p_actor_user_id uuid,
  p_event_type text default 'completed'
) returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_deal public.marketplace_deals%rowtype;
  v_escrow public.marketplace_escrows%rowtype;
  v_seller_wallet public.wallet_accounts%rowtype;
  v_next_seller_balance numeric(30, 12);
  v_now timestamptz := now();
begin
  select * into v_deal from public.marketplace_deals where id = p_deal_id for update;
  if not found then return jsonb_build_object('error', 'Deal not found.'); end if;
  select * into v_escrow from public.marketplace_escrows where deal_id = p_deal_id for update;
  if not found then return jsonb_build_object('error', 'Deal escrow not found.'); end if;
  if v_escrow.status = 'released' then
    return jsonb_build_object('deal_id', p_deal_id, 'status', 'completed', 'idempotent', true);
  end if;
  if v_escrow.status <> 'held' then return jsonb_build_object('error', 'Escrow is not held.'); end if;
  if v_deal.status not in ('delivered', 'accepted', 'completed', 'disputed') then
    return jsonb_build_object('error', 'Deal is not releasable.');
  end if;

  select * into v_seller_wallet from public.wallet_accounts where user_id = v_deal.seller_user_id for update;
  if not found then return jsonb_build_object('error', 'Seller wallet not found.'); end if;
  v_next_seller_balance := v_seller_wallet.balance + v_deal.price_amount;
  update public.wallet_accounts set balance = v_next_seller_balance, updated_at = v_now where user_id = v_deal.seller_user_id;
  insert into public.wallet_ledger (
    user_id, direction, amount, currency_code, operation_type, source_type, source_id,
    counterparty_user_id, balance_after, idempotency_key, metadata
  ) values (
    v_deal.seller_user_id, 'credit', v_deal.price_amount, v_deal.currency_code, 'marketplace_payment',
    'marketplace_deal', v_deal.id, v_deal.buyer_user_id, v_next_seller_balance,
    'marketplace:' || v_deal.id::text || ':release:seller', jsonb_build_object('deal_id', v_deal.id)
  ) on conflict (idempotency_key) where idempotency_key is not null do nothing;
  update public.marketplace_escrows
    set status = 'released', release_idempotency_key = 'marketplace:' || v_deal.id::text || ':release:seller', released_at = v_now
    where deal_id = v_deal.id;
  update public.marketplace_deals
    set status = 'completed', completed_at = coalesce(completed_at, v_now), resolved_at = case when p_event_type = 'completed' then null else v_now end, resolution = case when p_event_type = 'completed' then null else 'release_to_seller' end, updated_at = v_now
    where id = v_deal.id;
  update public.marketplace_listings set status = case when v_deal.reusable then status else 'sold' end, sales_count = sales_count + 1, sold_at = case when v_deal.reusable then sold_at else coalesce(sold_at, v_now) end, updated_at = v_now where id = v_deal.listing_id;
  update public.user_artifacts set user_id = v_deal.buyer_user_id, locked_by_deal_id = null, updated_at = v_now where id = v_deal.artifact_id and v_deal.artifact_id is not null;
  insert into public.marketplace_deal_events (deal_id, actor_user_id, actor_type, event_type, metadata)
    values (v_deal.id, p_actor_user_id, case when p_actor_user_id is null then 'system' else 'user' end, p_event_type, jsonb_build_object('amount', v_deal.price_amount));
  if p_event_type <> 'completed' then
    insert into public.marketplace_deal_events (deal_id, actor_user_id, actor_type, event_type, metadata)
      values (v_deal.id, p_actor_user_id, case when p_actor_user_id is null then 'system' else 'user' end, 'completed', jsonb_build_object('amount', v_deal.price_amount));
  end if;
  return jsonb_build_object('deal_id', v_deal.id, 'status', 'completed', 'idempotent', false);
end;
$$;


create or replace function public.create_marketplace_deal_with_key(
  p_listing_id uuid,
  p_buyer_user_id uuid,
  p_idempotency_key text
) returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_listing public.marketplace_listings%rowtype;
  v_artifact public.user_artifacts%rowtype;
  v_buyer_wallet public.wallet_accounts%rowtype;
  v_seller_wallet public.wallet_accounts%rowtype;
  v_deal_id uuid;
  v_now timestamptz := now();
  v_next_buyer_balance numeric(30, 12);
  v_next_seller_balance numeric(30, 12);
  v_delivery_due timestamptz;
  v_existing public.marketplace_deals%rowtype;
  v_reusable boolean;
begin
  if nullif(trim(p_idempotency_key), '') is null then raise exception 'Idempotency key is required.'; end if;
  select * into v_existing from public.marketplace_deals where buyer_user_id = p_buyer_user_id and idempotency_key = trim(p_idempotency_key) limit 1;
  if found then return jsonb_build_object('deal_id', v_existing.id, 'status', v_existing.status, 'idempotent', true); end if;
  select * into v_listing from public.marketplace_listings where id = p_listing_id for update;
  if not found then return jsonb_build_object('error', 'Listing not found.'); end if;
  select * into v_existing
    from public.marketplace_deals
    where buyer_user_id = p_buyer_user_id and idempotency_key = trim(p_idempotency_key)
    limit 1;
  if found then return jsonb_build_object('deal_id', v_existing.id, 'status', v_existing.status, 'idempotent', true); end if;
  v_reusable := coalesce((v_listing.metadata ->> 'reusable')::boolean, false) and v_listing.listing_kind <> 'digital_asset';
  if v_listing.status <> 'active' then return jsonb_build_object('error', 'Listing is not active.'); end if;
  if v_listing.seller_user_id = p_buyer_user_id then return jsonb_build_object('error', 'Cannot buy your own item.'); end if;
  if v_reusable and exists (select 1 from public.marketplace_deals where listing_id = p_listing_id and buyer_user_id = p_buyer_user_id and status not in ('completed', 'cancelled', 'expired', 'refunded')) then return jsonb_build_object('error', 'You already have an open deal on this listing.'); end if;
  if not v_reusable and exists (select 1 from public.marketplace_deals where listing_id = p_listing_id and status not in ('completed', 'cancelled', 'expired', 'refunded')) then return jsonb_build_object('error', 'A deal is already open for this listing.'); end if;
  if v_listing.artifact_id is not null then
    select * into v_artifact from public.user_artifacts where id = v_listing.artifact_id for update;
    if not found or v_artifact.user_id <> v_listing.seller_user_id or not v_artifact.transferable or v_artifact.locked_by_deal_id is not null then return jsonb_build_object('error', 'The listed item is not transferable.'); end if;
  end if;
  perform 1
  from public.wallet_accounts
  where user_id in (p_buyer_user_id, v_listing.seller_user_id)
  order by user_id
  for update;
  select * into v_buyer_wallet from public.wallet_accounts where user_id = p_buyer_user_id for update;
  if not found then return jsonb_build_object('error', 'Buyer wallet not found.'); end if;
  if v_buyer_wallet.balance < v_listing.price_amount then return jsonb_build_object('error', 'Buyer has insufficient wallet balance.'); end if;
  v_next_buyer_balance := v_buyer_wallet.balance - v_listing.price_amount;
  insert into public.marketplace_deals (
    listing_id, seller_user_id, buyer_user_id, artifact_id, price_amount, currency_code,
    terms_json, terms_hash, status, buyer_accepted_terms_hash, buyer_accepted_at, escrow_held_at,
    expires_at, delivery_due_at, idempotency_key, created_at, updated_at, reusable
  ) values (
    p_listing_id, v_listing.seller_user_id, p_buyer_user_id, v_listing.artifact_id,
    v_listing.price_amount, v_listing.currency_code, v_listing.terms_json, v_listing.terms_hash,
    case when v_listing.listing_kind = 'digital_asset' then 'completed' else 'awaiting_seller' end,
    v_listing.terms_hash, v_now, v_now,
    v_now + interval '24 hours',
    case when v_listing.listing_kind = 'digital_asset' then null else v_now + (coalesce(v_listing.fulfillment_days, 7) || ' days')::interval end,
    trim(p_idempotency_key), v_now, v_now, v_reusable
  ) on conflict (buyer_user_id, idempotency_key) where idempotency_key is not null do nothing returning id into v_deal_id;
  if v_deal_id is null then
    select * into v_existing
      from public.marketplace_deals
      where buyer_user_id = p_buyer_user_id and idempotency_key = trim(p_idempotency_key)
      limit 1;
    if found then return jsonb_build_object('deal_id', v_existing.id, 'status', v_existing.status, 'idempotent', true); end if;
    return jsonb_build_object('error', 'Deal idempotency conflict.');
  end if;
  if v_listing.listing_kind = 'digital_asset' then
    update public.marketplace_deals set completed_at = v_now where id = v_deal_id;
  end if;
  update public.marketplace_listings set status = case when v_listing.listing_kind = 'digital_asset' then 'sold' when v_reusable then v_listing.status else 'reserved' end, sales_count = case when v_listing.listing_kind = 'digital_asset' then sales_count + 1 else sales_count end, sold_at = case when v_listing.listing_kind = 'digital_asset' then v_now else null end, updated_at = v_now where id = p_listing_id;
  if v_listing.artifact_id is not null then update public.user_artifacts set locked_by_deal_id = v_deal_id, updated_at = v_now where id = v_listing.artifact_id; end if;
  update public.wallet_accounts set balance = v_next_buyer_balance, updated_at = v_now where user_id = p_buyer_user_id;
  insert into public.wallet_ledger (user_id, direction, amount, currency_code, operation_type, source_type, source_id, counterparty_user_id, balance_after, idempotency_key, metadata)
    values (p_buyer_user_id, 'debit', v_listing.price_amount, v_listing.currency_code, 'marketplace_escrow_hold', 'marketplace_deal', v_deal_id, v_listing.seller_user_id, v_next_buyer_balance, 'marketplace:' || v_deal_id::text || ':hold:buyer', jsonb_build_object('deal_id', v_deal_id));
  insert into public.marketplace_escrows (deal_id, hold_idempotency_key)
    values (v_deal_id, 'marketplace:' || v_deal_id::text || ':hold:buyer');
  insert into public.marketplace_deal_events (deal_id, actor_user_id, actor_type, event_type, metadata) values (v_deal_id, p_buyer_user_id, 'user', 'created', jsonb_build_object('listing_id', p_listing_id));
  insert into public.marketplace_deal_events (deal_id, actor_user_id, actor_type, event_type, metadata) values (v_deal_id, p_buyer_user_id, 'user', 'buyer_accepted', jsonb_build_object('terms_hash', v_listing.terms_hash));
  insert into public.marketplace_deal_events (deal_id, actor_user_id, actor_type, event_type, metadata) values (v_deal_id, p_buyer_user_id, 'user', 'escrow_held', jsonb_build_object('amount', v_listing.price_amount));
  if v_listing.listing_kind = 'digital_asset' then
    select * into v_seller_wallet from public.wallet_accounts where user_id = v_listing.seller_user_id for update;
    if not found then raise exception 'Seller wallet not found.'; end if;
    v_next_seller_balance := v_seller_wallet.balance + v_listing.price_amount;
    update public.wallet_accounts set balance = v_next_seller_balance, updated_at = v_now where user_id = v_listing.seller_user_id;
    insert into public.wallet_ledger (user_id, direction, amount, currency_code, operation_type, source_type, source_id, counterparty_user_id, balance_after, idempotency_key, metadata)
      values (v_listing.seller_user_id, 'credit', v_listing.price_amount, v_listing.currency_code, 'marketplace_payment', 'marketplace_deal', v_deal_id, p_buyer_user_id, v_next_seller_balance, 'marketplace:' || v_deal_id::text || ':release:seller', jsonb_build_object('deal_id', v_deal_id));
    update public.marketplace_escrows set status = 'released', release_idempotency_key = 'marketplace:' || v_deal_id::text || ':release:seller', released_at = v_now where deal_id = v_deal_id;
    update public.user_artifacts set user_id = p_buyer_user_id, locked_by_deal_id = null, updated_at = v_now where id = v_listing.artifact_id;
    insert into public.marketplace_deal_events (deal_id, actor_user_id, actor_type, event_type, metadata) values (v_deal_id, p_buyer_user_id, 'user', 'completed', jsonb_build_object('amount', v_listing.price_amount));
  end if;
  return jsonb_build_object('deal_id', v_deal_id, 'status', case when v_listing.listing_kind = 'digital_asset' then 'completed' else 'awaiting_seller' end, 'idempotent', false);
end;
$$;
