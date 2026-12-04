import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyTelegram, hmac, scoreRecords, cleanPhoto, cleanJobs } from '../supabase/functions/lumi-connected/core.js';
import { scheduledReminders } from '../app/timed-reminders.js';

test('signed Telegram session is accepted only for its intended subscriber',async()=>{
  const token='fictitious-telegram-test-secret';
  const date=Date.now();
  const data=new URLSearchParams({auth_date:String(Math.floor(date/1000)),user:JSON.stringify({id:42}),query_id:'test'});
  data.sort();
  const words=[...data].map(([k,v])=>k+'='+v).join('\n');
  const hash=Buffer.from(await hmac(await hmac('WebAppData',token),words)).toString('hex');
  data.set('hash',hash);
  assert.equal(await verifyTelegram(data.toString(),token,date),'42');
  const expired=date+1000*60*60*25;
  await assert.rejects(verifyTelegram(data.toString(),token,expired),{status:401});
  assert.equal(await verifyTelegram(data.toString(),token,date),'42');
});
test('challenge scores cap a completion to one per record and day in the challenge window',()=>{
  const tasks=[{id:'a',kind:'task',done:true,date:'2026-12-05',completedDates:['2026-12-05','2026-12-06','2026-12-06']},
    {id:'b',kind:'event',done:true,date:'2026-12-05'}];
  const habits=[{id:'a',dates:['2026-12-05','2026-12-04','2026-12-12']}];
  assert.equal(scoreRecords(tasks,habits,'2026-12-05','2026-12-11'),3);
});
test('queue includes future occurrences, skips completed tasks and schedules precise Telegram timestamps',()=>{
  const now=new Date('2026-12-05T22:50:00');
  const plans=scheduledReminders([{id:'planned',title:'Дело',date:'2026-12-06',time:'00:30',kind:'task',repeat:'daily',completedDates:['2026-12-07']}],now,60,3);
  assert.equal(plans.length,2);
  assert.equal(+new Date(plans[0].due_at),+new Date('2026-12-05T23:30:00'));
  assert.ok(plans.every(p=>Number(new Date(p.event_at))-Number(new Date(p.due_at))===3600000));
  assert.deepEqual(cleanJobs(plans),plans);
});
test('profile accepts only well-formed JPEG data URLs',()=>{
  assert.equal(cleanPhoto(''),'');
  const jpeg='data:image/jpeg;base64,'+Buffer.from([255,216,255,255,217]).toString('base64');
  assert.equal(cleanPhoto(jpeg),jpeg);
  assert.throws(()=>cleanPhoto('data:image/jpeg;base64,PGgxPg=='));
});
