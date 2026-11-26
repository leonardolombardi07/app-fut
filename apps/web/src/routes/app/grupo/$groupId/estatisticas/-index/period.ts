import { z } from 'zod'
import { localDay } from '@/lib/local-time'

/*
 * Which days the statistics read. In the address, so a link shows the same
 * numbers: `12m` (the last twelve months, the default), a year, `tudo`, or a
 * range of calendar days as `2026-10-01_2026-11-15`, both days included.
 */

const day = '[0-9]{4}-[0-9]{2}-[0-9]{2}'
export const PeriodParam = z.string().regex(new RegExp(`^(tudo|12m|[0-9]{4}|${day}_${day})$`))
export type PeriodParam = z.infer<typeof PeriodParam>

/** A calendar day as `YYYY-MM-DD`, in the browser's calendar. */
export type LocalDay = string

export type Period =
  | { kind: 'all' }
  | { kind: 'lastYear' }
  | { kind: 'year'; year: number }
  | { kind: 'range'; from: LocalDay; to: LocalDay }

export const defaultPeriod: Period = { kind: 'lastYear' }

export function periodOf(param: PeriodParam | undefined): Period {
  if (param === undefined || param === '12m') return defaultPeriod
  if (param === 'tudo') return { kind: 'all' }
  const [from, to] = param.split('_')
  if (from !== undefined && to !== undefined) {
    /* A range typed backwards in the address still means the days between. */
    return from <= to ? { kind: 'range', from, to } : { kind: 'range', from: to, to: from }
  }
  return { kind: 'year', year: Number(param) }
}

/** The address form; the default is left out. */
export function paramOf(period: Period): PeriodParam | undefined {
  switch (period.kind) {
    case 'lastYear':
      return undefined
    case 'all':
      return 'tudo'
    case 'year':
      return String(period.year)
    case 'range':
      return `${period.from}_${period.to}`
  }
}

export function samePeriod(a: Period, b: Period): boolean {
  return paramOf(a) === paramOf(b)
}

/** Whether a day falls in the period, in the browser's calendar. */
export function within(period: Period, instant: string, today: Date): boolean {
  const date = new Date(instant)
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

function dateOf(local: LocalDay): Date {
  const [year, month, dayOfMonth] = local.split('-').map(Number)
  return new Date(year ?? 1970, (month ?? 1) - 1, dayOfMonth ?? 1)
}

/** The calendar a period covers: from its first day (or the group's) to its last, never past today. */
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

/** Quick ranges the custom period offers, ending today or at a month's end. */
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
