begin;
create table public.lumi_connected_profiles (
  telegram_id text primary key check (telegram_id ~ '^[1-9][0-9]{0,15}$'),
  name text not null default '' check (char_length(name) <= 40),
  photo text not null default '' check (octet_length(photo) <= 150000),
  updated_at timestamptz not null default now()
);
create table public.lumi_friend_challenges (
  id uuid primary key default gen_random_uuid(),
  invite_code uuid unique not null default gen_random_uuid(),
  owner_id text not null,
  title text not null check (char_length(title) between 1 and 60),
  start_day date not null default ((now() at time zone 'UTC')::date + 1),
  end_day date not null default ((now() at time zone 'UTC')::date + 7),
  created_at timestamptz not null default now()
);
create table public.lumi_friend_members (
  challenge_id uuid not null references public.lumi_friend_challenges(id) on delete cascade,
  telegram_id text not null,
  nickname text not null check (char_length(nickname) between 1 and 30),
  joined_at timestamptz not null default now(),
  primary key (challenge_id, telegram_id)
);
create index lumi_friend_members_user_idx on public.lumi_friend_members(telegram_id,challenge_id);
create table public.lumi_timed_deliveries (
  telegram_id text not null,
  event_key text not null check (char_length(event_key) <= 220),
  due_at timestamptz not null,
  event_at timestamptz not null check (event_at > due_at),
  planned_at timestamptz not null default now(),
  claimed_at timestamptz,
  outcome text check(outcome in ('sent','failed','uncertain')),
  primary key(telegram_id,event_key)
);
create index lumi_timed_deliveries_due_idx on public.lumi_timed_deliveries(due_at) where claimed_at is null;
alter table public.lumi_connected_profiles enable row level security;
alter table public.lumi_friend_challenges enable row level security;
alter table public.lumi_friend_members enable row level security;
alter table public.lumi_timed_deliveries enable row level security;
revoke all on public.lumi_connected_profiles, public.lumi_friend_challenges, public.lumi_friend_members, public.lumi_timed_deliveries from public, anon, authenticated;
grant select,insert,update,delete on public.lumi_connected_profiles, public.lumi_friend_challenges, public.lumi_friend_members, public.lumi_timed_deliveries to service_role;
create function public.lumi_challenge_create(p_user text,p_title text,p_nick text)
returns uuid language plpgsql set search_path='' as $$
declare v_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('lumi-circle:'||p_user,0));
  if (select count(*) from public.lumi_friend_challenges where owner_id=p_user and end_day >= (now() at time zone 'UTC')::date) >= 5 then
    raise exception 'challenge_limit';
  end if;
  insert into public.lumi_friend_challenges(owner_id,title) values(p_user,p_title) returning id into v_id;
  insert into public.lumi_friend_members(challenge_id,telegram_id,nickname) values(v_id,p_user,p_nick);
  return v_id;
end;
$$;
create function public.lumi_challenge_join(p_user text,p_code uuid,p_nick text)
returns uuid language plpgsql set search_path='' as $$
declare v_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('lumi-circle:'||p_user,0));
  select id into v_id from public.lumi_friend_challenges
    where invite_code=p_code and end_day >= (now() at time zone 'UTC')::date for update;
  if v_id is null then raise exception 'invalid_invite'; end if;
  if exists(select 1 from public.lumi_friend_members where challenge_id=v_id and telegram_id=p_user) then return v_id; end if;
  if (select count(*) from public.lumi_friend_members where challenge_id=v_id) >= 12 then raise exception 'room_full'; end if;
  if (select count(*) from public.lumi_friend_members m join public.lumi_friend_challenges c on c.id=m.challenge_id
      where m.telegram_id=p_user and c.end_day >= (now() at time zone 'UTC')::date) >= 12 then raise exception 'challenge_limit'; end if;
  insert into public.lumi_friend_members(challenge_id,telegram_id,nickname) values(v_id,p_user,p_nick);
  return v_id;
end;
$$;
create function public.lumi_timed_replace(p_user text,p_jobs jsonb,p_enabled boolean)
returns integer language plpgsql set search_path='' as $$
declare changed integer := 0;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('lumi-timed:'||p_user,0));
  delete from public.lumi_timed_deliveries
    where telegram_id=p_user and (claimed_at is null or due_at<now()-interval '65 days');
  if p_enabled then
    insert into public.lumi_timed_deliveries(telegram_id,event_key,due_at,event_at)
    select distinct on (j.event_key) p_user,j.event_key,j.due_at,j.event_at
    from pg_catalog.jsonb_to_recordset(p_jobs) as j(event_key text,due_at timestamptz,event_at timestamptz)
    where j.due_at >= now()-interval '2 minutes' and j.event_at > now() and j.event_at <= now()+interval '63 days'
      and j.event_at-j.due_at between interval '1 minute' and interval '24 hours'
    order by j.event_key,j.due_at
    on conflict do nothing;
    get diagnostics changed = row_count;
  end if;
  return changed;
end;
$$;
create function public.lumi_timed_claim()
returns table(telegram_id text,event_key text) language sql set search_path='' as $$
  with cleanup as (delete from public.lumi_timed_deliveries where due_at<now()-interval '65 days'), selected as (
    select d.telegram_id,d.event_key from public.lumi_timed_deliveries d
    where d.claimed_at is null and d.due_at<=now() and d.event_at>now() and d.due_at>=now()-interval '12 minutes'
    order by d.due_at,d.telegram_id,d.event_key limit 20 for update skip locked
  )
  update public.lumi_timed_deliveries d set claimed_at=now(),outcome='uncertain'
  from selected s where d.telegram_id=s.telegram_id and d.event_key=s.event_key
  returning d.telegram_id,d.event_key;
$$;
revoke all on function public.lumi_challenge_create(text,text,text),public.lumi_challenge_join(text,uuid,text),
  public.lumi_timed_replace(text,jsonb,boolean),public.lumi_timed_claim() from public,anon,authenticated;
grant execute on function public.lumi_challenge_create(text,text,text),public.lumi_challenge_join(text,uuid,text),
  public.lumi_timed_replace(text,jsonb,boolean),public.lumi_timed_claim() to service_role;
commit;
