import test from 'node:test';
import assert from 'node:assert/strict';
import { dueReminders } from '../app/timed-reminders.js';
const rows=[{id:'one',title:'Созвон',kind:'event',time:'00:30',date:'2026-12-05'},{id:'daily',title:'Дело',kind:'task',time:'23:55',date:'2026-12-01',repeat:'daily',completedDates:['2026-12-04']}];
test('timed reminders cross midnight and omit completed or dismissed occurrences',()=>{
  const now=new Date('2026-12-04T23:45');
  const due=dueReminders(rows,now,60);
  assert.deepEqual(due.map(x=>x.title),['Созвон']);
  assert.deepEqual(dueReminders(rows,now,60,{[due[0].key]:true}),[]);
  assert.deepEqual(dueReminders(rows,now,15),[]);
});
