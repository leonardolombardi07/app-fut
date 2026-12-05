import { type OpenCall } from '@repo/domain'
import { type IntlShape } from 'react-intl'
import { type Format } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { sessionWhen } from '../../-shared/session-panel'
import { type Subject } from './world'
import { competitionTeamName } from '@/lib/team-label'

/** What the call asks for, as its headline. */
export function callTitle(intl: IntlShape, call: OpenCall, subject: Subject): string {
  switch (call.kind) {
    case 'session':
      return intl.formatMessage({ id: `discover.call.session.${call.role}` })
    case 'competitionTeam':
      return intl.formatMessage(
        { id: `discover.call.team.${call.role}` },
        {
          team:
            subject.kind === 'competitionTeam'
              ? competitionTeamName(intl, subject.competition, subject.team)
              : '',
        },
      )
    case 'competitionEntry':
      return intl.formatMessage({ id: 'discover.call.entry' })
  }
}

/** When and where, on one line: the session's day, or the championship's name. */
export function callWhere(intl: IntlShape, format: Format, subject: Subject): string {
  const place =
    subject.venue === undefined
      ? undefined
      : intl.formatMessage(
          { id: 'session.venue' },
          { venue: subject.venue.name, neighborhood: subject.venue.neighborhood },
        )
  const first =
    subject.kind === 'session'
      ? sessionWhen(intl, format, subject.session)
      : subject.competition.name
  return place === undefined ? first : `${first}${dot}${place}`
}

const units = [
  { unit: 'day', ms: 24 * 60 * 60_000 },
  { unit: 'hour', ms: 60 * 60_000 },
  { unit: 'minute', ms: 60_000 },
] as const

/** "há 3 horas": how long ago a post went up, in its largest whole unit. */
export function ago(intl: IntlShape, at: string, now: string): string {
  const elapsed = Math.max(0, Date.parse(now) - Date.parse(at))
  for (const { unit, ms } of units) {
    if (elapsed >= ms) {
      return intl.formatRelativeTime(-Math.floor(elapsed / ms), unit, { style: 'short' })
    }
  }
  return intl.formatMessage({ id: 'discover.justNow' })
}

/* A Sunday at noon UTC: adding days to it names every weekday in the locale's words. */
const aSunday = Date.UTC(2026, 10, 22, 12)
const dayMs = 24 * 60 * 60_000

/** One weekday's short name in the locale: "qui.". 0 is Sunday. */
export function weekdayName(intl: IntlShape, weekday: number): string {
  return intl.formatDate(aSunday + weekday * dayMs, { weekday: 'short', timeZone: 'UTC' })
}

/** Weekdays as people write them: "qui., sáb.". */
export function weekdaysText(intl: IntlShape, weekdays: readonly number[]): string {
  return intl.formatList(
    weekdays.map((weekday) => weekdayName(intl, weekday)),
    { type: 'unit', style: 'narrow' },
  )
}
