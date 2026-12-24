import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, cents, dueSavingsReminders, financeInsights, ledgerGoal, monthlyReport, percentLabel, progressPercent, reminderDates, savedCents, savingsPlan, savingsReminderJobs, validDate, visibleGoal } from '../app/finance-core.js';
import { contributionEditor, savingsEditor } from '../app/savings-actions.js';
import { actions as recordActions } from '../app/records.js';
import { merge } from '../cloud-sync.js';
import { keys } from '../app/model.js';
import { createReminderQueue } from '../app/reminder-queue.js';
import { cleanJobs } from '../supabase/functions/lumi-connected/core.js';
const goal=(extra={})=>({id:'goal-one',goalType:'savings',title:'Резерв',target:31000,amount:0,date:'2027-01-31',...extra});
const entry=(id,date,amountCents)=>({id,date,amountCents});
function memoryStore(goals=[]) {
  const values={[keys.goals]:structuredClone(goals)};
  return {values,read:key=>values[key],update(key,change){values[key]=change(values[key]);}};
}
test('money uses cents and dates reject normalized invalid days',()=>{
  assert.equal(cents(.1+.2),30);assert.equal(cents(Infinity),0);assert.equal(cents(-1.25),-125);
  assert.equal(validDate('2027-02-29'),false);assert.equal(validDate('2028-02-29'),true);assert.equal(validDate('2027-13-01'),false);
});
test('daily weekly monthly plans count actual inclusive cadence payments',()=>{
  const p=savingsPlan(goal(),'2027-01-01');
  assert.deepEqual([p.days,p.weeks,p.months,p.daily,p.weekly,p.monthly],[31,5,1,100000,620000,3100000]);
  assert.equal(savingsPlan(goal(),'2027-01-02').daily,103334);
  assert.equal(savingsPlan(goal(),'2027-02-01').overdue,true);
  assert.equal(savingsPlan(goal(),'2027-02-01').daily,3100000);
  const done=savingsPlan(goal({amount:32000}),'2027-01-20');assert.equal(done.percent,100);assert.equal(done.daily,0);
});
test('month end calendar anchored leap and independent schedule slots',()=>{
  assert.equal(addMonths('2027-01-31',1),'2027-02-28');assert.equal(addMonths('2028-01-31',1),'2028-02-29');assert.equal(addMonths('2027-01-31',2),'2027-03-31');
  const g=goal({date:'2027-04-30',reminder:{frequency:'monthly',start:'2027-01-31',time:'19:00'}});
  assert.deepEqual(reminderDates(g,'2027-02-01','2027-03-31'),['2027-02-28','2027-03-31']);
});
test('legacy balance migrates once; voided and future deposits do not inflate amount',()=>{
  const original=goal({amount:100});const migrated=ledgerGoal(original);
  assert.equal(migrated.openingBalanceCents,10000);assert.deepEqual(ledgerGoal(migrated),migrated);assert.equal(original.financeVersion,undefined);
  const g={...migrated,amount:999999,contributions:[entry('a','2027-01-05',5000),{...entry('b','2027-01-05',7000),voided:true},entry('c','2027-05-01',10000)]};
  assert.equal(savedCents(g,'2027-01-06'),15000);assert.equal(visibleGoal(g,'2027-01-06').amount,150);
});
test('concurrent deposits survive three-way sync; displayed amount is derived',()=>{
  const base=ledgerGoal(goal({amount:100}));
  const local={...base,contributions:[entry('a','2027-01-02',1000)]};
  const remote={...base,contributions:[entry('b','2027-01-03',2500)]};
  const combined=merge(base,local,remote);
  assert.equal(savedCents(combined),13500);assert.equal(visibleGoal(combined).amount,135);
  const canceled=merge(local,{...local,contributions:[{...local.contributions[0],voided:true}]},{...local,title:'New'});
  assert.equal(savedCents(canceled),10000);assert.equal(canceled.title,'New');
});
test('saving stale metadata editor preserves deposit and reminder created while open',()=>{
  const store=memoryStore([goal({amount:100})]);let editor;
  const actions=recordActions(store,c=>{editor=c;},e=>{throw new Error(e);});
  savingsEditor(actions,store,store.read(keys.goals)[0],'2027-01-01');const stale=editor;
  contributionEditor(actions,store,store.read(keys.goals)[0],'2027-01-10');editor.save({amount:50,date:'2027-01-09',note:'test'});
  store.update(keys.goals,rows=>rows.map(g=>({...g,reminder:{frequency:'daily',time:'19:00'}})));
  stale.save({title:'Updated',target:31000,date:'2027-01-31',notes:''});
  assert.equal(savedCents(store.read(keys.goals)[0]),15000);assert.equal(store.read(keys.goals)[0].reminder.frequency,'daily');
  store.update(keys.goals,()=>[]);assert.throws(()=>stale.save({title:'Updated',target:31000,date:'2027-01-31'}),/удалена/);
});
test('deposit validates positive amount and real date; uses latest ledger',()=>{
  const store=memoryStore([goal()]);let config;const actions={setEditor:c=>config=c};
  contributionEditor(actions,store,goal(),'2027-01-01');
  for(const amount of [0,-5,Infinity])assert.throws(()=>config.save({amount,date:'2027-01-01'}));
  assert.throws(()=>config.save({amount:5,date:'2027-02-30'}));assert.throws(()=>config.save({amount:5,date:'2027-01-02'}));
  config.save({amount:.1+.2,date:'2027-01-01',note:''});assert.equal(savedCents(store.read(keys.goals)[0]),30);
  assert.equal(store.read(keys.items),undefined,'contributions do not become expenses');
});
test('forecast uses recent actual deposits and excludes opening capital',()=>{
  const base=goal({amount:30000,target:100000,contributions:[entry('a','2027-01-01',50000),entry('b','2027-01-07',50000)]});
  const p=savingsPlan(base,'2027-01-07');assert.equal(p.saved,3100000);assert.equal(p.dailyPace,100000/7);assert.equal(p.forecastLate,true);
  assert.equal(savingsPlan({...base,contributions:[entry('a','2027-01-01',50000)]},'2027-01-07').forecast,null);
  assert.equal(savingsPlan(base,'2027-01-06').forecast,null);
});
test('monthly reports use calendar boundaries and ignore future planned operations',()=>{
  const rows=[{kind:'income',amount:1000,date:'2027-01-01'},{kind:'expense',amount:100,date:'2027-01-09',category:'Еда'},
    {kind:'expense',amount:200,date:'2026-12-31',category:'Еда'},{kind:'income',amount:999,date:'2027-01-20'},
    {kind:'expense',amount:500,date:'invalid'},{type:'finance',amount:-25,date:'2027-01-08'}];
  const report=monthlyReport(rows,'2027-01','2027-01-10');
  assert.deepEqual([report.income,report.expense,report.balance,report.prior.expense],[100000,12500,87500,20000]);
  assert.equal(report.days,10);assert.equal(report.daysInMonth,31);assert.equal(report.incomplete,true);
  const feb=monthlyReport([],'2028-02','2028-03-01');assert.equal(feb.daysInMonth,29);
});
test('budgets distinguish warning exhaustion overrun and aggregate competing goals',()=>{
  const items=[{kind:'expense',amount:100,date:'2027-01-01',category:'Еда'}];
  const prefs={budgets:[{id:'one',category:'Еда',limitCents:10000},{id:'two',category:'*',limitCents:5000}]};
  const result=financeInsights(items,[goal(),goal({id:'two'})],prefs,'2027-01-01');
  assert.equal(result.requiredDaily,200000);assert.equal(result.alerts[0].text,'Лимит исчерпан.');assert.match(result.alerts[1].text,/превышен/);assert.equal(result.availableDaily,null);
});
test('savings reminders opt in only, respect deposits completion deadline and dismissal',()=>{
  const now=new Date('2027-01-01T10:00:00');
  const g=goal({reminder:{frequency:'daily',start:'2027-01-01',time:'19:00',channel:'app'}});
  assert.deepEqual(savingsReminderJobs([g],now),[]);
  const jobs=savingsReminderJobs([{...g,reminder:{...g.reminder,channel:'telegram'}}],now);
  assert.equal(jobs.length,31);assert.equal(new Date(jobs[0].event_at)-new Date(jobs[0].due_at),15*60000);assert.equal(cleanJobs(jobs).length,31);
  assert.deepEqual(savingsReminderJobs([{...g,amount:31000,reminder:{...g.reminder,channel:'telegram'}}],now),[]);
  const evening=new Date('2027-01-01T20:00:00'),due=dueSavingsReminders([g],evening);assert.equal(due.length,1);
  assert.deepEqual(dueSavingsReminders([g],evening,{[due[0].key]:true}),[]);
  assert.deepEqual(dueSavingsReminders([{...g,contributions:[entry('a','2027-01-01',1)]}],evening),[]);
});
test('serialized reminder replacement repairs stale in-flight response',async()=>{
  const sends=[];let release;const statuses=[];
  const queue=createReminderQueue(async value=>{sends.push(value.version);if(value.version==='old')await new Promise(r=>release=r);return {count:value.jobs.length};},(...args)=>statuses.push(args));
  const a=queue.publish({version:'old',jobs:[1]});queue.publish({version:'new',jobs:[]});
  assert.deepEqual(sends,['old']);release();await a;assert.deepEqual(sends,['old','new']);assert.equal(statuses.length,1);assert.equal(statuses[0][2].version,'new');
  await queue.publish({version:'new',jobs:[]});assert.equal(sends.length,2,'already sent state not resent');assert.equal(statuses.length,2,'status restored after resync');queue.stop();
});
test('a failed outdated notification request still sends latest desired state',async()=>{
  let reject;const sends=[];const queue=createReminderQueue(async s=>{sends.push(s.version);if(s.version==='old')await new Promise((_,r)=>reject=r);return {count:0};});
  const pending=queue.publish({version:'old'});queue.publish({version:'new'});reject(new Error('offline'));await pending;assert.deepEqual(sends,['old','new']);
});

 test('savings progress displays tenths, and never shows 100 early',()=>{
 assert.equal(progressPercent(1000,200000),0.5); assert.equal(percentLabel(0.5),'0,5%'); assert.equal(progressPercent(99999,100000),99.9); assert.equal(progressPercent(100000,100000),100);
 assert.equal(savingsPlan(goal({target:200000,amount:0,openingBalanceCents:0,contributions:[entry('a','2027-01-01',100000)]}),'2027-01-01').percent,0.5);
});

 test('expense category picker includes standard, custom and legacy values without text keyboard',()=>{
 const store=memoryStore(); store.values[keys.items]=[{id:'old',kind:'expense',category:'Старая категория'}]; store.values[keys.reminders]={finance:{categories:[{id:'one',name:'Кофе',kind:'expense'},{id:'two',name:'Премия',kind:'income'}]}};
 let editor; const a=recordActions(store,config=>{editor=config},()=>{}); a.item('expense',null,'2027-01-01');let c=editor.fields.find(f=>f.name==='category'); assert.equal(c.type,null); assert.ok(c.options.some(([key])=>key==='Еда'));assert.ok(c.options.some(([key])=>key==='Кофе'));assert.ok(c.options.some(([key])=>key==='Старая категория'));assert.ok(!c.options.some(([key])=>key==='Премия'));a.item('income',null,'2027-01-01');c=editor.fields.find(f=>f.name==='category');assert.ok(c.options.some(([key])=>key==='Премия'));
});
