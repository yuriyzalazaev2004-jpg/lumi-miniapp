import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cycleCheckKey, cycleForecast, readCycleCheck, sixMonthHorizon, validatePeriod, writeCycleCheck } from '../app/cycle-forecast.js';

test('half-year forecast clamps month end and marks the estimated fertility window', () => {
  assert.equal(sixMonthHorizon('2024-08-31'), '2025-02-28');
  assert.equal(sixMonthHorizon('2023-08-31'), '2024-02-29');
  const result = cycleForecast([{ start:'2026-11-25', end:'2026-11-29' }], {}, '2026-12-05');
  assert.equal(result.expected, '2026-12-23');
  assert.equal(result.horizon, '2027-06-05');
  assert.equal(result.projections.length, 6);
  assert.deepEqual(result.projections[0], { start:'2026-12-23', end:'2026-12-27', ovulation:'2026-12-09', fertileStart:'2026-12-04' });
  assert.equal(result.marks['2026-12-09'].kind, 'ovulation');
  assert.equal(result.marks['2026-12-08'].kind, 'fertile');
  assert.equal(result.marks['2026-12-23'].kind, 'predicted');
  assert.equal(result.marks['2026-11-29'].kind, 'recorded');
  assert.ok(result.projections.every(row => row.start <= result.horizon));
  assert.ok(Object.keys(result.marks).every(day => day <= result.horizon));
});

test('overdue date does not roll away; a new recording resets the delay', () => {
  const prior = [{ start:'2026-10-28' }];
  const overdue = cycleForecast(prior, {}, '2026-12-30');
  assert.equal(overdue.expected, '2026-11-25');
  assert.equal(overdue.delay, 35);
  assert.equal(overdue.marks[overdue.expected].kind, 'late');
  assert.equal(overdue.projections[0].start, '2027-01-20');
  const corrected = cycleForecast([...prior, { start:'2026-12-26' }], {}, '2026-12-30');
  assert.equal(corrected.delay, 0);
  assert.equal(corrected.expected, '2027-01-23');
  assert.notEqual(cycleCheckKey(overdue.last.start, overdue.expected), cycleCheckKey(corrected.last.start, corrected.expected));
  assert.equal(cycleForecast([{start:'2026-12-02'}], { length: 60 }, '2026-12-05').showFertility, false);
  assert.deepEqual(cycleForecast([], {}, '2026-12-05').projections, []);
});

test('dates can be edited without duplicating history or entering a future period', () => {
  const row = { id:'first', start:'2026-11-23', end:'2026-11-27' };
  const today = '2026-12-05';
  assert.doesNotThrow(() => validatePeriod({ start:'2026-11-24', end:'2026-11-28' }, today, [row], row));
  assert.throws(() => validatePeriod({ start:'2026-11-26' }, today, [row]), /уже есть/);
  assert.throws(() => validatePeriod({ start:'2026-12-06' }, today, []), /будущем/);
  assert.throws(() => validatePeriod({ start:'2026-12-04', end:'2026-12-03' }, today, []), /Окончание/);
  assert.throws(() => validatePeriod({ start:'2026-11-31' }, today, []), /Проверьте/);
});

test('private not-started check can be undone without overwriting existing formats', () => {
  const key = cycleCheckKey('2026-10-28','2026-11-25');
  for (const prior of [[{id:'legacy', value:'keep'}], { legacy:'keep' }, null]) {
    const next = writeCycleCheck(prior,key,'2026-12-05');
    assert.equal(readCycleCheck(next,key).status,'not-started');
    const undone = writeCycleCheck(next,key,'');
    assert.equal(readCycleCheck(undone,key),undefined);
    assert.deepEqual(undone,prior ?? {});
  }
});
