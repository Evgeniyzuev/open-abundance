-- Personal payment links (/pay/@nick): the recipient of a Wallet -> Wallet transfer now gets one clear notice
-- from the app ("Перевод получен: <sender>: $5 · <message>", event wallet.transfer_received; a paid payment
-- request keeps its own "Запрос оплачен"). The generic "Wallet updated" notice for that same credit is skipped so
-- the recipient does not get two pushes. Every other ledger row notifies as before.
create or replace function public.notify_wallet_ledger_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.operation_type = 'internal_turnover_fee' then return new; end if;
  if new.operation_type = 'wallet_transfer' and new.source_type = 'wallet_transfer' and new.direction = 'credit' then
    return new;
  end if;
  perform public.create_notification_event(
    'wallet.' || new.operation_type,
    'wallet',
    new.source_type,
    coalesce(new.source_id::text, new.id::text),
    'Wallet updated',
    'A Wallet operation was recorded.',
    '/?view=wallet.wallet',
    array[new.user_id],
    'wallet-ledger:' || new.id,
    jsonb_build_object('direction', new.direction, 'operationType', new.operation_type)
  );
  return new;
end;
$$;
