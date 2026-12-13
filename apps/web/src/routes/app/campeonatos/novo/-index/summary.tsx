import { courtsInUse, type Stage, type Venue, type VenueUse } from '@repo/domain'
import {
  CalendarDays,
  CircleAlert,
  Link2,
  MapPin,
  Timer,
  Trophy,
  Users,
  Workflow,
} from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'
import { FormatIcon } from '../../../-shared/places/format-icon'
import { playText, type PlayPick } from '../../-shared/championship-play'
import { StageChain } from '../../-shared/stage-builder'
import { type Missing } from './draft'
import { type StepId } from './steps'

/** Noon of a calendar day keeps it the same day in any time zone. */
function datesText(intl: IntlShape, dates: { startsAt: string; endsAt: string }): string {
  function at(value: string): Date {
    return new Date(value.length <= 10 ? `${value}T12:00:00` : value)
  }
  return intl.formatDateTimeRange(at(dates.startsAt), at(dates.endsAt), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function placesText(
  intl: IntlShape,
  venues: readonly Venue[],
  places: readonly VenueUse[],
): string {
  return intl.formatList(
    places.flatMap((use) => {
      const venue = venues.find((row) => row.id === use.venueId)
      if (venue === undefined) return []
      return [
        intl.formatMessage(
          { id: 'championship.new.summary.place' },
          {
            venue: venue.name,
            courts: intl.formatList(
              courtsInUse(venue, use).map((court) => court.name),
              { type: 'conjunction' },
            ),
          },
        ),
      ]
    }),
    { type: 'conjunction' },
  )
}

/** A part of the championship, a tap away from the step that sets it. */
function Row({
  icon,
  label,
  step,
  onGo,
  children,
  tone = 'normal',
}: {
  icon: ReactNode
  /** What the row is, for screen readers: the icon says it to the eye. */
  label: string
  step: StepId
  onGo: (step: StepId) => void
  children: ReactNode
  tone?: 'normal' | 'danger'
}) {
  return (
    <li className="-mx-2">
      <button
        type="button"
        data-testid={`championship-summary-${step}`}
        onClick={() => {
          onGo(step)
        }}
        className={cn(
          'flex min-h-11 w-full min-w-0 items-start gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-surface-muted',
          tone === 'danger' && 'text-danger',
        )}
      >
        <span className={cn('mt-0.5 shrink-0', tone === 'normal' && 'text-text-muted')}>
          {icon}
        </span>
        <span className="sr-only">{label}</span>
        <span className="min-w-0 flex-1">{children}</span>
      </button>
    </li>
  )
}

/**
 * The championship as it is being set, part by part; each part opens its
 * step, and what is still missing says so in its row and at the end.
 */
export function Summary({
  name,
  formatName,
  stages,
  estimate,
  teams,
  players,
  places,
  venues,
  play,
  dates,
  matchMinutes,
  restMinutes,
  missing,
  address,
  onGo,
}: {
  name: string
  /** Absent: no format picked yet. */
  formatName: string | undefined
  /** Absent: the format does not fit these teams, or none is picked. */
  stages: readonly Stage[] | undefined
  estimate: { games: number; dates: number } | undefined
  teams: number
  /** Absent: a championship of no group, whose players are signed up once it exists. */
  players: number | undefined
  places: readonly VenueUse[]
  venues: readonly Venue[]
  play: PlayPick
  /** Absent: not whole yet, or out of order. */
  dates: { startsAt: string; endsAt: string } | undefined
  matchMinutes: number | undefined
  restMinutes: number
  missing: readonly Missing[]
  /** A championship of no group: the address its page opens at. */
  address?: string | undefined
  onGo: (step: StepId) => void
}) {
  const intl = useIntl()
  const shownName = name.trim()
  const where = placesText(intl, venues, places)
  const missingText = intl.formatList(
    missing.map((item) => intl.formatMessage({ id: `championship.new.missing.${item}` })),
    { type: 'conjunction' },
  )
  const icon = 'size-4'
  const pagePath = `/c/${address ?? ''}`
  return (
    <div className="flex min-w-0 flex-col gap-1 text-sm" data-testid="championship-summary">
      <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="championship.new.summary.title" />
      </h2>
      <ul className="flex flex-col">
        <Row
          icon={<Trophy aria-hidden="true" className={icon} />}
          label={intl.formatMessage({ id: 'competitions.create.name' })}
          step="basico"
          onGo={onGo}
          tone={shownName === '' ? 'danger' : 'normal'}
        >
          {shownName === '' ? (
            <FormattedMessage id="championship.new.summary.unnamed" />
          ) : (
            <span className="block truncate font-semibold">{shownName}</span>
          )}
        </Row>
        <Row
          icon={<Users aria-hidden="true" className={icon} />}
          label={intl.formatMessage({ id: 'championship.new.teamsTitle' })}
          step={missing.includes('teams') || players === undefined ? 'basico' : 'participantes'}
          onGo={onGo}
          tone={missing.includes('teams') ? 'danger' : 'normal'}
        >
          <FormattedMessage id="championship.new.summary.teams" values={{ count: teams }} />
          {players === undefined ? null : (
            <>
              {dot}
              <FormattedMessage
                id="championship.new.participants.count"
                values={{ count: players }}
              />
            </>
          )}
        </Row>
        {address === undefined ? null : (
          <Row
            icon={<Link2 aria-hidden="true" className={icon} />}
            label={intl.formatMessage({ id: 'championship.new.address' })}
            step="basico"
            onGo={onGo}
            tone={missing.includes('address') ? 'danger' : 'normal'}
          >
            {missing.includes('address') ? (
              <FormattedMessage id="championship.new.summary.noAddress" />
            ) : (
              <span className="block truncate font-mono">{pagePath}</span>
            )}
          </Row>
        )}
        <Row
          icon={<Workflow aria-hidden="true" className={icon} />}
          label={intl.formatMessage({ id: 'championship.new.format' })}
          step="formato"
          onGo={onGo}
          tone={stages === undefined ? 'danger' : 'normal'}
        >
          {formatName === undefined ? (
            <FormattedMessage id="championship.new.summary.noFormat" />
          ) : (
            <span className="font-semibold">{formatName}</span>
          )}
          {formatName !== undefined && stages === undefined ? (
            <>
              {dot}
              <FormattedMessage id="championship.new.misfit" />
            </>
          ) : null}
          {stages !== undefined && stages.length > 1 ? (
            <StageChain stages={stages} className="flex text-text-muted" />
          ) : null}
          {estimate === undefined ? null : (
            <span className="block text-text-muted">
              <FormattedMessage
                id="championship.new.estimate"
                values={{ games: estimate.games, dates: estimate.dates }}
              />
            </span>
          )}
        </Row>
        <Row
          icon={<CalendarDays aria-hidden="true" className={icon} />}
          label={intl.formatMessage({ id: 'championship.dates' })}
          step="quando"
          onGo={onGo}
          tone={dates === undefined ? 'danger' : 'normal'}
        >
          {dates === undefined ? (
            <FormattedMessage id="championship.new.summary.noDates" />
          ) : (
            datesText(intl, dates)
          )}
        </Row>
        <Row
          icon={<MapPin aria-hidden="true" className={icon} />}
          label={intl.formatMessage({ id: 'championship.new.places' })}
          step="quando"
          onGo={onGo}
        >
          {where === '' ? <FormattedMessage id="create.championship.venue.none" /> : where}
        </Row>
        <Row
          icon={<FormatIcon format={play.play.format} className={icon} />}
          label={intl.formatMessage({ id: 'championship.new.play' })}
          step="regras"
          onGo={onGo}
        >
          {playText(intl, play.play)}
        </Row>
        <Row
          icon={<Timer aria-hidden="true" className={icon} />}
          label={intl.formatMessage({ id: 'create.championship.rules' })}
          step="regras"
          onGo={onGo}
          tone={matchMinutes === undefined ? 'danger' : 'normal'}
        >
          {matchMinutes === undefined ? (
            <FormattedMessage id="championship.new.summary.noMinutes" />
          ) : (
            <FormattedMessage
              id="championship.new.summary.timing"
              values={{ minutes: matchMinutes, rest: restMinutes }}
            />
          )}
        </Row>
      </ul>
      {missing.length === 0 ? null : (
        <p
          className="mt-1 flex items-start gap-2 font-semibold text-danger"
          data-testid="championship-summary-missing"
        >
          <CircleAlert aria-hidden="true" className={cn(icon, 'mt-0.5 shrink-0')} />
          <FormattedMessage
            id="championship.new.summary.missingList"
            values={{ list: missingText }}
          />
        </p>
      )}
    </div>
  )
}
