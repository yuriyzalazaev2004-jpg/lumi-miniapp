import React, { useRef, useState } from 'react';
import { Activity, CalendarDays, Check, ChevronLeft, ChevronRight, Flame, Heart, Pencil, Sparkles, Target, Trash2, Trophy, Wallet } from 'lucide-react';
import { asDate, dayLabel, keys, list, money, shift, streak, titleOf } from './model.js';
import { field, required } from './records.js';
import { Month } from './planner.jsx';
import { cycleCheckKey, cycleForecast, cycleMarks, readCycleCheck, validatePeriod, writeCycleCheck } from './cycle-forecast.js';
import { Add, Dialog, Empty, Heading, IconButton, Rows, Section, Tabs } from './ui.jsx';

import './wellbeing-polish.css';

function HabitRing({ value, children, className = '' }) {
  return <span className={'wb-ring ' + className} style={{ '--wb-value': value + '%' }}>
    <span>{children}</span>
  </span>;
}

export function Habits({ habits, store, today, actions }) {
  const [habitFilter,setHabitFilter]=useState('all');
  const [picked, setPicked] = useState(null);
  const selected = picked || today;
  const setSelected = setPicked;
  const [monthOpen, setMonthOpen] = useState(false);
  const marks = {};
  const counts = {};
  habits.forEach(habit => new Set(habit.dates || []).forEach(day => {
    counts[day] = (counts[day] || 0) + 1;
    marks[day] = 'Есть выполнения';
  }));
  const done = counts[selected] || 0;
  const score = habits.length ? Math.round(100 * done / habits.length) : 0;
  const best = habits.reduce((record, habit) => {
    let current = 0;
    let previous = '';
    for (const date of [...new Set(habit.dates || [])].sort()) {
      current = previous && shift(previous, 1) === date ? current + 1 : 1;
      record = Math.max(current, record);
      previous = date;
    }
    return record;
  }, 0);
  const start = shift(selected, -((asDate(selected).getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, index) => shift(start, index));
  const endOfCurrentWeek = shift(today, 6 - (asDate(today).getDay() + 6) % 7);
  const heatmap = Array.from({ length: 84 }, (_, index) => shift(endOfCurrentWeek, index - 83));
  const weekTotal = days.reduce((sum, day) => sum + (counts[day] || 0), 0);
  function toggle(row, day = selected) {
    if (day > today) return;
    actions.attempt(() => store.update(keys.habits, value => list(value).map(habit => {
      if (habit.id !== row.id) return habit;
      const dates = habit.dates || [];
      return { ...habit, dates: dates.includes(day) ? dates.filter(date => date !== day) : [...dates, day] };
    })));
  }
  return <div className="flow wb-screen wb-habits"><Heading title="Привычки" subtitle="Ежедневный ритм" icon={Flame}/>
    <section className="card wb-overview" aria-label="Прогресс привычек">
      <div className="wb-summary"><div><span className="wb-eyebrow"><Activity size={14}/>{selected === today ? 'Сегодня' : dayLabel(selected)}</span>
        <h2>{done} из {habits.length}</h2><p>привычек выполнено</p></div>
        <HabitRing className="wb-ring-main" value={score}><strong>{score}%</strong></HabitRing></div>
      <div className="wb-bars" role="group" aria-label="Отметки за неделю">{days.map(day => {
        const count = counts[day] || 0;
        return <button key={day} onClick={() => setSelected(day)} aria-pressed={selected === day}
          aria-label={dayLabel(day) + ' · выполнено ' + count}>
          <i aria-hidden="true" style={{ '--wb-value': (habits.length ? count / habits.length * 100 : 0) + '%' }}/><small>{dayLabel(day, { weekday: 'short' })}</small>
        </button>;
      })}</div>
      <div className="wb-summary-footer"><span>Выполнений за неделю</span><strong>{weekTotal}</strong></div>
    </section>
    <section className="card wb-week" aria-label="Выбор дня">
      <div className="wb-week-heading"><IconButton icon={ChevronLeft} label="Предыдущая неделя" onClick={() => setSelected(shift(selected, -7))}/>
        <strong>{dayLabel(selected, { month: 'long', year: 'numeric' })}</strong>
        <IconButton icon={ChevronRight} label="Следующая неделя" onClick={() => setSelected(shift(selected, 7))}/></div>
      <div className="wb-week-days">{days.map(day => <button key={day} onClick={() => setSelected(day)} aria-pressed={selected === day}
        aria-current={day === today ? 'date' : undefined} aria-label={dayLabel(day)}>
        <small>{dayLabel(day, { weekday: 'short' })}</small><strong>{Number(day.slice(-2))}</strong><i className={marks[day] ? 'has-activity' : ''}/>
      </button>)}</div>
    </section>
    <Section title={selected === today ? 'Привычки на сегодня' : 'Отметки · ' + dayLabel(selected)} action={<Add onClick={() => actions.habit()}/>}>
      {!habits.length && <div className="card"><Empty>Добавьте первую привычку и отмечайте её выполнение.</Empty></div>}
      <Tabs options={[[ 'all','Все'],['open','Осталось'],['done','Отмечены']]} value={habitFilter} onChange={setHabitFilter} label="Фильтр привычек"/>
      {habits.length>0 && !habits.some(h=>habitFilter==='all'||Boolean(h.dates?.includes(selected))===(habitFilter==='done')) && <div className="card"><Empty>В этой группе нет привычек.</Empty></div>}
      <div className="habit-list">{habits.map((habit, index) => {
        if(habitFilter!=='all'&&Boolean(habit.dates?.includes(selected))!==(habitFilter==='done'))return null;
        const dates = habit.dates || [];
        const selectedDone = dates.includes(selected);
        const weeklyDone = days.filter(day => dates.includes(day)).length;
        const series = streak(dates, today);
        return <article className="card wb-habit" data-tone={index % 3} key={habit.id}>
          <div className="wb-habit-head"><span className="wb-habit-icon"><Flame size={19}/></span><div className="wb-habit-title"><strong>{titleOf(habit)}</strong><small>Серия {series} дн. · Всего {dates.length}</small></div>
            {selected <= today && <button className="wb-habit-check" type="button" aria-label={selectedDone ? 'Снять отметку' : 'Отметить выполнение'}
              aria-pressed={selectedDone} onClick={() => toggle(habit)}><HabitRing value={selectedDone ? 100 : 0}><Check size={19}/></HabitRing></button>}
          </div>
          <div className="wb-habit-progress"><span>Прогресс за неделю</span><strong>{weeklyDone} / 7</strong></div>
          <div className="wb-meter"><i style={{ '--wb-value': weeklyDone / 7 * 100 + '%' }}/></div>
          <div className="wb-habit-days">{days.map(day => <button disabled={day > today} key={day} className={day === selected ? 'wb-day-active' : undefined}
            aria-label={titleOf(habit) + ' · ' + dayLabel(day)} aria-pressed={dates.includes(day)} onClick={() => toggle(habit, day)}>
            <HabitRing value={dates.includes(day) ? 100 : 0}>{dates.includes(day) ? <Check size={14}/> : Number(day.slice(-2))}</HabitRing>
          </button>)}</div>
          <div className="wb-habit-actions">
            <IconButton icon={Pencil} label={'Изменить: ' + titleOf(habit)} onClick={() => actions.habit(habit)}/>
            <IconButton icon={Trash2} label={'Удалить: ' + titleOf(habit)} onClick={() => actions.remove(keys.habits, habit)}/>
          </div>
        </article>;
      })}</div>
    </Section>
    <section className="card wb-heat" aria-label="Последние 12 недель">
      <div className="wb-heat-heading"><div><span className="wb-eyebrow"><CalendarDays size={14}/> История</span><h2>Карта активности</h2></div>
        <button className="secondary" aria-expanded={monthOpen} onClick={() => setMonthOpen(!monthOpen)}>Календарь</button></div>
      <div className="wb-heatmap">{heatmap.map(day => <button key={day} disabled={day > today} type="button"
        aria-label={dayLabel(day) + ' · выполнено ' + (counts[day] || 0)}
        aria-pressed={selected === day} data-intensity={counts[day] ? Math.ceil(counts[day] / habits.length * 4) : 0}
        title={dayLabel(day) + ' · ' + (counts[day] || 0)} onClick={() => setSelected(day)}/>)}</div>
      <p className="wb-heat-foot">Последние 12 недель <span>Меньше <i/><i/><i/><i/> Больше</span></p>
    </section>
    {monthOpen && <Month selected={selected} onSelect={setSelected} marks={marks}/>}
    <Section title="Достижения" className="wb-achievement">
      <div className="wb-medals">{[1, 5, 10].map((days, index) => {
        const Icon = [Sparkles, Flame, Trophy][index];
        return <div key={days} className="card" data-earned={best >= days}><span><Icon size={22}/></span><strong>{days} {days === 1 ? 'день' : 'дней'}</strong>
          <small>{best >= days ? 'Получено' : 'Впереди'}</small></div>;
      })}</div>
    </Section>
  </div>;
}

export function Goals({ goals, actions }) {
  const [detailId,setDetailId]=useState(null);
  const detail=goals.find(row=>row.id===detailId);
  const completed = goals.filter(goal => Number(goal.target) > 0 && Number(goal.amount) >= Number(goal.target)).length;
  const savings = goals.filter(row => row.goalType !== 'personal');
  return <div className="flow wb-screen wb-goals"><Heading title="Мои цели" subtitle="Личные цели и накопления" icon={Target}/>
    <div className="hero finance-hero ledger"><span className="ledger-mark"><Trophy size={96} strokeWidth={1}/></span><small>Всего накоплено</small>
      <strong>{money(savings.reduce((sum, goal) => sum + (Number(goal.amount) || 0), 0))}</strong>
      <p>{completed} из {goals.length} целей достигнуто</p><button className="primary goal-create" onClick={()=>actions.goal(null,'savings')}>Создать цель накоплений</button></div>
    {[[ 'personal', 'Личные цели'], ['savings', 'Накопления']].map(([type, title]) =>
      <Section key={type} title={title} action={<Add onClick={() => actions.goal(null, type)}/>}>
        {!goals.some(row => (row.goalType || 'savings') === type) && <div className="card"><Empty>Записей пока нет.</Empty></div>}
        <div className="goal-grid">{goals.filter(row => (row.goalType || 'savings') === type).map(row => {
          const value = type === 'savings' ? money : number => Number(number) || 0;
          const percent = row.target > 0 ? Math.round(100 * (Number(row.amount) || 0) / row.target) : 0;
          const Icon = type === 'savings' ? Wallet : Target;
          return <article className="card goal-card" key={row.id}><div className="goal-top"><span className="glyph"><Icon size={19}/></span>
            <IconButton icon={Pencil} label={'Изменить: ' + titleOf(row)} onClick={() => actions.goal(row)}/>
            <IconButton icon={Trash2} label={'Удалить: ' + titleOf(row)} onClick={() => actions.remove(keys.goals, row)}/></div>
            <h3><button className="goal-open" onClick={()=>setDetailId(row.id)}>{titleOf(row)} <ChevronRight size={14}/></button></h3><small>{row.date ? dayLabel(row.date) : title}</small>
            <div className="goal-values"><span><small>Достигнуто</small><strong>{value(row.amount)}</strong></span>
              <span><small>Цель</small><strong>{value(row.target)}</strong></span></div>
            <div className="progress-track"><i style={{ '--bar': Math.min(100, Math.max(0, percent)) + '%' }}/></div>
            <small>{percent}%</small>{row.notes && <small>{row.notes}</small>}
          </article>;
        })}</div>
      </Section>)}
    {detail && <Dialog title={titleOf(detail)} close={()=>setDetailId(null)}>
      <div className="goal-sheet"><div><small>Достигнуто</small><strong>{detail.goalType==='personal'?Number(detail.amount)||0:money(detail.amount)}</strong></div>
        <div><small>Цель</small><strong>{detail.goalType==='personal'?Number(detail.target)||0:money(detail.target)}</strong></div></div>
      {detail.date && <p>Плановая дата: {dayLabel(detail.date,{day:'numeric',month:'long',year:'numeric'})}</p>}
      {detail.notes && <p>{detail.notes}</p>}
      <button className="primary" onClick={()=>{setDetailId(null);actions.goal(detail);}}>Обновить прогресс</button>
    </Dialog>}
  </div>;
}

const cycleDate = date => dayLabel(date, { day: 'numeric', month: 'long' });
const cycleRange = (start, end) => start === end ? cycleDate(start) : cycleDate(start) + ' – ' + cycleDate(end);

export function Cycle({ store, today, actions }) {
  const [selected, setSelected] = useState(today);
  const calendar = useRef(null);
  const notes = list(store.read(keys.cycleNotes));
  const settings = { length: 28, duration: 5, ...store.read(keys.cycleSettings) };
  const { periods, last, expected, delay, horizon, projections, marks, showFertility } =
    cycleForecast(store.read(keys.periods), settings, today);
  const checkId = expected ? cycleCheckKey(last.start, expected) : '';
  const checked = checkId && readCycleCheck(store.read(keys.cycleChecks), checkId);
  const selectedPeriod = periods.find(row => row.start <= selected && (row.end || row.start) >= selected);
  const currentPeriod = periods.find(row => row.start <= today && (row.end || row.start) >= today);
  function showInCalendar(date) {
    setSelected(date);
    calendar.current?.focus({ preventScroll: true });
    calendar.current?.scrollIntoView({ block: 'start' });
  }
  function openRecording(date, existing = null) {
    periodEditor(existing || periods.find(row => row.start <= date && (row.end || row.start) >= date), date);
  }
  function periodEditor(row, date = selected <= today ? selected : today) {
    actions.edit(keys.periods, { title: row ? 'Изменить период' : 'Записать начало месячных', original: row,
      initial: { start: date, ...row },
      fields: [required('start', 'Дата начала', 'date', { max: today }), field('end', 'Дата окончания', 'date', { max: today })],
      validate: values => validatePeriod(values, today, store.read(keys.periods), row) });
  }
  function markNotStarted(clear = false) {
    if (!expected || expected > today) return;
    actions.attempt(() => store.update(keys.cycleChecks, value => writeCycleCheck(value, checkId, clear ? '' : today)));
  }
  function noteEditor(row) {
    actions.edit(keys.cycleNotes, { title: row ? 'Изменить заметку' : 'Новая заметка', original: row,
      initial: { date: selected, ...row }, fields: [required('date', 'Дата', 'date'), required('text', 'Самочувствие и симптомы', 'textarea')] });
  }
  function editSettings() {
    actions.setEditor({ title: 'Настройки цикла', initial: settings, fields: [
      required('length', 'Длина цикла, дн.', 'number', { min: 15, max: 90, step: 1 }),
      required('duration', 'Длительность менструации, дн.', 'number', { min: 1, max: 15, step: 1 }),
    ], save: value => store.update(keys.cycleSettings, current => ({ ...current, ...value })) });
  }
  return <div className="flow wb-screen wb-cycle"><Heading title="Женское здоровье" subtitle="Цикл и самочувствие" icon={Heart}/>
    <div className="hero cycle-hero"><span className="cycle-orbit"><Heart size={28}/></span><div>
      <small>{delay ? 'От ожидаемой даты' : 'Ориентировочное начало'}</small>
      <h2>{delay ? 'Задержка: ' + delay + ' дн.' : expected ? cycleDate(expected) : 'Добавьте дату начала'}</h2>
      {delay > 0 && <p>Ожидалось {cycleDate(expected)}. Начало пока не записано.</p>}
      <button className="hero-link" onClick={editSettings}>Настройки цикла</button>
    </div></div>
    <div className="card cycle-checkin">
      <div className="cycle-checkin-buttons">
        <button className="primary" type="button" onClick={() => openRecording(today, currentPeriod)}>{currentPeriod ? 'Изменить даты' : 'Начались'}</button>
        {expected && expected <= today && <button className="secondary" type="button" disabled={Boolean(checked)} onClick={() => markNotStarted()}>Не начались</button>}
      </div>
      {checked && expected <= today && <div className="cycle-checkin-status">
        <small role="status">Отмечено «Не начались» · {cycleDate(checked.date)}</small>
        <button className="link" type="button" onClick={() => markNotStarted(true)}>Отменить отметку</button>
      </div>}
    </div>
    <div ref={calendar} tabIndex={-1} role="region" aria-label="Календарь цикла"><Month selected={selected} onSelect={setSelected} marks={marks} followNavigation/></div>
    <div className="card cycle-day-detail">
      <div><strong>{cycleDate(selected)}</strong><small>{marks[selected]?.label || 'Нет отметки о цикле'}</small></div>
      {selected <= today && <button className="secondary" type="button" onClick={() => openRecording(selected, selectedPeriod)}>
        {selectedPeriod ? 'Изменить период' : 'Записать начало'}
      </button>}
    </div>
    <section className="card cycle-legend" aria-label="Обозначения календаря">
      {Object.values(cycleMarks).filter(mark => (showFertility || !['fertile','ovulation'].includes(mark.kind)) && (mark.kind !== 'late' || delay)).map(mark =>
        <div key={mark.kind}><span className={'cycle-mark ' + mark.kind}/>{mark.label}</div>)}
      <p>Прогноз приблизительный. Календарь не подтверждает овуляцию и не подходит для контрацепции.</p>
    </section>
    <Section title="Прогноз на 6 месяцев" className="cycle-projection">
      {projections.length ? <div className="card">
        <p>До {cycleDate(horizon)} · даты пересчитываются после записи нового начала.</p>
        {delay > 0 && <p>Пока новое начало не записано, следующие даты особенно условны.</p>}
        {!showFertility && <p>Для указанной длины цикла показываем даты менструаций без оценки овуляции.</p>}
        <ol>{projections.map(row => <li key={row.start}>
          <button type="button" className="cycle-projection-row" onClick={() => showInCalendar(row.start)} aria-label={'Открыть в календаре ' + cycleDate(row.start)}>
            <span className="cycle-mark predicted" aria-hidden="true"/>
            <span><strong>Месячные: {cycleRange(row.start, row.end > horizon ? horizon : row.end)}</strong>
              {row.ovulation && row.ovulation >= today && <><small>Ориентировочное окно: {cycleRange(row.fertileStart, row.ovulation)}</small>
              <small>Предполагаемая овуляция: {cycleDate(row.ovulation)}</small></>}
            </span><ChevronRight size={17} aria-hidden="true"/>
          </button>
        </li>)}</ol>
      </div> : <div className="card"><Empty>Чтобы увидеть прогноз, запишите начало последних месячных.</Empty></div>}
    </Section>
    <Section title="История менструаций" action={<Add onClick={() => periodEditor()}/>}>
      <Rows rows={periods.map(row => ({ ...row, title: dayLabel(row.start) }))} edit={periodEditor}
        remove={row => actions.remove(keys.periods, row)} detail={row => row.end ? 'До ' + dayLabel(row.end) : 'Дата окончания не указана'}/>
    </Section>
    <Section title={'Самочувствие · ' + dayLabel(selected)} action={<Add onClick={() => noteEditor()}>Заметка</Add>}>
      <Rows rows={notes.filter(row => row.date === selected).map(row => ({ ...row, title: row.text }))} edit={noteEditor}
        remove={row => actions.remove(keys.cycleNotes, row)}/>
    </Section>
  </div>;
}
