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
