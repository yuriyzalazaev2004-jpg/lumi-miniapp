import { dayKey, doneOn, kindOf, occurrence, shift } from './model.js';
export const reminderOptions=[[0,'Выключены'],[15,'За 15 минут'],[30,'За 30 минут'],[60,'За 1 час'],[120,'За 2 часа'],[180,'За 3 часа'],[360,'За 6 часов'],[720,'За 12 часов'],[1440,'За 24 часа']];
export const timedReminderKey='lumi-device-timed-reminders';
export const timedDismissedKey='lumi-device-timed-dismissed';
const kinds=new Set(['task','event','sport','subscription','birthday']);
export function dueReminders(items, now, offset, dismissed={}) {
  if(!reminderOptions.some(([minutes])=>minutes===offset&&minutes>0))return [];
  const today=dayKey(now), next=shift(today,1);
  return items.flatMap(row=>{
    if(!row.id||!row.title||!kinds.has(kindOf(row))||!/^([01]\d|2[0-3]):[0-5]\d$/.test(row.time||''))return [];
    const dates=new Set([occurrence(row,today),occurrence(row,next)]);
    return [...dates].flatMap(date=>{
      if(!date||date>next||doneOn(row,date)) return [];
      const start=+new Date(date+'T'+row.time);
      const key=`${row.id}:${date}:${row.time}`;
      if(dismissed[key]||!(+now<=start&&+now>=start-offset*60000))return [];
      return [{key,start,title:row.title,time:row.time,date}];
    });
  }).sort((a,b)=>a.start-b.start);
}

export function scheduledReminders(items,now,offset,horizon=60){
  if(!reminderOptions.some(([minutes])=>minutes===offset&&minutes>0))return [];
  const today=dayKey(now),end=shift(today,Math.max(1,Math.min(60,horizon)));
  const jobMap=new Map();
  for(const row of items){
    if(!/^[A-Za-z0-9_-]{1,160}$/.test(String(row.id||''))||!row.title||!kinds.has(kindOf(row))||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.time||''))continue;
    for(let d=today, steps=0;d<=end&&steps<=61;steps++){
      const date=occurrence(row,d);
      if(!date||date<d||date>end)break;
      d=shift(date,1);
      const event=new Date(date+'T'+row.time);
      const stamp=+event;
      if(!Number.isFinite(stamp)||stamp<=+now||doneOn(row,date))continue;
      const due=stamp-offset*60000;
      if(due<+now-120000)continue;
      const event_key=row.id+':'+date+':'+row.time;
      jobMap.set(event_key,{event_key,event_at:event.toISOString(),due_at:new Date(due).toISOString()});
      if(!row.repeat&&kindOf(row)!=='birthday')break;
    }
  }
  return [...jobMap.values()].sort((a,b)=>a.due_at.localeCompare(b.due_at)).slice(0,300);
}
