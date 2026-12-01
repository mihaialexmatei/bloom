import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.TZ = 'Europe/Brussels';
const { cycleToday } = await import('../cycle.js');

const day = (start, when) => cycleToday({ start, length: 28 }, new Date(when).getTime())?.day ?? null;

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
  assert.equal(day('rubbish', '2026-12-01T12:00'), null);
});
