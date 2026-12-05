begin;
-- Keep this set aligned with the verified lumi-sync Edge Function and DATA_KEYS.
create or replace function public.lumi_write_data(
  p_telegram_id bigint, p_data_key text, p_data_value jsonb, p_expected_version bigint
)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare v_version bigint;
begin
  if p_data_key is null or p_data_key not in (
    'lumi-items','lumi-kitchen-plans-v1','lumi-kitchen-catalog-v1',
    'lumi-kitchen-shopping-v1','lumi-sport-groups-v1','lumi-body-metrics-v1',
    'lumi-cycle-periods-v1','lumi-cycle-settings-v1','lumi-cycle-notes-v1',
    'lumi-cycle-confirmations-v1','lumi-habits-v1','lumi-goals-v1',
    'lumi-reminder-settings-v1','lumi60-savings','lumi60-limits',
    'lumi60-pantry','lumi60-recipes','lumi60-training','lumi60-sessions',
    'lumi60-shared','lumi60-challenges','lumi60-shopping','lumi60-programs',
    'lumi60-shared-drafts'
  ) then raise exception 'Invalid data key'; end if;
  insert into public.lumi_user_data(telegram_id,data_key,data_value,version)
  values(p_telegram_id,p_data_key,p_data_value,1)
  on conflict(telegram_id,data_key) do update
  set data_value=excluded.data_value,version=lumi_user_data.version+1,updated_at=now()
  where lumi_user_data.version=p_expected_version
  returning version into v_version;
  if v_version is null then return jsonb_build_object('ok',false,'conflict',true);end if;
  return jsonb_build_object('ok',true,'version',v_version);
end $function$;
revoke all on function public.lumi_write_data(bigint,text,jsonb,bigint) from public,anon,authenticated;
grant execute on function public.lumi_write_data(bigint,text,jsonb,bigint) to service_role;
-- Exercise real writes and version conflicts against an impossible Telegram ID.
-- The inner transaction always rolls back the probe records, even on success.
do $verify$
declare probe bigint:=9223372036854775806;
declare k text;
declare result jsonb;
begin
  if exists(select 1 from public.lumi_user_data where telegram_id=probe)
    then raise exception 'Probe ID is unexpectedly in use'; end if;
  begin
    foreach k in array array['lumi-habits-v1','lumi-goals-v1','lumi-reminder-settings-v1','lumi60-savings','lumi-items'] loop
      result:=public.lumi_write_data(probe,k,'[]'::jsonb,0);
      if result is distinct from '{"ok":true,"version":1}'::jsonb then raise exception 'LUMI sync insert probe failed'; end if;
      result:=public.lumi_write_data(probe,k,'[2]'::jsonb,0);
      if result is distinct from '{"ok":false,"conflict":true}'::jsonb then raise exception 'LUMI sync conflict probe failed'; end if;
      result:=public.lumi_write_data(probe,k,'[1]'::jsonb,1);
      if result is distinct from '{"ok":true,"version":2}'::jsonb then raise exception 'LUMI sync update probe failed'; end if;
    end loop;
    raise sqlstate 'L0001';
  exception when sqlstate 'L0001' then null;
  end;
  if exists(select 1 from public.lumi_user_data where telegram_id=probe)
    then raise exception 'LUMI sync probe rollback failed'; end if;
end $verify$;
commit;
