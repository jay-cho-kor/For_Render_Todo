import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isDate, occurrenceDates } from '../src/recurrence.js'

test('daily and weekly intervals use calendar days in Korea', () => {
  assert.deepEqual(occurrenceDates('2026-12-30', {frequency:'daily', end_date:'2027-01-01'}),
    ['2026-12-30','2026-12-31','2027-01-01'])
  assert.deepEqual(occurrenceDates('2026-12-30', {frequency:'weekly', interval_count:2, max_occurrences:2}),
    ['2026-12-30','2027-01-13'])
})

test('month ends and leap days keep the original anchor', () => {
  assert.deepEqual(occurrenceDates('2024-01-31', {frequency:'monthly', max_occurrences:3}),
    ['2024-01-31','2024-02-29','2024-03-31'])
  assert.deepEqual(occurrenceDates('2024-02-29', {frequency:'yearly', max_occurrences:5}),
    ['2024-02-29','2025-02-28','2026-02-28','2027-02-28','2028-02-29'])
})

test('invalid or excessive recurrences fail before writing', () => {
  assert.equal(isDate('2026-02-29'),false)
  for (const bad of [{frequency:'hourly'}, {frequency:'weekly',interval_count:0},
    {frequency:'yearly',end_date:'2020-01-01'}, {frequency:'daily',end_date:'2030-01-01'}]) {
    assert.throws(() => occurrenceDates('2026-01-01',bad))
  }
  assert.throws(() => occurrenceDates(null,{frequency:'daily'}))
  assert.equal(occurrenceDates('2026-01-01',{frequency:'daily'}).length,90)
  assert.deepEqual(occurrenceDates(null,null),[null])
})
