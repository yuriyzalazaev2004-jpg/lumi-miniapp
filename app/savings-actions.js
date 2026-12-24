import { dayKey, keys, list, uid } from './model.js';
import { cents, financePreferences, isSavings, ledgerGoal, validDate } from './finance-core.js';
const field = (name,label,type,extra={}) => ({name,label,type,...extra});
const required = (name,label,type,extra={}) => field(name,label,type,{required:true,...extra});
export function savingsEditor(actions,store,original,today=dayKey()) {
  const raw=original ? list(store.read(keys.goals)).find(g=>g.id===original.id)||original : null;
  const clean=raw ? ledgerGoal(raw) : null;
  actions.setEditor({title:raw?'Изменить накопление':'Новая цель накоплений', initial:{title:'',target:'',date:'',opening:0,...raw},
    fields:[required('title','Название цели'), required('target','Нужно накопить, ₽','number',{min:.01,max:1e12,step:.01}),
      required('date','Срок накопления','date'), ...(!raw?[field('opening','Уже накоплено, ₽','number',{min:0,max:1e12,step:.01})]:[]), field('notes','Заметка','textarea')],
    save:values=>{
      if(!values.title.trim()||!validDate(values.date)||cents(values.target)<=0)throw new Error('Проверьте название, сумму и срок цели.');
      if(!raw&&values.date<today)throw new Error('Для новой цели выберите сегодняшний или будущий день.');
      const opening=raw?clean.openingBalanceCents:cents(values.opening||0);
      if(opening<0)throw new Error('Накопленная сумма не может быть отрицательной.');
      const {opening:unused,...rest}=values;
      store.update(keys.goals,current=>{
        const rows=list(current);
        if(raw&&!rows.some(g=>g.id===raw.id))throw new Error('Цель уже удалена.');
        if(raw&&!isSavings(rows.find(g=>g.id===raw.id)))throw new Error('Тип цели изменился. Откройте её заново.');
        if(!raw)return [{...rest,id:uid(),goalType:'savings',financeVersion:2,openingBalanceCents:opening,contributions:[],amount:opening/100,createdAt:today},...rows];
        return rows.map(g=>g.id===raw.id?{...ledgerGoal(g),...rest,goalType:'savings',createdAt:g.createdAt||today}:g);
      });
    }});
}
export function contributionEditor(actions,store,goal,today=dayKey()) {
  actions.setEditor({title:'Пополнить «'+goal.title+'»',initial:{date:today,amount:'',note:''},
    fields:[required('amount','Сумма пополнения, ₽','number',{min:.01,max:1e12,step:.01}),required('date','Дата пополнения','date',{max:today}),field('note','Заметка','textarea')],
    save:value=>{
      const amountCents=cents(value.amount);
      if(amountCents<=0||!validDate(value.date)||value.date>today)throw new Error('Укажите положительную сумму и дату не позже сегодняшней.');
      const entry={id:uid(),amountCents,date:value.date,note:value.note,createdAt:new Date().toISOString()};
      store.update(keys.goals,current=>{
        if(!list(current).some(g=>g.id===goal.id))throw new Error('Цель уже удалена.');
        if(!isSavings(list(current).find(g=>g.id===goal.id)))throw new Error('Это уже не цель накоплений.');
        return list(current).map(g=>g.id===goal.id?{...ledgerGoal(g),contributions:[...ledgerGoal(g).contributions,entry]}:g);
      });
    }});
}
export function cancelContribution(actions,store,goal,entry) {
  if(!window.confirm('Отменить это пополнение? Запись останется в истории с пометкой.'))return;
  actions.attempt(()=>store.update(keys.goals,current=>list(current).map(g=>g.id===goal.id?{...ledgerGoal(g),
    contributions:ledgerGoal(g).contributions.map(e=>e.id===entry.id?{...e,voided:true,voidedAt:new Date().toISOString()}:e)}:g)));
}
export function reminderEditor(actions,store,goal,today,telegramAvailable) {
  actions.setEditor({title:'Напоминание о пополнении',initial:{frequency:'off',time:'19:00',start:today,channel:'app',...goal.reminder},
    fields:[field('frequency','Как часто',null,{options:[['off','Не напоминать'],['daily','Каждый день'],['weekly','Каждую неделю'],['monthly','Каждый месяц']]}),
      required('start','Начать с','date'),required('time','Время на этом устройстве','time'),
      field('channel','Где напоминать',null,{options:[['app','В LUMI, пока приложение открыто'],...(telegramAvailable?[['telegram','В LUMI и в Telegram (разрешаю уведомления)']]:[])]})],
    save:value=>{
      if(!validDate(value.start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value.time))throw new Error('Проверьте дату и время.');
      if(value.frequency!=='off'&&validDate(goal.date)&&value.start>goal.date)throw new Error('Начало напоминаний должно быть не позже срока цели.');
      if(value.channel==='telegram'&&!telegramAvailable)value.channel='app';
      store.update(keys.goals,current=>list(current).map(g=>g.id===goal.id?{...ledgerGoal(g),reminder:value}:g));
      store.update(keys.reminders,current=>({...current,savingsRemindersManaged:true}));
    }});
}
export function updateFinancePreference(store,change) {
  store.update(keys.reminders,current=>({...current,finance:change(financePreferences(current))}));
}
