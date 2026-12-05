import React, { useState } from 'react';
import { ArrowUpRight, CalendarDays, ChevronRight, ChartNoAxesColumn, ChefHat, Clock3, Flame, Search, Target, Wallet } from 'lucide-react';
import { dayLabel, doneOn, kindOf, money, occurrence, repeats, shift, titleOf, total, when } from './model.js';
import { Rows, Section, TaskIcon, timeRange } from './ui.jsx';
import { Schedule, Week } from './planner.jsx';
import { DailyOrbit } from './orbit.jsx';
import { ProfileAvatar } from './profile-card.jsx';
import KitchenArt from './kitchen-art.jsx';
import './home-polish.css';

const agendaTypes = new Set(['task','event','birthday','sport','subscription']);

export default function Home({ user, profile, items, habits, meals, today, navigate, actions, store }) {
  const name=profile?.name||user?.first_name||'';
  const [query,setQuery]=useState('');
  const needle=query.trim().toLocaleLowerCase('ru');
  const results=needle ? items.filter(row=>agendaTypes.has(kindOf(row))&&[titleOf(row),row.notes].some(v=>String(v||'').toLocaleLowerCase('ru').includes(needle))).sort(when).slice(0,7) : [];
  const planned = day => items.filter(row=>agendaTypes.has(kindOf(row))&&occurrence(row,day)===day);
  const tasks=planned(today).filter(row=>kindOf(row)==='task');
  const done=tasks.filter(row=>doneOn(row,today)).length;
  const checked=habits.filter(habit=>habit.dates?.includes(today)).length;
  const income=total(items.filter(row=>kindOf(row)==='income'));
  const spending=items.filter(row=>kindOf(row)==='expense').reduce((sum,row)=>sum+Math.abs(Number(row.amount)||0),0);
  const upcoming = kinds => items.filter(row=>kinds.includes(kindOf(row))&&(!row.done||repeats(row)))
    .map(row=>({row,date:occurrence(row,today)}))
    .filter(({row,date})=>date&&date<=shift(today,30)&&!doneOn(row,date))
    .map(({row,date})=>({...row,date})).sort(when);
  const events=upcoming(['event','birthday','sport']);
  const featured=events[0];
  const rhythm=tasks.length ? Math.round(done/tasks.length*100) : 0;
  const progressTitle=!tasks.length?'Свободный день':done===tasks.length?'Всё по плану':done>0?'В своём ритме':'Начнём с первого';
  return <div className="flow home-screen home-premium">
    <header className="home-intro home-welcome">
      <div><p className="home-date"><span className="home-date-dot" aria-hidden="true"/>{dayLabel(today,{weekday:'long',day:'numeric',month:'long'})}</p>
      <h1>Привет, {name || 'друг'}</h1></div>
      <button className="avatar-chip" onClick={()=>navigate('profile')} aria-label="Открыть профиль">
        <ProfileAvatar profile={profile} name={name} size={20}/>
      </button>
    </header>
    <div className="home-search">
      <label className="home-search-input"><Search size={18}/><input aria-label="Поиск по задачам и событиям" type="search" placeholder="Поиск по задачам и событиям" value={query} onChange={event=>setQuery(event.target.value)}/></label>
      {needle && <section className="card home-search-results" aria-label="Результаты поиска">
        {results.length?results.map(row=><button type="button" key={row.id} onClick={()=>navigate('calendar',row.date)}>
          <span>{titleOf(row)}</span><small>{dayLabel(row.date)}{row.time?' · '+timeRange(row):''}</small><ArrowUpRight size={14}/></button>):<p>Ничего не найдено</p>}
      </section>}
    </div>
    <section className="home-mission signature-mission" aria-label="План на сегодня">
      <div className="mission-inner"><div className="mission-copy">
        <p className="mission-kicker"><span aria-hidden="true"/> Орбита дня</p>
        <h2>{progressTitle}</h2>
        <p className="signature-summary">{tasks.length? <><strong>{done} из {tasks.length}</strong> задач выполнено</>:'Добавь первую задачу или оставь день свободным.'}</p>
        <button className="mission-action" onClick={()=>navigate('calendar',today)}>К расписанию <ArrowUpRight size={16}/></button>
      </div>
      <DailyOrbit progress={rhythm} hasTasks={tasks.length>0}/></div>
      <div className="mission-week"><Week selected={today} active={day=>planned(day).some(r=>!doneOn(r,day))} onSelect={day=>navigate('calendar',day)}/></div>
    </section>
    {featured && <button className="card home-upnext" onClick={()=>navigate('calendar',featured.date)}>
      <span className="glyph"><TaskIcon row={featured} fallback={CalendarDays} size={20}/></span><span className="event-copy"><small>Ближайшее событие</small><strong>{titleOf(featured)}</strong></span>
      <span className="signature-event-time"><Clock3 size={13}/>{featured.date===today&&featured.time ? timeRange(featured) : dayLabel(featured.date)}</span><ChevronRight size={17} aria-hidden="true"/>
    </button>}
    <div className="split dashboard home-insights">
      <button className="card home-tile cash" onClick={()=>navigate('finance')}><span className="glyph mint"><Wallet size={19}/></span><ArrowUpRight className="tile-arrow" size={16} aria-hidden="true"/>
        <small>Баланс</small><strong>{money(income-spending)}</strong></button>
      <button className="card home-tile habits" onClick={()=>navigate('habits')}><span className="glyph"><Flame size={19}/></span><ArrowUpRight className="tile-arrow" size={16} aria-hidden="true"/>
        <small>Привычки сегодня</small><strong>{checked}<span> / {habits.length}</span></strong></button>
    </div>
    <div className="signature-section"><span>Быстрый доступ</span></div>
    <div className="home-shortcuts" role="group" aria-label="Быстрые переходы">
      {[[ChefHat,'Кухня','kitchen'],[Target,'Цели','goals'],[ChartNoAxesColumn,'Продуктивность','stats']].map(([Icon,label,key])=>
        <button key={key} className="secondary" onClick={()=>navigate(key)}><Icon size={16}/>{label}</button>)}
    </div>
    <Schedule items={items} selected={today} actions={actions} store={store} title="Дела на сегодня"/>
    <Section title="Моя кухня">
      <div className="home-kitchen-grid">{[['fridge','Холодильник'],['shopping','Список покупок'],['recipes','Рецепты']].map(([mode,label])=><button type="button" key={mode} className="card" onClick={()=>navigate('kitchen',mode)}><KitchenArt kind={mode}/><strong>{label}</strong></button>)}</div>
    </Section>
    <Section title="Меню на сегодня" action={<button className="link" onClick={()=>navigate('kitchen')}>Кухня <ArrowUpRight size={14}/></button>}><Rows rows={meals.filter(row=>row.date===today)} detail={row=>row.meal}
      empty="На сегодня блюда не запланированы."/></Section>
    <Section title="Ближайшие события"><Rows rows={events.slice(0,5)}
      leading={row=><TaskIcon row={row} fallback={CalendarDays}/>} detail={row=>[dayLabel(row.date),timeRange(row)].filter(Boolean).join(' · ')} empty="В ближайшие 30 дней событий нет."/></Section>
    <Section title="Предстоящие платежи" action={<button className="link" onClick={()=>navigate('subscriptions')}>Платежи <ArrowUpRight size={14}/></button>}><Rows rows={upcoming(['subscription']).slice(0,5)}
      detail={row=>dayLabel(row.date)} amount={row=>money(row.amount)} empty="В ближайшие 30 дней платежей нет."/></Section>
  </div>;
}
