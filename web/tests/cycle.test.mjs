// Run with: node --test "web/tests/*.test.mjs"
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dipForWorkout, dipOn } from '../cycle.js';

// The phone's own time zone decides the day; pin one so the tests don't depend on the machine.
process.env.TZ = 'Europe/Brussels';

const saved = { on: true, start: '2026-11-01', length: 28 };

test('period days are a dip', () => {
  assert.equal(dipOn('2026-11-01T10:00', saved), true);
  assert.equal(dipOn('2026-11-05T10:00', saved), true);
});

test('days between the period and the last three are not', () => {
  assert.equal(dipOn('2026-11-06T10:00', saved), false);
  assert.equal(dipOn('2026-11-25T10:00', saved), false);
});

test('the last three days before the next period are a dip', () => {
  assert.equal(dipOn('2026-11-26T10:00', saved), true);
  assert.equal(dipOn('2026-11-28T10:00', saved), true);
});

test('the next cycle starts again at day one', () => {
  assert.equal(dipOn('2026-11-29T10:00', saved), true);
});

test('a longer cycle moves the days before', () => {
  const long = { ...saved, length: 35 };
  assert.equal(dipOn('2026-12-03T10:00', long), true);
  assert.equal(dipOn('2026-12-02T10:00', long), false);
});

test('a day before the saved start is unknown', () => {
  assert.equal(dipOn('2026-10-31T10:00', saved), null);
});

test('tracking off or without a start is unknown', () => {
  assert.equal(dipOn('2026-11-01T10:00', { ...saved, on: false }), null);
  assert.equal(dipOn('2026-11-01T10:00', { on: true }), null);
});

test('a workout without a hard rating sends nothing', () => {
  const hard = [{ rating: 'easy' }, { rating: 'too_much' }];
  assert.equal(dipForWorkout(hard, '2026-11-02T10:00', saved), true);
  assert.equal(dipForWorkout(hard, '2026-11-10T10:00', saved), false);
  assert.equal(dipForWorkout([{ rating: 'good' }, { rating: null }], '2026-11-02T10:00', saved), null);
});

test('a server time in UTC counts the local day', () => {
  assert.equal(dipOn('2026-11-05T22:30:00Z', saved), true);
  assert.equal(dipOn('2026-11-05T23:30:00Z', saved), false);
});
