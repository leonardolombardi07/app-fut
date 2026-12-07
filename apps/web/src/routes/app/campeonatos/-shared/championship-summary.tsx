import { courtsInUse, type Stage, type Venue, type VenueUse } from '@repo/domain'
import {
  CalendarDays,
  ChevronDown,
  CircleAlert,
  MapPin,
  Shirt,
  Timer,
  Trophy,
  Users,
  Workflow,
} from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'
import { playText, type PlayPick } from './championship-play'
import { StageChain } from './stage-builder'

/*
 * What is about to be created, right above "Criar campeonato" (C16.10): every
 * choice of the form in one look, as icon rows, with what is still missing in
 * the danger colour. Where room is short it folds to one line, so the action
 * stays in reach (`foldBelow`); wider, it is always open.
 */

/**
 * Below which width it folds: a phone in the sheet, and below xl on the page,
 * where it floats over the form. Written out whole for Tailwind to see.
 */
const folds = {
  md: {
    toggle: 'md:hidden',
    body: 'max-md:hidden',
    // Unfolded where room is short, it scrolls: the action under it never leaves the screen.
    capped: 'max-md:max-h-56 max-md:overflow-y-auto',
  },
  xl: {
    toggle: 'xl:hidden',
    body: 'max-xl:hidden',
    capped: 'max-xl:max-h-56 max-xl:overflow-y-auto',
  },
} as const

/** What still stops the championship from being created. */
export type Missing = 'name' | 'teams' | 'format' | 'dates'

/**
 * The start and the end as one range. Read whether they are calendar days or
 * date-times: noon of a calendar day keeps it the same day in any time zone.
 */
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

/** Each place as "Arena Leblon (Quadra 1, Quadra 2)", in the order they are used. */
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

function Row({
  icon,
  label,
  children,
  tone = 'normal',
}: {
  icon: ReactNode
  /** What the row is, for screen readers: the icon says it to the eye. */
  label: string
  children: ReactNode
  tone?: 'normal' | 'danger'
}) {
  return (
    <li className={cn('flex min-w-0 items-start gap-2', tone === 'danger' && 'text-danger')}>
      <span className={cn('mt-0.5 shrink-0', tone === 'normal' && 'text-text-muted')}>{icon}</span>
      <span className="sr-only">{label}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </li>
  )
}

export function ChampionshipSummary({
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
  foldBelow = 'md',
}: {
  name: string
  /** "Pontos corridos", "Personalizado". */
  formatName: string
  /** Absent: the format does not fit these teams. */
  stages: readonly Stage[] | undefined
  estimate: { games: number; dates: number } | undefined
  teams: number
  players: number
  places: readonly VenueUse[]
  venues: readonly Venue[]
  play: PlayPick
  /** Absent: not whole yet, or out of order. */
  dates: { startsAt: string; endsAt: string } | undefined
  matchMinutes: number
  restMinutes: number
  missing: readonly Missing[]
  foldBelow?: keyof typeof folds
}) {
  const intl = useIntl()
  const bodyId = useId()
  const [open, setOpen] = useState(false)
  const shownName = name.trim()
  const where = placesText(intl, venues, places)
  const missingText = intl.formatList(
    missing.map((item) => intl.formatMessage({ id: `championship.new.missing.${item}` })),
    { type: 'conjunction' },
  )
  const icon = 'size-4'
  return (
    <div
      className="@container flex min-w-0 flex-col gap-2 text-sm"
      data-testid="championship-summary"
    >
      <h3 className="sr-only">
        <FormattedMessage id="championship.new.summary.title" />
      </h3>
      {/* Folded on a phone: one line that says the most, and what is missing. */}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        data-testid="championship-summary-toggle"
        onClick={() => {
          setOpen(!open)
        }}
        className={cn(
          '-mx-1 flex min-h-11 items-center gap-2 rounded-lg px-1 text-left',
          folds[foldBelow].toggle,
        )}
      >
        <span className="min-w-0 flex-1 truncate">
          <span className="font-semibold">
            {shownName === '' ? (
              <FormattedMessage id="championship.new.summary.unnamed" />
            ) : (
              shownName
            )}
          </span>
          {dot}
          <FormattedMessage id="championship.new.summary.teams" values={{ count: teams }} />
          {dot}
          {formatName}
        </span>
        {missing.length === 0 ? null : (
          <span className="shrink-0 font-semibold text-danger">
            <FormattedMessage
              id="championship.new.summary.missingCount"
              values={{ count: missing.length }}
            />
          </span>
        )}
        <ChevronDown
          aria-hidden="true"
          className={cn('size-5 shrink-0 transition-transform', open && 'rotate-180')}
        />
      </button>
      <ul
        id={bodyId}
        className={cn(
          'grid grid-cols-1 gap-x-6 gap-y-1.5 @2xl:grid-cols-2',
          open ? folds[foldBelow].capped : folds[foldBelow].body,
        )}
      >
        <Row
          icon={<Trophy aria-hidden="true" className={icon} />}
          label={intl.formatMessage({ id: 'competitions.create.name' })}
          tone={shownName === '' ? 'danger' : 'normal'}
        >
          {shownName === '' ? (
            <FormattedMessage id="championship.new.summary.unnamed" />
          ) : (
            <span className="font-semibold">{shownName}</span>
          )}
        </Row>
        <Row
          icon={<Workflow aria-hidden="true" className={icon} />}
          label={intl.formatMessage({ id: 'championship.new.format' })}
          tone={stages === undefined ? 'danger' : 'normal'}
        >
          <span className="font-semibold">{formatName}</span>
          {stages === undefined ? (
            <>
              {dot}
              <FormattedMessage id="championship.new.misfit" />
            </>
          ) : (
            <>
              {stages.length > 1 ? (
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
            </>
          )}
        </Row>
        <Row
          icon={<Users aria-hidden="true" className={icon} />}
          label={intl.formatMessage({ id: 'championship.new.teamsTitle' })}
          tone={missing.includes('teams') ? 'danger' : 'normal'}
        >
          <FormattedMessage id="championship.new.summary.teams" values={{ count: teams }} />
          {dot}
          <FormattedMessage id="championship.new.participants.count" values={{ count: players }} />
        </Row>
        <Row
          icon={<MapPin aria-hidden="true" className={icon} />}
          label={intl.formatMessage({ id: 'championship.new.places' })}
        >
          {where === '' ? <FormattedMessage id="create.championship.venue.none" /> : where}
        </Row>
        <Row
          icon={<Shirt aria-hidden="true" className={icon} />}
          label={intl.formatMessage({ id: 'championship.new.play' })}
        >
          {playText(intl, play.play)}
        </Row>
        <Row
          icon={<CalendarDays aria-hidden="true" className={icon} />}
          label={intl.formatMessage({ id: 'championship.dates' })}
          tone={dates === undefined ? 'danger' : 'normal'}
        >
          {dates === undefined ? (
            <FormattedMessage id="championship.new.missing.dates" />
          ) : (
            datesText(intl, dates)
          )}
        </Row>
        <Row
          icon={<Timer aria-hidden="true" className={icon} />}
          label={intl.formatMessage({ id: 'create.championship.rules' })}
        >
          <FormattedMessage
            id="championship.new.summary.timing"
            values={{ minutes: matchMinutes, rest: restMinutes }}
          />
        </Row>
        {missing.length === 0 ? null : (
          <Row
            icon={<CircleAlert aria-hidden="true" className={icon} />}
            label={intl.formatMessage({ id: 'championship.new.summary.missing' })}
            tone="danger"
          >
            <span className="font-semibold">
              <FormattedMessage
                id="championship.new.summary.missingList"
                values={{ list: missingText }}
              />
            </span>
          </Row>
        )}
      </ul>
    </div>
  )
}
