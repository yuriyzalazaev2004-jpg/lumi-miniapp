import Savings from './savings.jsx';
import { FinanceSettings, Insights, MonthlyReport } from './finance-insights.jsx';
import { monthRange, progressPercent, percentLabel } from './finance-core.js';
import './finance-system.css';
import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CalendarDays, ChevronRight, CircleDollarSign, Clock3, Plus, Search, Target, Wallet } from 'lucide-react';
import { asDate, dayKey, dayLabel, kindOf, money, shift, titleOf, total, when } from './model.js';
import { Empty, Heading, Rows, Section, Tabs } from './ui.jsx';
import './finance-polish.css';

const periodOptions = [['week', 'Неделя'], ['month', 'Месяц'], ['year', 'Год'], ['custom', 'Период']];
const colors = ['var(--lf-chart-income)', 'var(--lf-chart-expense)', '#71b9fe', '#efa67d', '#ed88b1', '#a8adc5'];

const series = [
  ['income', 'Доходы', 'var(--lf-chart-income)'],
  ['expense', 'Расходы', 'var(--lf-chart-expense)'],
  ['value', 'Разница', 'var(--lf-chart-value)'],
];
const compact = new Intl.NumberFormat('ru', { notation: 'compact', maximumFractionDigits: 1 });

function Trend({ points, from, to }) {
  const gradient = useId();
  const plot = useRef(null);
  const [width, setWidth] = useState(344);
  useEffect(() => {
    const node = plot.current;
    if (!node) return;
    const measure = () => setWidth(Math.max(220, Math.round(node.getBoundingClientRect().width)));
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const [active, setActive] = useState(null);
  const [visible, setVisible] = useState(['income', 'expense']);
  const enabled = series.filter(([key]) => visible.includes(key));
  const values = points.flatMap(point => enabled.map(([key]) => point[key]));
  const low = values.reduce((min, n) => Math.min(min, n), 0);
  const high = values.reduce((max, n) => Math.max(max, n), 0) || (low === 0 ? 1 : 0);
  const y = value => 146 - (value - low) * 125 / (high - low);
  const elapsed = date => +asDate(date);
  const duration = elapsed(to) - elapsed(from);
  const xEnd = width - 58;
  const xAt = date => duration ? 5 + (xEnd - 5) * (elapsed(date) - elapsed(from)) / duration : (xEnd + 5) / 2;
  const markers = points.map(point => ({ ...point, x: xAt(point.date) }));
  const path = key => markers.map((point,index) => {
    const endY=y(point[key]);
    if(!index) return `M${point.x},${endY}`;
    const previous=markers[index-1], startY=y(previous[key]);
    const gap=Math.min(6,(point.x-previous.x)*.48);
    const startX=point.x-gap;
    return `L${startX},${startY} C${startX+gap*.45},${startY} ${point.x-gap*.45},${endY} ${point.x},${endY}`;
  }).join(' ');
  const selection = markers.find(point => point.date === active) || markers.at(-1);
  const axis = Array.from({length: 5}, (_, index) => high - index / 4 * (high - low));
  const ticks = [...new Set(Array.from({ length: width > 520 ? 9 : 6 }, (_, index) => dayKey(new Date(elapsed(from) + duration * index / (width > 520 ? 8 : 5)))))];

  function inspect(event) {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return;
    const pointer = event.currentTarget.ownerSVGElement.createSVGPoint();
    pointer.x=event.clientX; pointer.y=event.clientY;
    const point=pointer.matrixTransform(matrix.inverse());
    const nearest = markers.reduce((best, marker) => Math.abs(marker.x - point.x) < Math.abs(best.x - point.x) ? marker : best);
    setActive(nearest.date);
  }

  return <div className="trend">
    <div className="legend" role="group" aria-label="Ряды графика">{series.map(([key, label, color]) =>
      <button key={key} aria-pressed={visible.includes(key)} onClick={() => setVisible(current => current.includes(key)
        ? current.length > 1 ? current.filter(value => value !== key) : current : [...current, key])}>
        <i style={{background: color}}/>{label}
      </button>)}</div>
    <output className="chart-detail" aria-live="off"><small>{dayLabel(selection.date)}</small>
      {enabled.map(([key, label, color]) => <span key={key}><i style={{background: color}}/>{label} <strong>{money(selection[key])}</strong></span>)}</output>
    <div className="chart-frame" ref={plot}>
      <svg viewBox={`0 0 ${width} 178`} preserveAspectRatio="none" role="img" aria-label="Накопительный результат по операциям за период">
        <defs><linearGradient id={gradient} x2="0%" y2="100%"><stop stopColor="var(--lf-chart-income)" stopOpacity=".26"/><stop offset="1" stopColor="var(--lf-chart-income)" stopOpacity="0"/></linearGradient></defs>
        <g transform="translate(49 0)">
          {axis.map((value, index) => <g key={index}><line x1="-3" x2={xEnd + 2} y1={y(value)} y2={y(value)} stroke="var(--line)" strokeDasharray="4 4"/>
            <text x="-8" y={y(value)+3} textAnchor="end">{compact.format(value)}</text></g>)}
          {ticks.map((date, index) => {
            const x = xAt(date);
            return <g key={date}><line x1={x} x2={x} y1="20" y2="146" stroke="var(--lumi-fin-grid,var(--line))"/>
              <text x={x} y="166" textAnchor={index === 0 && ticks.length > 1 ? 'start' : index === ticks.length - 1 && ticks.length > 1 ? 'end' : 'middle'}>{dayLabel(date, { day: 'numeric', month: 'numeric' })}</text></g>;
          })}
          {visible.includes('income') && <path d={`${path('income')} L${markers.at(-1).x},${y(0)} L${markers[0].x},${y(0)} Z`} fill={`url(#${gradient})`}/>}
          {enabled.map(([key, , color]) => <path key={key} d={path(key)}
            fill="none" stroke={color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round"/>)}
          <line x1={selection.x} x2={selection.x} y1="16" y2="146" stroke="var(--muted)" strokeDasharray="4 4"/>
          {enabled.map(([key, , color]) => <circle key={key} cx={selection.x} cy={y(selection[key])} r="4" fill={color} stroke="var(--surface)" strokeWidth="1.5"/>)}
          <rect className="chart-target" x="-3" y="12" width={xEnd + 5} height="140" fill="transparent"
            onPointerDown={event => { event.currentTarget.setPointerCapture?.(event.pointerId); inspect(event); }} onPointerMove={event => {
              if (event.pointerType === 'mouse' || event.currentTarget.hasPointerCapture?.(event.pointerId)) inspect(event);
            }}/>
        </g>
      </svg>
    </div>
    {points.length > 1 && <input className="lf-scrubber" aria-label="Дата на графике" aria-valuetext={[dayLabel(selection.date), ...enabled.map(([key, label]) => label + ': ' + money(selection[key]))].join(', ')} type="range" min="0" max={points.length - 1}
      value={markers.indexOf(selection)} onChange={event => setActive(markers[Number(event.target.value)].date)}/>}
  </div>;
}

function Breakdown({ expenses }) {
  const [selected, setSelected] = useState(null);
  const sums = new Map();
  for (const row of expenses) {
    const category = row.category || 'Без категории';
    sums.set(category, (sums.get(category) || 0) + row.amount);
  }
  const values = [...sums].filter(([, amount]) => amount > 0).sort((a, b) => b[1] - a[1]);
  const categories = values.slice(0, 5);
  if (values.length > 5) categories.push(['Остальные категории', values.slice(5).reduce((sum, [, n]) => sum + n, 0)]);
  const sum = total(expenses);
  let offset = 0;
  const segments = categories.map(([, value], index) => {
    const start = offset;
    offset += value / sum * 100;
    return `${colors[index]} ${start}% ${offset}%`;
  });
  const focused = categories.find(([category]) => category === selected);
  return sum > 0 ? <div className="breakdown">
    <div className="donut" style={{ background: 'conic-gradient(' + segments.join(',') + ')' }}><strong>{money(focused ? focused[1] : sum)}<small>{focused ? Math.round(focused[1] / sum * 100) + '%' : 'Всего'}</small></strong></div>
    <ul>{categories.map(([category, value], index) => <li key={index}><button aria-pressed={selected === category} onClick={() => setSelected(selected === category ? null : category)}><i style={{ background: colors[index] }}/><span>{category}</span><b>{money(value)}</b></button></li>)}</ul>
  </div> : <Empty>В этом периоде нет расходов.</Empty>;
}

export default function Finance(props) {
  const {items,goals,actions,navigate,today,reminderSettings,store}=props;
  const [view,setView]=useState('overview');
  const [period, setPeriod] = useState('month');
  const [start, setStart] = useState(shift(today, -29));
  const [end, setEnd] = useState(today);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const yearStart = asDate(today);
  yearStart.setFullYear(yearStart.getFullYear() - 1);
  const from = period === 'custom' ? start : period === 'year' ? shift(dayKey(yearStart), 1) : period === 'week' ? shift(today,-6) : monthRange(today.slice(0,7)).start;
  const to = period === 'custom' ? end : today;
  const valid = from && to && from <= to;
  const transactions = items.filter(row => ['income', 'expense'].includes(kindOf(row)))
    .map(row => ({ ...row, kind: kindOf(row), amount: Math.abs(Number(row.amount) || 0) }));
  const income = rows => total(rows.filter(row => kindOf(row) === 'income'));
  const expense = rows => total(rows.filter(row => kindOf(row) === 'expense'));
  const sliced = valid ? transactions.filter(row => row.date >= from && row.date <= to).sort(when) : [];
  const daily = new Map(valid ? [[from, []], [to, []]] : []);
  for (const row of sliced) {
    if (!daily.has(row.date)) daily.set(row.date, []);
    daily.get(row.date).push(row);
  }
  let cumulativeIncome = 0;
  let cumulativeExpense = 0;
  const points = [...daily].sort(([a], [b]) => a.localeCompare(b)).map(([date, rows]) => {
    cumulativeIncome += income(rows);
    cumulativeExpense += expense(rows);
    return { date, value: cumulativeIncome - cumulativeExpense, income: cumulativeIncome, expense: cumulativeExpense };
  });
  const history = [...sliced].reverse().filter(row => (filter === 'all' || kindOf(row) === filter) &&
    [titleOf(row), row.category, row.notes].some(value => String(value || '').toLowerCase().includes(query.toLowerCase().trim())));
  const settled=transactions.filter(row=>row.date<=today);
  const allBalance = income(settled) - expense(settled);
  const savings = goals.filter(goal => goal.goalType !== 'personal');
  const saved = total(savings);
  const target = savings.reduce((sum, goal) => sum + Math.max(0, Number(goal.target) || 0), 0);
  const accumulatedPercent = progressPercent(saved, target);
  const openDebts = items.filter(row => kindOf(row) === 'debt' && Number(row.amount) > (Number(row.paid) || 0)).length;
  const payments = items.filter(row => kindOf(row) === 'subscription').length;
  const historyByDate = history.reduce((days, row) => {
    if (!days.has(row.date)) days.set(row.date, []);
    days.get(row.date).push(row);
    return days;
  }, new Map());
  const rangeLabel = valid ? `${dayLabel(from)} — ${dayLabel(to)}` : 'Период не выбран';

  return <div className="flow lumi-finance">
    <Heading title="Финансы" subtitle="Личные деньги" icon={Wallet}/>
    <Tabs options={[["overview","Обзор"],["savings","Цели"],["history","Операции"],["settings","Бюджет"]]} value={view} onChange={setView} label="Раздел финансов"/>
    {view==='savings'&&<Savings {...props}/>}
    {view==='settings'&&<FinanceSettings {...props} settings={reminderSettings}/>}
    {view==='overview'&&<>
    <div className="lf-overview">
      <section className="lf-balance" aria-label="Баланс по операциям">
        <Wallet className="lf-watermark" size={140} strokeWidth={1} aria-hidden="true"/>
        <div className="lf-topline"><span className="lf-icon"><Wallet size={19}/></span><span>Баланс по операциям</span></div>
        <strong className="lf-figure">{money(allBalance)}</strong>
        <div className="lf-actions">
          <button type="button" className="lf-action lf-action-income" onClick={() => actions.item('income')}><Plus size={19}/> Доход</button>
          <button type="button" className="lf-action lf-action-expense" onClick={() => actions.item('expense')}><ArrowUpRight size={19}/> Расход</button>
        </div>
      </section>
      <button type="button" className="lf-savings" onClick={() => setView('savings')}>
        <div className="lf-topline"><span className="lf-icon"><Target size={19}/></span><span>Накопления</span><ChevronRight className="lf-chevron" size={19}/></div>
        <strong className="lf-figure">{money(saved)}</strong>
        {target > 0 ? <><div className="lf-progress-meta"><span>Цель {money(target)}</span><strong>{percentLabel(accumulatedPercent)}</strong></div>
          <div className="lf-progress" role="progressbar" aria-label="Прогресс накоплений" aria-valuenow={accumulatedPercent}><i style={{width: accumulatedPercent + '%'}}/></div></>
        : <small>{savings.length ? 'Укажите сумму, чтобы видеть прогресс' : 'Создайте первую финансовую цель'}</small>}
      </button>
    </div>
    <MonthlyReport items={items} today={today}/>
    <Insights items={items} goals={goals} today={today} settings={reminderSettings}/>
    </>}
    {view==='history'&&<>
    <div className="saving-actions"><button className="primary" onClick={()=>actions.item('income')}>+ Доход</button><button className="secondary" onClick={()=>actions.item('expense')}>+ Расход</button></div>
    <Section title="Движение денег" className="card lf-panel lf-chart">
      <div className="lf-period">
        <Tabs options={periodOptions} value={period} onChange={setPeriod} label="Период статистики"/>
        <span className="lf-range"><CalendarDays size={15}/>{rangeLabel}</span>
      </div>
      {period === 'custom' && <div className="filters lf-date-inputs"><label>С<input type="date" value={start} onChange={e => setStart(e.target.value)}/></label>
        <label>По<input type="date" value={end} onChange={e => setEnd(e.target.value)}/></label></div>}
      {!valid ? <p className="error" role="alert">Укажите начало и конец периода в правильном порядке.</p> : <>
        <div className="lf-summary" role="group" aria-label="Итого за период">
          <div><span className="lf-icon lf-green"><ArrowDownLeft size={17}/></span><div><small>Доходы</small><strong>{money(income(sliced))}</strong></div></div>
          <div><span className="lf-icon lf-violet"><ArrowUpRight size={17}/></span><div><small>Расходы</small><strong>{money(expense(sliced))}</strong></div></div>
        </div>
        {sliced.length ? <Trend key={from + ':' + to} points={points} from={from} to={to}/> :
          <div className="lf-blank"><Wallet size={26}/><Empty>За этот период операций нет</Empty><small>Добавьте доход или расход либо выберите другой период.</small></div>}
      </>}
    </Section>

    <div className="lf-shortcuts">
      <button type="button" onClick={() => navigate('debts')}><span className="lf-icon lf-violet"><CircleDollarSign size={19}/></span><span><strong>Долги</strong><small>Открыто: {openDebts}</small></span><ChevronRight size={17}/></button>
      <button type="button" onClick={() => navigate('subscriptions')}><span className="lf-icon lf-blue"><Clock3 size={19}/></span><span><strong>Платежи</strong><small>Записей: {payments}</small></span><ChevronRight size={17}/></button>
    </div>

    <Section title="Категории расходов" className="card lf-panel lf-breakdown">
      <Breakdown expenses={sliced.filter(row => kindOf(row) === 'expense')}/>
    </Section>

    <Section title="История операций" className="lf-history" action={<span className="lf-count">{history.length}</span>}>
      <div className="lf-history-controls">
        <label className="lf-search"><Search size={18}/><input aria-label="Поиск операций" type="search" placeholder="Название, категория или заметка" value={query} onChange={e => setQuery(e.target.value)}/></label>
        <Tabs options={[[ 'all', 'Все' ], [ 'income', 'Доходы' ], [ 'expense', 'Расходы' ]]} value={filter} onChange={setFilter} label="Тип операции"/>
      </div>
      {!history.length ? <div className="card lf-panel"><Empty>{sliced.length ? 'Ничего не найдено. Попробуйте другой запрос или фильтр.' : 'Нет операций за выбранный период.'}</Empty></div> :
        [...historyByDate].map(([date, rows]) => <div className="lf-day-group" key={date}>
          <div className="lf-day-label"><strong>{date === today ? 'Сегодня' : date === shift(today, -1) ? 'Вчера' : dayLabel(date, {day: 'numeric', month: 'long', year: 'numeric'})}</strong>
            <span>{money(income(rows) - expense(rows))}</span></div>
          <Rows rows={rows} {...actions.itemRows} leading={row => kindOf(row) === 'income'
            ? <span className="lf-icon lf-green"><ArrowDownLeft size={16}/></span>
            : <span className="lf-icon lf-violet"><ArrowUpRight size={16}/></span>}
            detail={r => [r.category || 'Без категории', r.notes].filter(Boolean).join(' · ')}
            amount={r => <b className={kindOf(r) === 'expense' ? 'lf-negative' : 'lf-positive'}>{kindOf(r) === 'expense' ? '−' : '+'}{money(r.amount)}</b>}/>
        </div>)}
    </Section>
    </>}
  </div>;
}
