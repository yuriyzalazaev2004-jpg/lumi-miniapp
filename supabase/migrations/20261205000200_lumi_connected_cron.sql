begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;
do $$
begin
  if not exists(select 1 from vault.decrypted_secrets where name='lumi_connected_cron') then
    perform vault.create_secret(replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''),
      'lumi_connected_cron','Private credential for the timed LUMI reminder dispatcher');
  end if;
end;
$$;
create function public.lumi_timed_claim_authorized(p_secret text)
returns table(telegram_id text,event_key text) language plpgsql security definer set search_path='' as $$
begin
  if p_secret is null or p_secret !~ '^[a-f0-9]{64}$' or
    not exists(select 1 from vault.decrypted_secrets as s where s.name='lumi_connected_cron' and s.decrypted_secret=p_secret)
  then raise exception 'invalid_cron_secret'; end if;
  return query select d.telegram_id,d.event_key from public.lumi_timed_claim() d;
end;
$$;
revoke all on function public.lumi_timed_claim_authorized(text) from public, anon, authenticated;
grant execute on function public.lumi_timed_claim_authorized(text) to service_role;
-- The scheduled statement never contains the credential itself and does not target legacy jobs.
do $$
begin
  perform cron.schedule('lumi-connected-reminders','* * * * *',$job$
    select net.http_post(
      url := 'https://umdoukuwhnzdywytcmun.supabase.co/functions/v1/lumi-connected',
      headers := jsonb_build_object('Content-Type','application/json','x-lumi-cron',decrypted_secret),
      body := '{"action":"dispatch"}'::jsonb,
      timeout_milliseconds := 12000
    ) from vault.decrypted_secrets where name='lumi_connected_cron';
  $job$);
end;
$$;
commit;
