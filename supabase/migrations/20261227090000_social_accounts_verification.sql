-- Social accounts in the profile (Evgen 2026-12-27): a person's TikTok, X, Telegram, YouTube… are rows of
-- user_profile_links with link_type 'social:<platform>'. The server marks one as the person's own after it reads
-- their proof code in a post or description on the network itself (lib/socialAccountsServer.ts). Only the server
-- (service role) can set or keep the mark: a person's own insert gets none, and changing the address drops it.

alter table public.user_profile_links
  add column if not exists verified_at timestamptz,
  add column if not exists verified_proof_url text;

create or replace function public.guard_profile_link_verification()
returns trigger
language plpgsql
as $$
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.verified_at := null;
    new.verified_proof_url := null;
  elsif new.url is distinct from old.url or new.link_type is distinct from old.link_type then
    new.verified_at := null;
    new.verified_proof_url := null;
  else
    new.verified_at := old.verified_at;
    new.verified_proof_url := old.verified_proof_url;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_profile_link_verification on public.user_profile_links;
create trigger guard_profile_link_verification
before insert or update on public.user_profile_links
for each row execute function public.guard_profile_link_verification();

create unique index if not exists user_profile_links_one_social_per_platform_idx
on public.user_profile_links (user_id, link_type)
where link_type like 'social:%';
