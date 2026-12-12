import { type OpenCall } from '@repo/domain'
import { type IntlShape } from 'react-intl'
import { type Format } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { sessionWhen } from '../../-shared/session-panel'
import { type CallLabels } from './world'
import { labelText } from '@/lib/team-label'

export function callTitle(intl: IntlShape, call: OpenCall, labels: CallLabels): string {
  switch (call.kind) {
    case 'session':
      return intl.formatMessage({ id: `discover.call.session.${call.role}` })
    case 'competitionTeam':
      return intl.formatMessage(
        { id: `discover.call.team.${call.role}` },
        {
          team:
            labels.about.kind === 'competition' && labels.about.team !== undefined
              ? labelText(intl, labels.about.team)
              : '',
        },
      )
    case 'competitionEntry':
      return intl.formatMessage({ id: 'discover.call.entry' })
  }
}

/**
 * When and where, on one line: the session's day, or the championship's name.
 * `format` is on the call's group's clock (`ItemClock`), and `note` names that
 * clock when the reader could take it for their own.
 */
export function callWhere(
  intl: IntlShape,
  format: Format,
  labels: CallLabels,
  note: (at: string) => string | undefined,
): string {
  const place =
    labels.venue === undefined
      ? undefined
      : intl.formatMessage(
          { id: 'session.venue' },
          { venue: labels.venue.name, neighborhood: labels.venue.neighborhood },
        )
  const first =
    labels.about.kind === 'session'
      ? [
          sessionWhen(intl, format, { startsAt: labels.about.startsAt }),
          note(labels.about.startsAt),
        ]
          .filter((part) => part !== undefined)
          .join(dot)
      : labels.about.name
  return place === undefined ? first : `${first}${dot}${place}`
}

const units = [
  { unit: 'day', ms: 24 * 60 * 60_000 },
  { unit: 'hour', ms: 60 * 60_000 },
  { unit: 'minute', ms: 60_000 },
] as const

/** In its largest whole unit. */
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

/** 0 is Sunday. */
export function weekdayName(intl: IntlShape, weekday: number): string {
  return intl.formatDate(aSunday + weekday * dayMs, { weekday: 'short', timeZone: 'UTC' })
}

export function weekdaysText(intl: IntlShape, weekdays: readonly number[]): string {
  return intl.formatList(
    weekdays.map((weekday) => weekdayName(intl, weekday)),
    { type: 'unit', style: 'narrow' },
  )
}
