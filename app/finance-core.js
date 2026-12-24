// Amounts in the savings ledger are integer kopecks. Legacy records are never rewritten on read.
import { dayKey, kindOf, list, titleOf } from './model.js';
export const financeCategories = ['Еда', 'Транспорт', 'Жильё', 'Развлечения', 'Здоровье', 'Одежда', 'Подписки', 'Образование', 'Подарки', 'Другое'];
export const incomeCategories = ['Зарплата', 'Подработка', 'Подарки', 'Возврат', 'Другое'];
const DAY = 86400000;
export const cents = value => {
  const n = Number(value);
  return Number.isFinite(n) && Math.abs(n) <= 1e12 ? Math.round((n + Number.EPSILON) * 100) : 0;
};
export const rubles = value => value / 100;
export const progressPercent = (saved, target) => target > 0 ? Math.max(0, Math.min(saved >= target ? 100 : 99.9, Math.round(saved / target * 1000) / 10)) : 0;
export const percentLabel = value => value.toLocaleString('ru-RU', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + '%';
export function validDate(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return false;
  const date = new Date(day + 'T12:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === day;
}
const stamp = date => Date.parse(date + 'T12:00:00Z');
export const daysBetween = (a, b) => Math.round((stamp(b) - stamp(a)) / DAY);
export const addDays = (date, n) => new Date(stamp(date) + n * DAY).toISOString().slice(0, 10);
export function addMonths(date, n) {
  const d = new Date(stamp(date));
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1, 12));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d.getUTCDate(), last));
  return target.toISOString().slice(0, 10);
}
export function monthRange(month) {
  const start = /^\d{4}-\d{2}$/.test(month) ? month + '-01' : dayKey().slice(0, 7) + '-01';
  if (!validDate(start)) return monthRange(dayKey().slice(0, 7));
  const next = addMonths(start, 1);
  return { start, end: addDays(next, -1), previous: addMonths(start, -1).slice(0, 7) };
}
export const isSavings = goal => goal.goalType !== 'personal';
export function ledgerGoal(goal) {
  if (!isSavings(goal)) return goal;
  return { ...goal, financeVersion: 2,
    openingBalanceCents: Number.isSafeInteger(goal.openingBalanceCents) ? Math.max(0, goal.openingBalanceCents) : Math.max(0, cents(goal.amount)),
    contributions: list(goal.contributions).filter(row => row.id && Number.isSafeInteger(row.amountCents) && row.amountCents > 0) };
}
export function savedCents(goal, asOf = '9999-12-31') {
  const clean = ledgerGoal(goal);
  if (!isSavings(goal)) return cents(goal.amount);
  const seen = new Set();
  return clean.openingBalanceCents + clean.contributions.reduce((sum, entry) => {
    if (seen.has(entry.id)) return sum;
    seen.add(entry.id);
    return sum + (!entry.voided && validDate(entry.date) && entry.date <= asOf ? entry.amountCents : 0);
  }, 0);
}
export const visibleGoal = (goal, today) => isSavings(goal) ? { ...goal, amount: rubles(savedCents(goal, today)) } : goal;
export function savingsPlan(goal, today = dayKey()) {
  const target = Math.max(0, cents(goal.target)), saved = savedCents(goal, today), remaining = Math.max(0, target - saved);
  const deadline = validDate(goal.date) ? goal.date : null;
  const overdue = Boolean(deadline && deadline < today && remaining > 0);
  const days = deadline ? Math.max(1, daysBetween(today, deadline) + 1) : null;
  const weeks = days ? Math.ceil(days / 7) : null;
  let months = deadline ? 1 : null;
  if (deadline && deadline >= today) {
    // Monthly payments anchored to today's day; Jan 31 -> Feb 28 -> Mar 31.
    const distance = (Number(deadline.slice(0,4)) - Number(today.slice(0,4))) * 12 + Number(deadline.slice(5,7)) - Number(today.slice(5,7));
    months = distance + (addMonths(today, distance) <= deadline ? 1 : 0);
  }
  const entries = ledgerGoal(goal).contributions.filter(e => !e.voided && validDate(e.date) && e.date <= today).sort((a,b) => a.date.localeCompare(b.date));
  const first = entries[0]?.date;
  const since = first ? (first > addDays(today, -29) ? first : addDays(today, -29)) : today;
  const elapsed = daysBetween(since, today) + 1;
  const recent = entries.filter(e => e.date >= since);
  const dailyPace = elapsed >= 7 && recent.length >= 2 ? recent.reduce((s,e) => s + e.amountCents, 0) / elapsed : 0;
  const etaDays = dailyPace ? Math.ceil(remaining / dailyPace) : null;
  const forecast = !remaining ? today : etaDays && etaDays <= 36500 ? addDays(today, etaDays) : null;
  return { target, saved, remaining, percent: progressPercent(saved, target),
    deadline, overdue, days, weeks, months, daily: days ? Math.ceil(remaining / days) : null,
    weekly: weeks ? Math.ceil(remaining / weeks) : null, monthly: months ? Math.ceil(remaining / months) : null,
    forecast, dailyPace, recentDays: elapsed, forecastLate: Boolean(forecast && deadline && forecast > deadline) };
}
export function monthlyReport(items, month, today = dayKey()) {
  const {start,end,previous} = monthRange(month);
  const selected = list(items).filter(row => ['income','expense'].includes(kindOf(row)) && validDate(row.date) && row.date >= start && row.date <= end && row.date <= today);
  const sums = { income: 0, expense: 0 }, categories = new Map();
  for (const row of selected) {
    const value = Math.abs(cents(row.amount));
    const kind = kindOf(row); sums[kind] += value;
    if (kind === 'expense') categories.set(row.category || 'Без категории', (categories.get(row.category || 'Без категории') || 0) + value);
  }
  const prev = monthRange(previous);
  const prevRows = list(items).filter(row => validDate(row.date) && row.date >= prev.start && row.date <= prev.end && row.date <= today);
  const prior = {income:0,expense:0};
  for (const row of prevRows) if (Object.hasOwn(prior, kindOf(row))) prior[kindOf(row)] += Math.abs(cents(row.amount));
  const days = start > today ? 0 : daysBetween(start, today < end ? today : end) + 1;
  return { ...sums, balance: sums.income-sums.expense, categories:[...categories].sort((a,b)=>b[1]-a[1]), prior,
    previous, start, end, rows:selected, days, daysInMonth:daysBetween(start,end)+1, incomplete:today<end&&today>=start };
}
export function financePreferences(settings) {
  const source = settings?.finance || {};
  return { ...source, categories:list(source.categories), budgets:list(source.budgets).filter(r=>r.id&&Number(r.limitCents)>0) };
}
export function financeInsights(items, goals, preferences, today = dayKey()) {
  const report = monthlyReport(items, today.slice(0,7), today), alerts=[];
  for (const budget of preferences.budgets || []) {
    const spent = budget.category === '*' ? report.expense : report.categories.find(([name])=>name===budget.category)?.[1] || 0;
    const ratio = spent / budget.limitCents;
    if (ratio >= .8) alerts.push({id:budget.id, tone:ratio>=1?'danger':'warn', title:budget.category==='*'?'Бюджет месяца':budget.category,
      text:ratio>1?`Лимит превышен на ${rubles(spent-budget.limitCents).toLocaleString('ru-RU')} ₽.`:ratio===1?'Лимит исчерпан.':`Использовано ${Math.round(ratio*100)}% лимита.`, spent, limit:budget.limitCents});
  }
  const requiredDaily = goals.filter(isSavings).map(goal=>savingsPlan(goal,today)).reduce((sum,p)=>sum+(p.daily||0),0);
  const enoughData = report.days>=7 && report.rows.length>=3;
  const availableDaily = enoughData ? report.balance / report.days : null;
  const discretionary = new Set(['Еда','Продукты','Развлечения','Досуг','Подписки','Одежда']);
  const candidate = report.categories.find(([name])=>discretionary.has(name));
  return {report, alerts, requiredDaily, availableDaily, enoughData,
    suggestion:candidate ? {category:candidate[0], amount:Math.round(candidate[1]*.1)} : null};
}
export function reminderDates(goal, from, to) {
  const reminder = goal.reminder || {};
  if (!['daily','weekly','monthly'].includes(reminder.frequency) || !validDate(reminder.start) || !validDate(from) || !validDate(to)) return [];
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(reminder.time || '')) return [];
  const dates = [];
  const end = validDate(goal.date) && goal.date < to ? goal.date : to;
  // Bounded date iteration also works after long absences without walking years of occurrences.
  for (let date=from,steps=0;date<=end && steps<63;date=addDays(date,1),steps++) {
    if (date<reminder.start) continue;
    const gap = daysBetween(reminder.start,date);
    const monthGap=(Number(date.slice(0,4))-Number(reminder.start.slice(0,4)))*12+Number(date.slice(5,7))-Number(reminder.start.slice(5,7));
    if (reminder.frequency==='daily' || reminder.frequency==='weekly'&&gap%7===0 || reminder.frequency==='monthly'&&addMonths(reminder.start,monthGap)===date) dates.push(date);
  }
  return dates;
}
function depositedOn(goal,date) {
  return ledgerGoal(goal).contributions.some(e=>!e.voided&&e.date===date);
}
export function savingsReminderJobs(goals, now=new Date()) {
  const today=dayKey(now),end=addDays(today,60);
  return goals.filter(isSavings).filter(g=>g.reminder?.channel==='telegram'&&savingsPlan(g,today).remaining>0).flatMap(goal=>{
    if(!/^[A-Za-z0-9_-]{1,160}$/.test(String(goal.id||'')))return [];
    return reminderDates(goal,today,end).flatMap(date=>{
      if(depositedOn(goal,date))return [];
      const due=new Date(date+'T'+goal.reminder.time);
      if(+due < +now) return [];
      return [{event_key:`saving:${goal.id}:${date}:${goal.reminder.time}`,due_at:due.toISOString(),event_at:new Date(+due+15*60000).toISOString()}];
    });
  }).sort((a,b)=>a.due_at.localeCompare(b.due_at));
}
export function dueSavingsReminders(goals,now=new Date(),dismissed={}) {
  const today=dayKey(now);
  return goals.filter(isSavings).flatMap(goal=>{
    if(!goal.reminder||savingsPlan(goal,today).remaining<=0||depositedOn(goal,today)||!reminderDates(goal,today,today).length)return [];
    const key=`saving:${goal.id}:${today}:${goal.reminder.time}`;
    if(dismissed[key]||+now<+new Date(today+'T'+goal.reminder.time))return [];
    return [{key,goalId:goal.id,title:`Пора пополнить «${titleOf(goal)}»`,date:today,time:goal.reminder.time}];
  });
}
