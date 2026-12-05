import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Bell, Cake, CalendarDays, Check, ChevronLeft, ChevronRight, Circle, Dumbbell, ListTodo, Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import { asDate, dayKey, dayLabel, doneOn, keys, kindOf, list, occurrence, repeats, shift, when } from './model.js';
import { Add, Heading, IconButton, Tabs, TaskIcon, timeRange } from './ui.jsx';
import { reminderOptions, timedReminderKey } from './timed-reminders.js';
import './planner-polish.css';

export function Month({ selected, onSelect, marks = {}, followNavigation = false }) {
  const [month, setMonth] = useState(() => selected.slice(0, 7) + '-01');
  useEffect(() => setMonth(selected.slice(0, 7) + '-01'), [selected]);
  const first = asDate(month);
  const offset = (first.getDay() + 6) % 7;
  const monthDays = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const dayMark = day => typeof marks === 'function' ? marks(day) : marks[day];
  const days = Math.ceil((offset + monthDays) / 7) * 7;
  function change(delta) {
    const nextMonth = dayKey(new Date(first.getFullYear(), first.getMonth() + delta, 1, 12));
    setMonth(nextMonth);
    if (followNavigation) onSelect(nextMonth);
  }
  return <div className="card month">
    <div className="section-head"><IconButton icon={ChevronLeft} label="Предыдущий месяц" onClick={() => change(-1)}/>
      <strong>{first.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}</strong>
      <IconButton icon={ChevronRight} label="Следующий месяц" onClick={() => change(1)}/></div>
    <div className="month-grid">{['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(label => <small key={label}>{label}</small>)}
      {Array.from({ length: days }, (_, index) => {
        const day = shift(month, index - offset);
        const mark = dayMark(day);
        const markLabel = typeof mark === 'string' ? mark : mark?.label;
        const markKind = typeof mark === 'string' ? (mark === 'Прогноз' ? 'predicted' : '') : mark?.kind;
        return <button key={day} aria-pressed={selected === day} aria-current={day === dayKey() ? 'date' : undefined}
          aria-label={dayLabel(day, { day: 'numeric', month: 'long', year: 'numeric' }) + (markLabel ? ' · ' + markLabel : '')}
          className={day.slice(0, 7) === month.slice(0, 7) ? '' : 'outside'} onClick={() => onSelect(day)}>
          {Number(day.slice(-2))}{markLabel && <i className={markKind || undefined} aria-hidden="true"/>}</button>;
      })}</div>
  </div>;
}
export function Week({ selected, onSelect, active }) {
  const start = shift(selected, -((asDate(selected).getDay() + 6) % 7));
  return <div className="week-strip" role="group" aria-label="Дни недели">
    {Array.from({ length: 7 }, (_, index) => {
      const day = shift(start, index);
      return <button key={day} aria-label={dayLabel(day, { weekday: 'long', day: 'numeric', month: 'long' })}
        aria-pressed={day === selected} aria-current={day === dayKey() ? 'date' : undefined} onClick={() => onSelect(day)}>
        <small>{dayLabel(day, { weekday: 'short' })}</small><strong>{Number(day.slice(-2))}</strong>
        <i className={active?.(day) ? 'marked' : ''}/>
      </button>;
    })}
  </div>;
}

const plannerKinds = new Set(['task', 'event', 'birthday', 'sport', 'subscription']);
const kinds = {
  task: [ListTodo, 'Задача'], event: [CalendarDays, 'Событие'],
  birthday: [Cake, 'День рождения'], sport: [Dumbbell, 'Тренировка'], subscription: [Wallet, 'Платёж'],
};
function onDay(items, day) {
  return items.filter(row => plannerKinds.has(kindOf(row)) && occurrence(row, day) === day).sort(when);
}
function rowDetail(row) {
  if (row.notes) return row.notes;
  return kindOf(row) === 'sport' && (row.minutes || row.duration) ? (row.minutes || row.duration) + ' мин' : '';
}
export function Schedule({ items, actions, selected, store, showAdd = true, title = 'Расписание' }) {
  const rows = onDay(items, selected);
  const tasks = rows.filter(row => kindOf(row) === 'task');
  const complete = tasks.filter(row => doneOn(row, selected)).length;
  function toggle(row) {
    if (!repeats(row)) { actions.toggle(keys.items, row); return; }
    actions.attempt(() => store.update(keys.items, value => list(value).map(item => {
      if (item.id !== row.id) return item;
      const checked = doneOn(item, selected);
      const dates = item.completedDates || [];
      return { ...item, done: item.date === selected ? false : item.done,
        completedDates: checked ? dates.filter(day => day !== selected) : [...dates, selected] };
    })));
  }
  const slots = new Map();
  for (const row of rows) {
    const time = row.time || '';
    if (!slots.has(time)) slots.set(time, []);
    slots.get(time).push(row);
  }
  const schedule = [...slots].sort(([first], [second]) => first ? second ? first.localeCompare(second) : 1 : -1);
  return <section className="lumi-schedule">
    <div className="section-head planner-section-head">
      <div><h2>{title}</h2>{tasks.length > 0 && <small>{complete} из {tasks.length} задач выполнено</small>}</div>
      {showAdd && <div className="planner-quick-add">
        <Add onClick={() => actions.item('task', null, selected)}>Задача</Add>
        <button className="secondary" onClick={() => actions.item('event', null, selected)}><Plus size={17}/> Событие</button>
      </div>}
    </div>
    {schedule.length ? <ol className="timeline planner-timeline">{schedule.map(([time, entries]) => <li key={time || 'any'}>
      {time ? <time dateTime={time}>{time}</time> : <span className="planner-anytime">Весь день</span>}
      <div className="planner-entries">{entries.map(row => {
        const kind = kindOf(row);
        const [Icon, kindName] = kinds[kind];
        const done = kind === 'task' && doneOn(row, selected);
        return <article className={'slot planner-slot' + (done ? ' planner-slot-done' : '')} data-kind={kind} key={row.id}>
          {kind === 'task'
            ? <IconButton icon={done ? Check : Circle} label={(done ? 'Снять отметку: ' : 'Отметить выполнение: ') + row.title}
                className="icon-button planner-check" aria-pressed={done} onClick={() => toggle(row)}/>
            : <span className="planner-kind-icon" aria-hidden="true"><TaskIcon row={row} fallback={Icon}/></span>}
          <div className="planner-slot-copy">
            <small>{kindName}{row.endTime && row.time ? ' · '+timeRange(row):''}</small><strong>{kind === 'task' && row.taskIcon && <TaskIcon row={row}/>} {row.title}</strong>{rowDetail(row) && <p>{rowDetail(row)}</p>}
          </div>
          <div className="planner-slot-actions">
            <IconButton icon={Pencil} label={'Изменить: ' + row.title} onClick={() => actions.itemRows.edit(row)}/>
            <IconButton icon={Trash2} label={'Удалить: ' + row.title} onClick={() => actions.itemRows.remove(row)}/>
          </div>
        </article>;
      })}</div>
    </li>)}</ol> : <div className="card planner-empty">
      <span className="planner-empty-icon"><CalendarDays size={22}/></span>
      <div><strong>Свободный день</strong><small>Добавьте событие или задачу, чтобы начать планировать.</small></div>
      <button className="link" onClick={() => actions.item('event', null, selected)}>Добавить событие <Plus size={16}/></button>
    </div>}
  </section>;
}
function WeekOverview({ selected, setSelected, items }) {
  const start = shift(selected, -((asDate(selected).getDay() + 6) % 7));
  return <div className="card planner-week-overview" aria-label="Записи недели">
    {Array.from({ length: 7 }, (_, index) => {
      const day = shift(start, index);
      const rows = onDay(items, day);
      return <button key={day} onClick={() => setSelected(day)} aria-pressed={selected === day}>
        <span className="planner-week-date"><small>{dayLabel(day, { weekday: 'short' })}</small><strong>{Number(day.slice(-2))}</strong></span>
        <span className="planner-week-items">{rows.length ? rows.slice(0, 2).map(row => <span key={row.id}>{row.time && <time dateTime={row.time}>{timeRange(row)}</time>}{row.title}</span>)
          : <small>Свободно</small>}
          {rows.length > 2 && <small>Ещё {rows.length - 2}</small>}</span>
        <ChevronRight size={16}/>
      </button>;
    })}
  </div>;
}
function UpcomingTasks({ items, today, setSelected }) {
  const upcoming = items.filter(row => kindOf(row) === 'task').flatMap(row => {
    for (let cursor = shift(today, 1), limit = shift(today, 30); cursor <= limit;) {
      const date = occurrence(row, cursor);
      if (!date || date > limit) return [];
      if (!doneOn(row, date)) return [{ ...row, date }];
      cursor = shift(date, 1);
    }
    return [];
  }).sort(when).slice(0, 8);
  if (!upcoming.length) return null;
  return <section className="planner-upcoming">
    <div className="section-head"><h2>Предстоящие задачи</h2></div>
    <ul className="planner-upcoming-grid">{upcoming.map(row => <li key={row.id}>
      <button className="card" onClick={() => setSelected(row.date)}>
        <span className="planner-upcoming-date"><TaskIcon row={row}/>{dayLabel(row.date)}{row.time ? ' · ' + timeRange(row) : ''}</span>
        <strong>{row.title}</strong><ArrowUpRight size={15} className="planner-upcoming-arrow"/>
      </button>
    </li>)}</ul>
  </section>;
}
export function Planner({ items, actions, today, selected, setSelected, store, navigate }) {
  const [view, setView] = useState('day');
  const marks = day => onDay(items, day).length ? 'Есть записи' : '';
  const period = view === 'week' ? 7 : 1;
  const periodName = view === 'week' ? ['Предыдущая неделя', 'Следующая неделя'] : ['Предыдущий день', 'Следующий день'];
  const dateTitle = dayLabel(selected, { day: 'numeric', month: 'long' });
  return <div className="flow planner-screen">
    <div className="planner-head">
      <Heading title="Мой день" subtitle="Задачи и расписание" icon={CalendarDays}/>
      <div className="planner-quick-add">
        <Add onClick={() => actions.item('task', null, selected)}>Задача</Add>
        <button className="secondary" onClick={() => actions.item('event', null, selected)}><Plus size={17}/> Событие</button>
      </div>
    </div>
    <Tabs options={[[ 'day', 'День'], ['week', 'Неделя'], ['month', 'Месяц']]} value={view} onChange={setView} label="Вид расписания"/>
    <section className="planner-period" aria-label="Выбор даты">
      <div className="planner-date">
        <div><small>{selected === today ? 'Сегодня' : dayLabel(selected, { weekday: 'long' })}</small><h2>{dateTitle}</h2></div>
        <div className="planner-navigation">
          {selected !== today && <button className="link planner-today" onClick={() => setSelected(today)}>Сегодня</button>}
          {view !== 'month' && <>
            <IconButton icon={ChevronLeft} label={periodName[0]} onClick={() => setSelected(shift(selected, -period))}/>
            <IconButton icon={ChevronRight} label={periodName[1]} onClick={() => setSelected(shift(selected, period))}/>
          </>}
        </div>
      </div>
      {view === 'day' && <Week selected={selected} onSelect={setSelected} active={marks}/>}
      {view === 'week' && <WeekOverview selected={selected} setSelected={setSelected} items={items}/>}
      {view === 'month' && <Month selected={selected} onSelect={setSelected} marks={marks} followNavigation/>}
    </section>
    <button className="card planner-reminders" type="button" onClick={()=>navigate('profile')}>
      <span className="glyph"><Bell size={18}/></span><span><strong>Напоминания</strong><small>{reminderOptions.find(([value])=>value===Number(store.read(timedReminderKey)))?.[1]||'Выберите время заранее'} · настройки в профиле</small></span><ChevronRight size={17}/>
    </button>
    <Schedule items={items} selected={selected} actions={actions} store={store} showAdd={false}/>
    <UpcomingTasks items={items} today={today} setSelected={day => { setSelected(day); setView('day'); }}/>
  </div>;
}
