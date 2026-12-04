begin;
create table public.lumi_timed_cron_ticks (minute_slot bigint primary key);
alter table public.lumi_timed_cron_ticks enable row level security;
revoke all on table public.lumi_timed_cron_ticks from public,anon,authenticated;
create or replace function public.lumi_timed_claim_authorized(p_secret text)
returns table(telegram_id text,event_key text) language plpgsql security definer set search_path='' as $$
declare current_slot bigint:=floor(extract(epoch from clock_timestamp())/60)::bigint;
declare valid_slot bigint;
begin
  if p_secret is null or p_secret !~ '^[a-f0-9]{64}$' then raise exception 'invalid_cron_secret'; end if;
  select slot into valid_slot
    from vault.decrypted_secrets s cross join (values(current_slot),(current_slot-1)) as candidate(slot)
    where s.name='lumi_connected_cron'
    and encode(extensions.hmac('lumi-connected-dispatch:'||slot::text,s.decrypted_secret,'sha256'),'hex')=p_secret;
  if valid_slot is null then raise exception 'invalid_cron_secret'; end if;
  delete from public.lumi_timed_cron_ticks where minute_slot < current_slot-5;
  insert into public.lumi_timed_cron_ticks(minute_slot) values(valid_slot) on conflict do nothing;
  if found then
    return query select d.telegram_id,d.event_key from public.lumi_timed_claim() d;
  end if;
end;
$$;
revoke all on function public.lumi_timed_claim_authorized(text) from public,anon,authenticated;
grant execute on function public.lumi_timed_claim_authorized(text) to service_role;
do $$
declare secret_id uuid;
begin
  select id into secret_id from vault.decrypted_secrets where name='lumi_connected_cron';
  if secret_id is null then raise exception 'LUMI scheduler is not configured'; end if;
  -- Invalidate any previous credentials already in the transport.
  perform vault.update_secret(secret_id,replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''));
  perform cron.schedule('lumi-connected-reminders','* * * * *',$job$
    select net.http_post(
      url := 'https://umdoukuwhnzdywytcmun.supabase.co/functions/v1/lumi-connected',
      headers := jsonb_build_object('Content-Type','application/json','x-lumi-cron',
        encode(extensions.hmac('lumi-connected-dispatch:'||floor(extract(epoch from clock_timestamp())/60)::bigint::text,s.decrypted_secret,'sha256'),'hex')),
      body := '{"action":"dispatch"}'::jsonb,
      timeout_milliseconds := 12000
    ) from vault.decrypted_secrets s where s.name='lumi_connected_cron';
  $job$);
end;
$$;
commit;
