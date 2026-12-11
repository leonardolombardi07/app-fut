import { CompetitionId, SessionId } from '@repo/domain'
import { calendarDateIn } from '@/lib/local-time'
import { z } from 'zod'

/* `dias`: the weekdays as digits, Sunday 0 (`46` is Thursday and Saturday). */

/** Picks outside the period count for nothing. */
export type Choice<Id extends string> =
  { kind: 'all' } | { kind: 'none' } | { kind: 'some'; ids: ReadonlySet<Id> }

export const weekdays = [0, 1, 2, 3, 4, 5, 6] as const
export type Weekday = (typeof weekdays)[number]

export type Sources = {
  sessions: Choice<SessionId>
  competitions: Choice<CompetitionId>
  /** Empty: every day of the week. */
  weekdays: ReadonlySet<Weekday>
}

export const allSources: Sources = {
  sessions: { kind: 'all' },
  competitions: { kind: 'all' },
  weekdays: new Set(),
}

const idList = '[^,]+(,[^,]+)*'
export const SessionsParam = z.string().regex(new RegExp(`^(nenhuma|${idList})$`))
export type SessionsParam = z.infer<typeof SessionsParam>
export const CompetitionsParam = z.string().regex(new RegExp(`^(nenhum|${idList})$`))
export type CompetitionsParam = z.infer<typeof CompetitionsParam>
export const WeekdaysParam = z.string().regex(/^[0-6]{1,7}$/)
export type WeekdaysParam = z.infer<typeof WeekdaysParam>

function choiceOf<Id extends string>(
  param: string | undefined,
  none: string,
  parse: (text: string) => Id | undefined,
): Choice<Id> {
  if (param === undefined) return { kind: 'all' }
  if (param === none) return { kind: 'none' }
  const ids = new Set<Id>()
  for (const piece of param.split(',')) {
    const id = parse(piece)
    if (id !== undefined) ids.add(id)
  }
  return ids.size === 0 ? { kind: 'all' } : { kind: 'some', ids }
}

function choiceParam<Id extends string>(choice: Choice<Id>, none: string): string | undefined {
  switch (choice.kind) {
    case 'all':
      return undefined
    case 'none':
      return none
    case 'some':
      return [...choice.ids].sort().join(',')
  }
}

function isWeekday(value: number): value is Weekday {
  return Number.isInteger(value) && value >= 0 && value <= 6
}

export function sourcesOf(params: {
  peladas: SessionsParam | undefined
  campeonatos: CompetitionsParam | undefined
  dias: WeekdaysParam | undefined
}): Sources {
  return {
    sessions: choiceOf(params.peladas, 'nenhuma', (text) => SessionId.safeParse(text).data),
    competitions: choiceOf(
      params.campeonatos,
      'nenhum',
      (text) => CompetitionId.safeParse(text).data,
    ),
    weekdays: new Set((params.dias?.match(/[0-6]/g) ?? []).map(Number).filter(isWeekday)),
  }
}

export function sourcesParams(sources: Sources): {
  peladas: SessionsParam | undefined
  campeonatos: CompetitionsParam | undefined
  dias: WeekdaysParam | undefined
} {
  return {
    peladas: choiceParam(sources.sessions, 'nenhuma'),
    campeonatos: choiceParam(sources.competitions, 'nenhum'),
    dias:
      sources.weekdays.size === 0 ? undefined : [...sources.weekdays].sort().map(String).join(''),
  }
}

/** One key for a selection, so screens memoize on it rather than on a new object. */
export function sourcesKey(sources: Sources): string {
  const params = sourcesParams(sources)
  return `${params.peladas ?? ''}|${params.campeonatos ?? ''}|${params.dias ?? ''}`
}

export function allows<Id extends string>(choice: Choice<Id>, id: Id): boolean {
  return choice.kind === 'all' || (choice.kind === 'some' && choice.ids.has(id))
}

/** On a clock's calendar (`groupTimeZone`). */
export function onWeekday(sources: Sources, instant: string, timeZone: string): boolean {
  if (sources.weekdays.size === 0) return true
  const day = calendarDateIn(instant, timeZone).getDay()
  return isWeekday(day) && sources.weekdays.has(day)
}

/** For the count on the filters button. */
export function sourcesCount(sources: Sources): number {
  return (
    Number(sources.sessions.kind !== 'all') +
    Number(sources.competitions.kind !== 'all') +
    Number(sources.weekdays.size > 0)
  )
}
