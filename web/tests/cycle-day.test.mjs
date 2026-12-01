import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cycleToday } from '../cycle.js';

function day(start, when, zone = 'Europe/Brussels') {
  process.env.TZ = zone;
  return cycleToday({ start, length: 28 }, new Date(when).getTime())?.day ?? null;
}

test('the day after the clocks go forward counts from its first minute', () => {
  assert.equal(day('2026-03-25', '2026-03-29T12:00'), 5);
  assert.equal(day('2026-03-25', '2026-03-30T00:30'), 6);
});

test('the day the clocks go back lasts until midnight', () => {
  assert.equal(day('2026-10-21', '2026-10-25T23:30'), 5);
  assert.equal(day('2026-10-21', '2026-10-26T00:30'), 6);
});

test('a new cycle starts after the last day', () => {
  assert.equal(day('2026-11-01', '2026-11-28T23:59'), 28);
  assert.equal(day('2026-11-01', '2026-11-29T00:00'), 1);
});

test('no day before the start or without a date', () => {
  assert.equal(day('2026-12-05', '2026-12-01T12:00'), null);
  assert.equal(day('2026-12-05', '2026-12-04T23:30'), null);
  assert.equal(day('rubbish', '2026-12-01T12:00'), null);
});

test('the start is the day that was picked, also west of UTC', () => {
  assert.equal(day('2026-06-01', '2026-06-01T00:30', 'America/Los_Angeles'), 1);
  assert.equal(day('2026-06-01', '2026-06-01T23:30', 'America/Los_Angeles'), 1);
});
