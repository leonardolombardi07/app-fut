import { z } from 'zod'
import { calendarDateIn, localDay } from '@/lib/local-time'

/* `12m` is the last twelve months; a range `2026-10-01_2026-11-15` includes both days. */

const day = '[0-9]{4}-[0-9]{2}-[0-9]{2}'
export const PeriodParam = z.string().regex(new RegExp(`^(tudo|12m|[0-9]{4}|${day}_${day})$`))
export type PeriodParam = z.infer<typeof PeriodParam>

/** `YYYY-MM-DD`, on the calendar of the clock the page is on. */
export type LocalDay = string

export type Period =
  | { kind: 'all' }
  | { kind: 'lastYear' }
  | { kind: 'year'; year: number }
  | { kind: 'range'; from: LocalDay; to: LocalDay }

/** What a group talks about is "this year", and the address stays clean for it. */
export function defaultPeriod(today: Date): Period {
  return { kind: 'year', year: today.getFullYear() }
}

export function periodOf(param: PeriodParam | undefined, today: Date): Period {
  if (param === undefined) return defaultPeriod(today)
  if (param === '12m') return { kind: 'lastYear' }
  if (param === 'tudo') return { kind: 'all' }
  const [from, to] = param.split('_')
  if (from !== undefined && to !== undefined) {
    /* A range typed backwards in the address still means the days between. */
    return from <= to ? { kind: 'range', from, to } : { kind: 'range', from: to, to: from }
  }
  return { kind: 'year', year: Number(param) }
}

export function paramOf(period: Period): PeriodParam {
  switch (period.kind) {
    case 'lastYear':
      return '12m'
    case 'all':
      return 'tudo'
    case 'year':
      return String(period.year)
    case 'range':
      return `${period.from}_${period.to}`
  }
}

export function searchOf(period: Period, today: Date): PeriodParam | undefined {
  return samePeriod(period, defaultPeriod(today)) ? undefined : paramOf(period)
}

export function samePeriod(a: Period, b: Period): boolean {
  return paramOf(a) === paramOf(b)
}

/**
 * On a clock's calendar (`groupTimeZone`): `today` is that calendar's day too
 * (`calendarDateIn`).
 */
export function within(period: Period, instant: string, today: Date, timeZone: string): boolean {
  const date = calendarDateIn(instant, timeZone)
  switch (period.kind) {
    case 'all':
      return true
    case 'year':
      return date.getFullYear() === period.year
    case 'lastYear': {
      const from = new Date(today)
      from.setFullYear(from.getFullYear() - 1)
      return date >= from && date <= today
    }
    case 'range': {
      const local = localDay(date)
      return local >= period.from && local <= period.to
    }
  }
}

/**
 * The first and last day a period counts, in the browser's calendar, as the
 * server takes a period (`StatsPeriod`). "The last twelve months" runs from
 * this day a year ago, the whole day.
 */
export function daysOf(period: Period, today: Date): { from?: LocalDay; to?: LocalDay } {
  switch (period.kind) {
    case 'all':
      return {}
    case 'year':
      return { from: `${String(period.year)}-01-01`, to: `${String(period.year)}-12-31` }
    case 'lastYear': {
      const from = new Date(today)
      from.setFullYear(from.getFullYear() - 1)
      return { from: localDay(from), to: localDay(today) }
    }
    case 'range':
      return { from: period.from, to: period.to }
  }
}

function dateOf(local: LocalDay): Date {
  const [year, month, dayOfMonth] = local.split('-').map(Number)
  return new Date(year ?? 1970, (month ?? 1) - 1, dayOfMonth ?? 1)
}

/** Never past today. */
export function rangeOf(
  period: Period,
  today: Date,
  firstDay: Date | undefined,
): { from: Date; to: Date } {
  switch (period.kind) {
    case 'all':
      return { from: firstDay ?? today, to: today }
    case 'year': {
      const end = new Date(period.year, 11, 31)
      return { from: new Date(period.year, 0, 1), to: end < today ? end : today }
    }
    case 'lastYear': {
      const from = new Date(today)
      from.setFullYear(from.getFullYear() - 1)
      return { from, to: today }
    }
    case 'range': {
      const end = dateOf(period.to)
      return { from: dateOf(period.from), to: end < today ? end : today }
    }
  }
}

export type QuickRange = 'thisMonth' | 'lastMonth' | 'last30' | 'last90'
export const quickRanges: readonly QuickRange[] = ['thisMonth', 'lastMonth', 'last30', 'last90']

export function quickRange(range: QuickRange, today: Date): Period {
  const y = today.getFullYear()
  const m = today.getMonth()
  const d = today.getDate()
  switch (range) {
    case 'thisMonth':
      return { kind: 'range', from: localDay(new Date(y, m, 1)), to: localDay(today) }
    case 'lastMonth':
      return {
        kind: 'range',
        from: localDay(new Date(y, m - 1, 1)),
        to: localDay(new Date(y, m, 0)),
      }
    case 'last30':
      return { kind: 'range', from: localDay(new Date(y, m, d - 29)), to: localDay(today) }
    case 'last90':
      return { kind: 'range', from: localDay(new Date(y, m, d - 89)), to: localDay(today) }
  }
}
