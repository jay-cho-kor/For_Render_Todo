import { check } from './middleware/errors.js'

export function isDate(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d\d-\d\d$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

// Always calculate from the anchor. Jan 31 → Feb 28 → Mar 31, even in UTC+9.
export function occurrenceDates(start, rule) {
  if (!rule) return [start]
  check(isDate(start), '반복 일정에는 날짜가 필요합니다.')
  const { frequency, interval_count: interval = 1, end_date: end, max_occurrences: count } = rule
  check(['daily','weekly','monthly','yearly'].includes(frequency), '반복 주기를 확인하세요.')
  check(Number.isInteger(interval) && interval > 0 && interval <= 9999, '반복 간격을 확인하세요.')
  check(!end || (isDate(end) && end >= start), '종료일이 시작일보다 빠르거나 잘못된 날짜입니다.')
  check(count == null || (Number.isInteger(count) && count > 0 && count <= 1000), '반복 횟수는 1~1000회입니다.')
  const limit = count ?? (end ? 1001 : 90)
  const anchor = new Date(start + 'T00:00:00Z')
  const dates = []
  for (let i = 0; i < limit; i++) {
    const d = new Date(anchor)
    if (frequency === 'daily' || frequency === 'weekly') {
      d.setUTCDate(d.getUTCDate() + i * interval * (frequency === 'weekly' ? 7 : 1))
    } else {
      const months = i * interval * (frequency === 'yearly' ? 12 : 1)
      d.setUTCMonth(anchor.getUTCMonth() + months + 1, 0)
      d.setUTCDate(Math.min(anchor.getUTCDate(), d.getUTCDate()))
    }
    if (d.getUTCFullYear() > 9999) break
    const date = d.toISOString().slice(0, 10)
    if (end && date > end) break
    check(i < 1000, '한 번에 최대 1000회까지 가능합니다. 종료일을 앞당겨 주세요.')
    dates.push(date)
  }
  return dates
}
