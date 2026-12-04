begin;
-- pg_net can keep request headers briefly in its queue. Client roles do not
-- need to read them or send HTTP requests through a database extension.
revoke all on table net.http_request_queue,net._http_response from public,anon,authenticated;
revoke execute on all functions in schema net from public,anon,authenticated;
do $$
declare secret_id uuid;
begin
  select id into secret_id from vault.decrypted_secrets where name='lumi_connected_cron';
  if secret_id is null then raise exception 'LUMI scheduler is not configured'; end if;
  perform vault.update_secret(secret_id,replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''));
end;
$$;
commit;
