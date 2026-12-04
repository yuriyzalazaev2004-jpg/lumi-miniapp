// Runs the real Edge Function against an isolated embedded PostgreSQL and a
// fake Telegram transport. No network calls may leave this process.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { hmac } from '../supabase/functions/lumi-connected/core.js';
const { PGlite }=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const env={TELEGRAM_BOT_TOKEN:'test-bot',SUPABASE_URL:'https://test-db.invalid',SUPABASE_SERVICE_ROLE_KEY:'test-role',
  LUMI_CONNECTED_CRON_SECRET:'test-cron-secret-for-an-isolated-test-only'};
const sends=[];
const response=(body,status=200)=>new Response(body===null?'':JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
const read=async (sql,params=[]) => (await db.query(sql,params)).rows;
const list=v=>v.slice(4,-1).split(',');
const eq=v=>v?.slice(3);
let handle;
globalThis.Deno={env:{get:key=>env[key]},serve:fn=>{handle=fn;}};
const oldFetch=globalThis.fetch;
globalThis.fetch=async (target,init={})=>{
  const u=new URL(String(target)),m=init.method||'GET',has=init.body!==undefined;
  const body=has?JSON.parse(init.body):null,q=u.searchParams;
  if(u.hostname==='api.telegram.org'){
    assert.equal(u.pathname,'/bottest-bot/sendMessage');sends.push(body);return response({ok:true});
  }
  assert.equal(u.hostname,'test-db.invalid');
  assert.equal(init.headers.get('authorization'),'Bearer test-role');
  const path=u.pathname.split('/rest/v1/')[1];
  try{
    if(path==='lumi_connected_profiles'){
      if(m==='GET')return response(await read('select name,photo from lumi_connected_profiles where telegram_id=$1',[eq(q.get('telegram_id'))]));
      assert.equal(m,'POST');await read('insert into lumi_connected_profiles(telegram_id,name,photo) values($1,$2,$3) on conflict(telegram_id) do update set name=excluded.name,photo=excluded.photo',
        [body.telegram_id,body.name,body.photo]);return response(null);
    }
    if(path==='rpc/lumi_challenge_create')return response((await read('select lumi_challenge_create($1,$2,$3) id',[body.p_user,body.p_title,body.p_nick]))[0].id);
    if(path==='rpc/lumi_challenge_join')return response((await read('select lumi_challenge_join($1,$2,$3) id',[body.p_user,body.p_code,body.p_nick]))[0].id);
    if(path==='lumi_friend_members'){
      const id=eq(q.get('challenge_id')),user=eq(q.get('telegram_id'));
      if(m==='DELETE'){await read('delete from lumi_friend_members where challenge_id=$1 and telegram_id=$2',[id,user]);return response(null);}
      if(!id)return response(await read("select jsonb_build_object('id',c.id,'title',c.title,'start_day',c.start_day,'end_day',c.end_day) lumi_friend_challenges from lumi_friend_members m join lumi_friend_challenges c on c.id=m.challenge_id where m.telegram_id=$1",[user]));
      return response(user?await read('select telegram_id from lumi_friend_members where challenge_id=$1 and telegram_id=$2',[id,user]):
        (await read('select telegram_id,nickname,joined_at from lumi_friend_members where challenge_id=$1',[id])).map(row=>({...row,joined_at:row.joined_at.toISOString()})));
    }
    if(path==='lumi_friend_challenges')return response(await read('select id,owner_id,invite_code,title,start_day::text,end_day::text from lumi_friend_challenges where id=$1',[eq(q.get('id'))]));
    if(path==='lumi_user_data')return response(await read('select * from lumi_user_data where telegram_id=any($1::text[]) and data_key=any($2::text[])',
      [list(q.get('telegram_id')),list(q.get('data_key'))]));
    if(path==='rpc/lumi_timed_replace')return response((await read('select lumi_timed_replace($1,$2::jsonb,$3) amount',[body.p_user,JSON.stringify(body.p_jobs),body.p_enabled]))[0].amount);
    if(path==='rpc/lumi_timed_claim')return response(await read('select * from lumi_timed_claim()'));
    if(path==='lumi_timed_deliveries'&&m==='PATCH'){
      await read('update lumi_timed_deliveries set outcome=$1 where telegram_id=$2 and event_key=$3',[body.outcome,eq(q.get('telegram_id')),eq(q.get('event_key'))]);
      return response(null);
    }
  }catch(error){return response({message:error.message},400);}
  throw Error('Fixture received an unexpected endpoint: '+path);
};
async function signed(id){
  const data=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id})});
  data.sort();const text=[...data].map(([k,v])=>k+'='+v).join('\n');
  data.set('hash',Buffer.from(await hmac(await hmac('WebAppData',env.TELEGRAM_BOT_TOKEN),text)).toString('hex'));
  return data.toString();
}
const request=async (id,action,body={},headers={})=>{
  const res=await handle(new Request('https://test-edge.invalid',{method:'POST',headers,
    body:JSON.stringify({action,...body,initData:id?await signed(id):''})}));
  return {status:res.status,...await res.json()};
};
try{
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create table lumi_user_data(telegram_id text,data_key text,data_value jsonb);");
  await db.exec(await readFile(new URL('../supabase/migrations/20261205000100_lumi_connected.sql',import.meta.url),'utf8'));
  await import('../supabase/functions/lumi-connected/index.ts');
  const photo='data:image/jpeg;base64,'+Buffer.from([255,216,255,255,217]).toString('base64');
  assert.equal((await request(42,'profile_save',{name:'Ира',photo})).status,200);
  assert.deepEqual((await request(42,'profile_get')).profile,{name:'Ира',photo});
  assert.equal((await request(43,'profile_get')).profile,null);
  assert.equal((await request(null,'profile_get')).status,401);
  const started=await request(42,'challenge_create',{title:'Семь дней',nickname:'Звезда'});
  assert.equal(started.status,200);
  const id=started.id;
  const a=await request(42,'challenge_detail',{id});
  assert.ok(a.challenge.invite);assert.equal((await request(43,'challenge_detail',{id})).status,403);
  const b=await request(43,'challenge_join',{code:a.challenge.invite,nickname:'Комета'});
  assert.equal(b.id,id);
  const today=new Date().toISOString().slice(0,10);
  await read('update lumi_friend_challenges set start_day=$1 where id=$2',[today,id]);
  await read('insert into lumi_user_data values($1,$2,$3)', ['42','lumi-items',JSON.stringify([{id:'task1',kind:'task',title:'private_entry',done:true,date:today}])]);
  const board=await request(43,'challenge_detail',{id});
  assert.equal(board.challenge.invite,null);assert.equal(board.scores[0].points,1);
  assert.ok(!JSON.stringify(board).includes('private_entry'));assert.ok(!JSON.stringify(board).includes('Ира'));
  assert.equal((await request(43,'challenge_leave',{id})).status,200);
  assert.equal((await request(43,'challenge_detail',{id})).status,403);
  const job={event_key:'test:1',due_at:new Date(Date.now()-10000).toISOString(),event_at:new Date(Date.now()+3600000).toISOString()};
  assert.equal((await request(42,'reminders_replace',{enabled:true,jobs:[job]})).count,1);
  assert.equal((await request(43,'reminders_replace',{enabled:true,jobs:[job]})).count,1);
  assert.equal((await request(43,'reminders_replace',{enabled:false,jobs:[]})).count,0);
  assert.equal((await request(null,'dispatch')).status,403);
  const headers={'x-lumi-cron':env.LUMI_CONNECTED_CRON_SECRET};
  assert.equal((await request(null,'dispatch',{},headers)).claimed,1);
  assert.equal((await request(null,'dispatch',{},headers)).claimed,0);
  assert.equal(sends.length,1);assert.equal(sends[0].chat_id,'42');assert.ok(!sends[0].text.includes('test:1'));
  assert.equal((await read('select outcome from lumi_timed_deliveries where telegram_id=$1',['42']))[0].outcome,'sent');
  console.log('Edge API verified end to end using isolated PostgreSQL and a fake Telegram transport.');
}finally{globalThis.fetch=oldFetch;await db.close();}
