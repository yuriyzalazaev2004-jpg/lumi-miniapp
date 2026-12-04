import React, { useEffect, useState } from 'react';
import { Award, Bell, Cake, ChartNoAxesColumn, ChefHat, CheckCheck, ChevronRight, Dumbbell, Flame, Grid2X2, HandCoins, Heart, Repeat2, Search, ShieldCheck, Target, UserRound } from 'lucide-react';
import { adminApi } from '../lumi-admin.js';
import { AdvertisingPanel, RankingPanel } from './connected-panels.jsx';
import { dayLabel, doneOn, keys, kindOf, list, money, occurrence, repeats, shift, streak, when } from './model.js';
import { field, required } from './records.js';
import { reminderOptions, timedReminderKey } from './timed-reminders.js';
import ProfileCard from './profile-card.jsx';
import AppearancePanel from './appearance-panel.jsx';
import { Add, Dialog, Heading, Ring, Rows, Section, Tabs } from './ui.jsx';
import './services-polish.css';

export const services = {
  kitchen: ['Моя кухня', ChefHat, 'Запасы, рецепты и меню'],
  habits: ['Привычки', Flame, 'Серии и календарь активности'],
  goals: ['Мои цели', Target, 'Личные цели и накопления'],
  sport: ['Спорт', Dumbbell, 'Журнал тренировок'],
  subscriptions: ['Регулярные платежи', Repeat2, 'Подписки и счета'],
  debts: ['Долги', HandCoins, 'Суммы и погашения'],
  birthday: ['Дни рождения', Cake, 'Даты и поздравления'],
  stats: ['Продуктивность', ChartNoAxesColumn, 'Активность и выполненные задачи'],
  cycle: ['Женское здоровье', Heart, 'Цикл и самочувствие'],
};
const recordKinds = { sport: 'sport', birthday: 'birthday', debts: 'debt', subscriptions: 'subscription' };

const serviceGroups=[['Планы и привычки',['habits','goals','stats']],['Дом и здоровье',['kitchen','sport','cycle','birthday']],['Деньги',['subscriptions','debts']]];
export function Directory({ navigate }) {
  const [query,setQuery]=useState('');
  const q=query.trim().toLocaleLowerCase('ru');
  const match=key=>!q||[services[key][0],services[key][2]].some(s=>s.toLocaleLowerCase('ru').includes(q));
  return <div className="flow services-screen"><Heading title="Сервисы" subtitle="Всё важное под рукой" icon={Grid2X2}/>
    <label className="service-search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} type="search" placeholder="Найти сервис" aria-label="Найти сервис"/></label>
    {serviceGroups.map(([group,keys])=>{const visible=keys.filter(match);return visible.length>0&&<Section title={group} key={group}><div className="service-grid services-catalog">{visible.map(page=>{
      const [title,Icon,description]=services[page];return <button className="card service" data-service={page} key={page} onClick={()=>navigate(page)}>
        <span className="glyph"><Icon size={20}/></span><strong>{title}</strong><small>{description}</small><ChevronRight className="service-arrow" size={16}/>
      </button>;
    })}</div></Section>})}
    {q&&!Object.keys(services).some(match)&&<p className="card empty">Не нашли такой сервис. Попробуйте другое слово.</p>}
  </div>;
}
export function Journal({ page, items, actions, store, today }) {
  const [title, Icon, subtitle] = services[page];
  const kind = recordKinds[page];
  const rows = items.filter(row => kindOf(row) === kind).sort(when);
  const balance = row => Math.max(0, Number(row.amount) - Number(row.paid || 0)) || 0;
  const upcoming = row => occurrence(row, today);
  function markPayment(row) {
    const date = upcoming(row) || row.date;
    if (!date) return;
    actions.attempt(() => store.update(keys.items, value => list(value).map(item => {
      if (item.id !== row.id) return item;
      if (!repeats(item)) return { ...item, done: !item.done };
      const dates = item.completedDates || [];
      return { ...item, done: item.date === date ? false : item.done,
        completedDates: doneOn(item, date) ? dates.filter(day => day !== date) : [...dates, date] };
    })));
  }
  const isRecurring = kind === 'subscription' || kind === 'birthday';
  if (isRecurring) rows.sort((a, b) => (upcoming(a) || '9999').localeCompare(upcoming(b) || '9999'));
  const nearest = isRecurring ? rows.find(upcoming) : null;
  const detail = row => [
    dayLabel(isRecurring ? upcoming(row) || row.date : row.date),
    row.time, kind === 'sport' && (row.minutes || row.duration) ? (row.minutes || row.duration) + ' мин' : '',
    kind === 'debt' && row.counterparty, kind === 'debt' && 'Погашено: ' + money(row.paid),
    kind === 'subscription' && ({ daily: 'Ежедневно', weekly: 'Еженедельно', monthly: 'Ежемесячно', yearly: 'Ежегодно' }[row.repeat] || 'Без повтора'), row.notes,
  ].filter(Boolean).join(' · ');
  const addLabels = { sport: 'Тренировка', subscription: 'Платёж', debt: 'Долг', birthday: 'День рождения' };
  return <div className="flow"><Heading title={title} subtitle={subtitle} icon={Icon}/>
    <div className="hero journal-cover"><div>
      <small>{{sport: 'Всего тренировок', birthday: 'Ближайший день рождения', subscription: 'Ближайший платёж', debt: 'Остаток по долгам'}[kind]}</small>
      <h2>{kind === 'debt' ? money(rows.reduce((sum, row) => sum + balance(row), 0))
        : kind === 'sport' ? rows.length : nearest?.title || 'Пока нет записей'}</h2>
      {nearest && <p>{dayLabel(upcoming(nearest))}</p>}
    </div><span className="journal-emblem"><Icon size={30}/></span></div>
    <Section title="Записи" action={<Add onClick={() => actions.item(kind)}>{addLabels[kind]}</Add>}>
      <Rows rows={kind === 'subscription' ? rows.map(row => ({ ...row, done: Boolean(doneOn(row, upcoming(row) || row.date)) })) : rows}
        {...actions.itemRows} leading={kind !== 'subscription' ? () => <span className="row-mark"><Icon size={15}/></span> : undefined}
        detail={detail} toggle={kind === 'subscription' ? markPayment : undefined}
        amount={kind === 'debt' ? row => money(balance(row)) : kind === 'subscription' ? row => money(row.amount) : undefined}/>
    </Section>
  </div>;
}

export const defaultReminder = { enabled: false, time: '09:00', daysBefore: 1 };
export function useReminders({ auth, tg, items, habits, settings, today, sync }) {
  const [status, setStatus] = useState('');
  const encoded = JSON.stringify(settings);
  const source = JSON.stringify(items);
  const habitSource = JSON.stringify(habits);
  useEffect(() => {
    if (auth.status !== 'verified' || sync !== 'synced') return;
    let ignore = false;
    const timer = setTimeout(async () => {
      const options = { ...JSON.parse(encoded), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' };
      const events = JSON.parse(source).filter(row => row.id && row.title && ['task', 'event', 'subscription', 'birthday'].includes(kindOf(row)) && (!row.done || repeats(row)))
        .filter(row => !doneOn(row, occurrence(row, today)))
        .map(row => ({ id: String(row.id), title: String(row.title).slice(0, 150), date: occurrence(row, today),
          kind: kindOf(row) === 'subscription' ? 'payment' : kindOf(row) === 'birthday' ? 'birthday' : 'task' }));
      const habitDay = shift(today, Number(options.daysBefore) || 0);
      for (const habit of JSON.parse(habitSource)) {
        if (!habit.id || !habit.title || habit.dates?.includes(habitDay)) continue;
        events.push({ id: 'habit-' + habit.id, title: String(habit.title).slice(0, 150), date: habitDay, kind: 'task' });
      }
      try {
        await adminApi(tg.initData, 'sync_reminders', { settings: options,
          events: events.filter(row => row.date).sort(when).slice(0, 100) });
        if (!ignore) setStatus('Настройки отправлены в Telegram.');
      } catch {
        if (!ignore) setStatus('Сервис Telegram-напоминаний недоступен. Настройки сохранены на устройстве.');
      }
    }, 1200);
    return () => { ignore = true; clearTimeout(timer); };
  }, [auth.status, encoded, habitSource, source, tg, today, sync]);
  return status;
}
export function Profile({ profile, theme, changeTheme, style, changeStyle, auth, sync, reminderStatus, reminderSettings, actions, store, tg, onImport, habits, goals, items, today, navigate }) {
  const verified = auth.status === 'verified';
  function editReminder() {
    actions.setEditor({ title: 'Telegram-напоминания', initial: { ...reminderSettings, daysBefore: String([0,1,3].includes(Number(reminderSettings.daysBefore))?reminderSettings.daysBefore:1), enabled: String(Boolean(reminderSettings.enabled)) },
      fields: [
        field('enabled', 'Уведомления', null, { options: [['false', 'Выключены'], ['true', 'Включены']] }),
        required('time', 'Время', 'time'), field('daysBefore', 'Когда напоминать', null, { options: [['0','В тот же день'],['1','За 1 день'],['3','За 3 дня']] }),
      ],
      save: value => {
        store.update(keys.reminders, current => ({ ...current, ...value, enabled: value.enabled === 'true' }));
      } });
  }
  const levels=buildMilestones(items,habits,goals,today);
  const earned=levels.filter(level=>level.on).length;
  return <div className="flow profile-screen"><Heading title="Профиль" subtitle="Ваше пространство LUMI" icon={UserRound}/>
    <ProfileCard {...{auth,profile,store}}/>
    <Section className="card progress-profile" title="Достижения" action={<button className="link" onClick={()=>navigate('stats')}>Аналитика <ChevronRight size={15}/></button>}>
      <div className="profile-progress-lead"><Award size={21}/><strong>{earned} из {levels.length}</strong><small>открыто</small></div>
      <Milestones levels={levels}/>
    </Section>
    <AppearancePanel {...{theme,changeTheme,style,changeStyle}}/>
    <AdvertisingPanel initData={verified?tg?.initData:null}/>
    <Section title="Синхронизация" className="card"><p className="muted">{syncText(sync)}</p>{store.canImport() && <button className="secondary" onClick={onImport}>Перенести локальные записи</button>}</Section>
    <Section title="Напоминания по времени" className="card timed-settings">
      <label>Для записей с указанным временем<select aria-label="Напоминать заранее" value={Number(store.read(timedReminderKey))||0} onChange={event=>actions.attempt(()=>store.update(timedReminderKey,()=>Number(event.target.value)))}>
        {reminderOptions.map(([minutes,label])=><option key={minutes} value={minutes}>{label}</option>)}</select></label>
      <p className="muted">Появляются, пока LUMI открыта. Для Telegram ниже остаются отдельные напоминания по дням.</p>
    </Section>
    <Section title="Напоминания Telegram по дням" className="card"  action={<span className="glyph"><Bell size={18}/></span>}>
      <p className="muted">{verified ? `Уведомления ${reminderSettings.enabled ? 'включены' : 'выключены'}.` : 'Откройте LUMI из Telegram, чтобы настроить уведомления.'}</p>
      {verified && <div className="button-row"><button className="secondary" onClick={editReminder}>Настроить</button>
        {typeof tg?.requestWriteAccess === 'function' && <button className="secondary" onClick={() => actions.attempt(() => tg.requestWriteAccess())}>Разрешить сообщения</button>}</div>}
      {verified && reminderStatus && <p role="status" className="muted">{reminderStatus}</p>}
    </Section>
  </div>;
}

function buildMilestones(items=[],habits=[],goals=[],today) {
  const hasTask=items.some(row=>kindOf(row)==='task'&&(row.done||row.completedDates?.length));
  const allHabitDates=habits.flatMap(row=>Array.isArray(row.dates)?row.dates:[]);
  const bestHabit=habits.reduce((best,row)=>{
    let count=0,last='';
    for(const date of [...new Set(Array.isArray(row.dates)?row.dates:[])].sort()){
      count=last&&shift(last,1)===date?count+1:1;
      best=Math.max(best,count);last=date;
    }
    return best;
  },0);
  return [
    {title:'Первый шаг',detail:'Выполнить задачу',on:hasTask,Icon:CheckCheck},
    {title:'Своя привычка',detail:'Сделать отметку',on:allHabitDates.length>0,Icon:Flame},
    {title:'Пять дней',detail:'Отмечать одну привычку пять дней подряд',on:bestHabit>=5,Icon:Award},
    {title:'Цель достигнута',detail:'Завершить цель',on:goals.some(x=>Number(x.target)>0&&Number(x.amount)>=Number(x.target)),Icon:Target},
  ];
}

function Milestones({levels}) {
  const [active,setActive]=useState(null);
  const badge=levels.find(level=>level.title===active);
  const Medal=badge?.Icon;
  return <><ul className="milestones">{levels.map(({title,detail,on,Icon},i)=><li key={title} className={on?'earned':''} data-medal={i}>
    <button type="button" className="medal-button" onClick={()=>setActive(title)}><span className="milestone-icon"><Icon size={25}/></span>
    <strong>{title}</strong><small>{on?'Открыто':detail}</small></button>
  </li>)}</ul>{badge && <Dialog title={badge.title} close={()=>setActive(null)}>
    <div className="medal-detail"><span className="milestone-icon"><Medal size={38}/></span><strong>{badge.on?'Значок открыт':'Значок ещё закрыт'}</strong>
      <p>{badge.detail}</p></div></Dialog>}</>;
}

export function syncText(sync) {
  return {
    synced: 'Данные синхронизированы', syncing: 'Синхронизация…', loading: 'Подключение к облаку…',
    local: 'Локальное сохранение', error: 'Синхронизация недоступна. Изменения сохранены на устройстве.',
  }[sync];
}

export function Activity({ items, habits, goals, today, navigate, initData }) {
  const [period, setPeriod] = useState('week');
  const [activeDay,setActiveDay]=useState(today);
  const count=period==='week'?7:30;
  const start=shift(today,-(count-1));
  const days=Array.from({length:count},(_,i)=>shift(start,i));
  const inspectDay=date=>{
    const tasks=items.filter(x=>kindOf(x)==='task'&&occurrence(x,date)===date);
    return {date,tasks:tasks.length,done:tasks.filter(row=>doneOn(row,date)).length,
      workouts:items.filter(row=>kindOf(row)==='sport'&&row.date===date).length,
      habits:habits.filter(row=>row.dates?.includes(date)).length};
  };
  const measure=row=>({...row,value:row.done+row.workouts+row.habits});
  const activity=days.map(inspectDay).map(measure);
  const recent=Array.from({length:84},(_,index)=>measure(inspectDay(shift(today,index-83))));
  const maxRecent=Math.max(1,...recent.map(day=>day.value));
  const chosen=activity.find(x=>x.date===activeDay)||activity.at(-1);
  const sum=key=>activity.reduce((v,row)=>v+row[key],0);
  const done=sum('done'), tasks=sum('tasks'), maximum=Math.max(1,...activity.map(row=>row.value));
  const counts=[
    ['Отметок привычек',sum('habits'),Flame],
    ['Тренировок',sum('workouts'),Dumbbell],
    ['Целей достигнуто',goals.filter(goal=>Number(goal.target)>0&&Number(goal.amount)>=Number(goal.target)).length,Target],
  ];
  return <div className="flow activity-screen"><Heading title="Продуктивность" subtitle="Задачи, привычки и цели" icon={ChartNoAxesColumn}/>
    <Tabs options={[['week','Неделя'],['month','Месяц']]} value={period} onChange={setPeriod} label="Период активности"/>
    <div className="card habit-summary activity-summary"><div><small>Задачи за период</small><h2>{done} из {tasks}</h2><p className="muted">Учитываются и повторяющиеся задачи</p></div>
      <Ring value={tasks?Math.round(100*done/tasks):0} label="выполнено"/></div>
    <Section title="Активность по дням" className="card"><div className={'daily-activity '+period} role="group" aria-label="Выбрать день">{activity.map(({date,value},i)=>
      <button key={date} type="button" onClick={()=>setActiveDay(date)} aria-label={dayLabel(date)+' · '+value} aria-pressed={chosen.date===date}>
        <span><i style={{'--day-value':100*value/maximum+'%'}}/></span>{(period==='week'||i%7===0)&&<small>{date.slice(-2)}</small>}</button>)}</div>
      <div className="activity-inspect"><strong>{dayLabel(chosen.date)}</strong><small>{chosen.done} из {chosen.tasks} задач · {chosen.habits} отметок · {chosen.workouts} тренировок</small>
        <button className="link" onClick={()=>navigate('calendar',chosen.date)}>Открыть день <ChevronRight size={14}/></button></div>
    </Section>
    <Section className="card wb-heat activity-heat" title="Карта активности">
      <div className="wb-heatmap">{recent.map(({date,value})=><button type="button" key={date} data-intensity={value?Math.ceil(value/maxRecent*4):0}
        aria-label={dayLabel(date)+' · '+value} aria-pressed={chosen.date===date} onClick={()=>{
          if(date<start){setActiveDay(date);navigate('calendar',date);}else setActiveDay(date);
        }}/>)}</div>
      <p className="wb-heat-foot">Последние 12 недель <span>Меньше <i/><i/><i/><i/> Больше</span></p>
    </Section>
    <div className="progress-stats">{counts.map(([label,value,Icon])=><div className="card" key={label}><Icon size={17}/><strong>{value}</strong><small>{label}</small></div>)}</div>
    <Section title="Достижения" className="card progress-profile"><Milestones levels={buildMilestones(items,habits,goals,today)}/></Section>
    <Section title="Соревнования с друзьями" className="card friend-challenge" action={<span className="glyph"><Award size={19}/></span>}>
      <strong>Недельный вызов</strong><p>Отдельный топ для друзей по приглашению. Баллы за выполненные задачи и отметки привычек.</p>
      <small>Макет раздела. Приглашения и совместный счёт ещё не подключены.</small>
    </Section>
    <RankingPanel initData={initData} personal={activity.slice(-7).reduce((total,day)=>total+day.done+day.habits,0)}/>
  </div>;
}
