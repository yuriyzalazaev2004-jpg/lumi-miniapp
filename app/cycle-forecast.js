import { asDate, dayKey, list, shift } from './model.js';

const DAY_MS = 864e5;

export function isCycleDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(+asDate(value)) && dayKey(asDate(value)) === value;
}

function calendarDays(from, to) {
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / DAY_MS);
}

function bounded(value, fallback, min, max) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? Math.max(min, Math.min(max, number)) : fallback;
}

export function sixMonthHorizon(day) {
  const date = asDate(day);
  const target = new Date(date.getFullYear(), date.getMonth() + 6, 1, 12);
  const monthEnd = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), monthEnd));
  return dayKey(target);
}

export const cycleMarks = {
  recorded: { kind: 'recorded', label: 'Менструация записана' },
  predicted: { kind: 'predicted', label: 'Прогноз менструации' },
  fertile: { kind: 'fertile', label: 'Ориентировочное фертильное окно' },
  ovulation: { kind: 'ovulation', label: 'Предполагаемая овуляция' },
  late: { kind: 'late', label: 'Ожидаемая дата, начало не записано' },
};

export function cycleForecast(records, settings, today) {
  const periods = list(records).filter(row => isCycleDate(row.start) && row.start <= today)
    .sort((a,b) => b.start.localeCompare(a.start));
  const last = periods[0];
  const length = bounded(settings?.length, 28, 15, 90);
  const duration = bounded(settings?.duration, 5, 1, 15);
  const horizon = sixMonthHorizon(today);
  const expected = last ? shift(last.start, length) : '';
  const delay = expected && expected < today ? calendarDays(expected, today) : 0;
  // Calendar-method approximation, not measurement. ASRM describes the
  // six-day interval ending on the estimated day, around 14 days before the next period.
  const showFertility = length >= 21 && length <= 35;
  const marks = Object.create(null);
  const projections = [];
  if (expected) {
    // Drop past nominal forecasts, but never roll forward the expected date used to count a delay.
    const jump = Math.max(0, Math.ceil(calendarDays(expected, today) / length));
    const firstFuture = shift(expected, jump * length);
    for (let start = firstFuture; start <= shift(horizon, 14); start = shift(start, length)) {
      const ovulation = showFertility ? shift(start, -14) : '';
      const fertileStart = ovulation ? shift(ovulation, -5) : '';
      const end = shift(start, duration - 1);
      if (ovulation) for (let day = fertileStart; day <= ovulation; day = shift(day, 1)) {
        if (day >= today && day <= horizon && marks[day]?.kind !== 'predicted') marks[day] = day === ovulation ? cycleMarks.ovulation : cycleMarks.fertile;
      }
      if (start > horizon) continue;
      for (let day = start; day <= end && day <= horizon; day = shift(day, 1)) marks[day] = cycleMarks.predicted;
      projections.push({ start, end, ovulation, fertileStart });
    }
    if (delay) marks[expected] = cycleMarks.late;
  }
  for (const row of periods) {
    const end = isCycleDate(row.end) && row.end >= row.start ? row.end : row.start;
    for (let day = row.start, count = 0; day <= end && day <= today && count < 370; day = shift(day, 1), count++) {
      marks[day] = cycleMarks.recorded;
    }
  }
  return { periods, last, expected, delay, horizon, projections, marks, showFertility };
}

export function validatePeriod(values, today, records, original) {
  if (!isCycleDate(values.start) || values.start > today) throw new Error('Проверьте дату начала: она не может быть в будущем.');
  if (values.end && (!isCycleDate(values.end) || values.end < values.start || values.end > today)) {
    throw new Error('Окончание должно быть не раньше начала и не позже сегодняшнего дня.');
  }
  const end = values.end || values.start;
  const overlaps = list(records).some(row => {
    if (original && (row === original || original.id != null && row.id === original.id)) return false;
    const rowEnd = isCycleDate(row.end) && row.end >= row.start ? row.end : row.start;
    return isCycleDate(row.start) && row.start <= end && rowEnd >= values.start;
  });
  if (overlaps) throw new Error('На эти даты уже есть запись. Откройте её, чтобы изменить даты.');
}

export const cycleCheckKey = (anchor, expected) => 'period-not-started:' + anchor + ':' + expected;

export function readCycleCheck(records, id) {
  return Array.isArray(records) ? records.find(value => value?.id === id) : records?.[id];
}

export function writeCycleCheck(records, id, date) {
  const value = date ? { id, date, status: 'not-started' } : undefined;
  if (Array.isArray(records)) {
    const kept = records.filter(record => record?.id !== id);
    return value ? [...kept, value] : kept;
  }
  const next = records && typeof records === 'object' ? { ...records } : {};
  if (value) next[id] = value;
  else delete next[id];
  return next;
}
