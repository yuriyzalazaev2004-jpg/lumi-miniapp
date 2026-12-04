// Run against embedded PostgreSQL only. No live project is referenced.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { PGlite }=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  const sql=await readFile(new URL('../supabase/migrations/20261205000100_lumi_connected.sql',import.meta.url),'utf8');
  await db.exec(sql);
  await db.exec('set role anon');
  await assert.rejects(db.query('select * from public.lumi_connected_profiles'));
  await assert.rejects(db.query('select public.lumi_challenge_create($1,$2,$3)',['42','Челлендж','Тест']));
  await assert.rejects(db.query('select public.lumi_timed_claim()'));
  await db.exec('set role service_role');
  const id=(await db.query('select public.lumi_challenge_create($1,$2,$3) as id',['42','Челлендж','Организатор'])).rows[0].id;
  const code=(await db.query('select invite_code from public.lumi_friend_challenges where id=$1',[id])).rows[0].invite_code;
  assert.equal((await db.query('select public.lumi_challenge_join($1,$2,$3) as id',['43',code,'Друг'])).rows[0].id,id);
  await db.query('select public.lumi_challenge_join($1,$2,$3)',['43',code,'Повтор']);
  assert.equal((await db.query('select nickname from public.lumi_friend_members where challenge_id=$1 order by telegram_id',[id])).rows[1].nickname,'Друг');
  const job={event_key:'t:1',due_at:new Date(Date.now()-10000).toISOString(),event_at:new Date(Date.now()+3600000).toISOString()};
  const replace=(user,enabled,jobs)=>db.query('select public.lumi_timed_replace($1,$2::jsonb,$3)',[user,JSON.stringify(jobs),enabled]);
  await replace('42',true,[job]);await replace('43',true,[job]);await replace('43',false,[]);
  const claimed=await db.query('select * from public.lumi_timed_claim()');
  assert.deepEqual(claimed.rows,[{telegram_id:'42',event_key:'t:1'}]);
  await replace('42',true,[job]);
  assert.deepEqual((await db.query('select * from public.lumi_timed_claim()')).rows,[]);
  await db.query('insert into public.lumi_connected_profiles(telegram_id,name) values ($1,$2),($3,$4)',['42','Первый','43','Второй']);
  assert.equal((await db.query('select name from public.lumi_connected_profiles where telegram_id=$1',['42'])).rows[0].name,'Первый');
  console.log('Migration, database grants, friend joining, opt-out and no duplicate delivery verified.');
}finally{await db.close();}
