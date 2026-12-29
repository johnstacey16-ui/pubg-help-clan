create or replace function public.purge_removed_clan_profile()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare
  prefix text := 'pubg:v1:' || old.platform || '/players/' || old.pubg_account_id;
begin
  if tg_op = 'UPDATE' then
    if new.is_clan_member is not false then return null; end if;
    delete from public.player_import_queue where id = old.id and is_clan_member is false;
  end if;
  if exists (select from public.player_import_queue
             where pubg_account_id = old.pubg_account_id and platform = old.platform) then
    return null;
  end if;
  delete from public.web_refresh_guard
    where scope = 'player:' || old.platform || ':' || lower(old.gamertag);
  if nullif(old.pubg_account_id,'') is null then return null; end if;
  delete from public.pubg_endpoint_cache
    where cache_key = prefix or starts_with(cache_key,prefix || '/')
       or cache_key = 'clan:strikes:v1:' || old.platform || '/' || old.pubg_account_id
       or (starts_with(cache_key,'web:kill-rivalry:v1:') and split_part(cache_key,':',-1) = old.pubg_account_id);
  delete from public.matches m using public.players p
    where m.player_id = p.id and p.platform = old.platform and p.pubg_account_id = old.pubg_account_id;
  -- Player snapshots, details, archive links and sync jobs cascade from players.
  delete from public.players where platform = old.platform and pubg_account_id = old.pubg_account_id;
  return null;
end;
$$;
revoke all on function public.purge_removed_clan_profile() from public, anon, authenticated;
create trigger purge_removed_clan_profile
after update of is_clan_member or delete on public.player_import_queue
for each row when (old.is_clan_member is true)
execute function public.purge_removed_clan_profile();
