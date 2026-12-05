import { Link } from '@tanstack/react-router'
import { ChevronRight, Goal, ListOrdered, MapPin, Shield, Trophy, Users } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { SoccerBall } from '@/components/icons/soccer-ball'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import {
  type CompetitionFacts,
  type Facts,
  type RecentCompetition,
  type RecentItem,
  type RecentSession,
  type SessionFacts,
} from './recent'

/**
 * `page` on a screen, where a finger may be the pointer (44px targets); `menu`
 * in a rail card, where it is a mouse.
 */
type Density = 'page' | 'menu'

/**
 * One pelada or championship: when, what it is and where it stands, leading
 * to its overview. Below, what is known about it, each fact a link to the
 * screen that has it in full (the venue, the players, the matches, the
 * goals), so the information is the navigation. The title and the facts are
 * siblings, never a link inside a link, and the facts wrap instead of
 * scrolling, so nothing is cut on a phone.
 */
export function RecentRow({
  item,
  facts,
  density = 'page',
  children,
}: {
  item: RecentItem
  facts: Facts | undefined
  density?: Density
  /** Below the facts: what the row asks of the person. */
  children?: ReactNode
}) {
  const phase = <FormattedMessage id="recent.phase" values={phaseValues(item)} />
  /* A card is narrow: the phase leads the muted line instead of taking a column. */
  const prefix =
    density === 'menu' ? (
      <span className={cn(item.phase === 'ongoing' && 'font-semibold text-positive')}>{phase}</span>
    ) : null
  const Icon = item.kind === 'session' ? SoccerBall : Trophy
  return (
    <div className="flex flex-col" data-testid={testIdOf(item)}>
      <div className="flex items-start gap-3">
        <Icon aria-hidden="true" className="mt-1.5 size-5 shrink-0 text-text-muted" />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start gap-2">
            {item.kind === 'session' ? (
              <Link
                to="/app/pelada/$sessionId"
                params={{ sessionId: item.session.id }}
                className={titleClass(density)}
              >
                <SessionHead item={item} prefix={prefix} />
              </Link>
            ) : (
              <Link
                to="/app/campeonatos/$competitionId"
                params={{ competitionId: item.competition.id }}
                className={titleClass(density)}
              >
                <CompetitionHead item={item} prefix={prefix} />
              </Link>
            )}
            {density === 'page' ? (
              <Badge
                tone={item.phase === 'ongoing' ? 'positive' : 'neutral'}
                className="mt-1.5 shrink-0"
              >
                {phase}
              </Badge>
            ) : null}
          </div>
        </div>
      </div>
      {/* Under the title beside the icon; on a phone, the full width, so they fit on fewer lines. */}
      <FactLinks
        item={item}
        facts={facts}
        density={density}
        className={density === 'page' ? 'md:pl-8' : 'pl-8'}
      />
      {children}
    </div>
  )
}

/**
 * The facts of a pelada or championship as links, for a row and for the
 * pelada the home leads with (which names its venue already: `venue={false}`).
 */
export function FactLinks({
  item,
  facts,
  density = 'page',
  venue = true,
  className,
}: {
  item: RecentItem
  facts: Facts | undefined
  density?: Density
  venue?: boolean
  className?: string
}) {
  const intl = useIntl()
  const format = useFormat()
  /* Names the list for screen readers, which reach it as its own navigation. */
  const name = item.kind === 'session' ? format.day(item.session.startsAt) : item.competition.name
  const links =
    item.kind === 'session'
      ? facts?.kind === 'session'
        ? sessionFacts(item, facts, density, venue)
        : []
      : competitionFacts(item, facts?.kind === 'competition' ? facts : undefined, density)
  if (links.length === 0) return null
  return (
    <nav
      aria-label={intl.formatMessage({ id: 'recent.links' }, { name })}
      className={cn(
        'flex flex-wrap items-center',
        density === 'page' ? 'gap-x-4' : 'gap-x-3',
        className,
      )}
    >
      {links}
    </nav>
  )
}

function sessionFacts(
  item: RecentSession,
  facts: SessionFacts,
  density: Density,
  withVenue: boolean,
): ReactNode[] {
  const sessionId = item.session.id
  const testId = testIdOf(item)
  const params = { sessionId }
  const iconClass = factIconClass(density)
  const played = item.phase === 'history'
  return [
    withVenue && facts.venue !== undefined ? (
      <Link
        key="venue"
        to="/app/campo/$venueId"
        params={{ venueId: facts.venue.id }}
        data-testid={`${testId}-venue`}
        className={factClass(density)}
      >
        <MapPin aria-hidden="true" className={iconClass} />
        <span className="min-w-0 truncate">{facts.venue.name}</span>
      </Link>
    ) : null,
    <Link
      key="players"
      to="/app/pelada/$sessionId/jogadores"
      params={params}
      data-testid={`${testId}-players`}
      className={factClass(density)}
    >
      <Users aria-hidden="true" className={iconClass} />
      {played ? (
        <FormattedMessage id="recent.fact.players" values={{ count: facts.players }} />
      ) : facts.capacity === undefined ? (
        <FormattedMessage id="recent.fact.confirmed" values={{ count: facts.players }} />
      ) : (
        <FormattedMessage
          id="recent.fact.confirmedOf"
          values={{ count: facts.players, capacity: facts.capacity }}
        />
      )}
    </Link>,
    facts.matches === undefined ? null : (
      <Link
        key="matches"
        to="/app/pelada/$sessionId/partidas"
        params={params}
        data-testid={`${testId}-matches`}
        className={factClass(density)}
      >
        <ListOrdered aria-hidden="true" className={iconClass} />
        <FormattedMessage id="recent.fact.matches" values={{ count: facts.matches }} />
      </Link>
    ),
    facts.goals === undefined ? null : (
      <Link
        key="goals"
        to="/app/pelada/$sessionId/jogadores"
        search={{ aba: 'geral' }}
        params={params}
        data-testid={`${testId}-goals`}
        className={factClass(density)}
      >
        <Goal aria-hidden="true" className={iconClass} />
        <FormattedMessage id="recent.fact.goals" values={{ count: facts.goals }} />
      </Link>
    ),
  ].filter((link) => link !== null)
}

function competitionFacts(
  item: RecentCompetition,
  facts: CompetitionFacts | undefined,
  density: Density,
): ReactNode[] {
  const params = { competitionId: item.competition.id }
  const testId = testIdOf(item)
  const iconClass = factIconClass(density)
  return [
    item.total === 0 ? null : (
      <Link
        key="games"
        to="/app/campeonatos/$competitionId/jogos"
        params={params}
        data-testid={`${testId}-games`}
        className={factClass(density)}
      >
        <ListOrdered aria-hidden="true" className={iconClass} />
        <FormattedMessage
          id="recent.competition.played"
          values={{ played: item.played, total: item.total }}
        />
      </Link>
    ),
    facts === undefined || facts.teams === 0 ? null : (
      <Link
        key="teams"
        to="/app/campeonatos/$competitionId/times"
        params={params}
        data-testid={`${testId}-teams`}
        className={factClass(density)}
      >
        <Shield aria-hidden="true" className={iconClass} />
        <FormattedMessage id="recent.fact.teams" values={{ count: facts.teams }} />
      </Link>
    ),
    facts?.goals === undefined ? null : (
      <Link
        key="goals"
        to="/app/campeonatos/$competitionId/estatisticas"
        params={params}
        data-testid={`${testId}-goals`}
        className={factClass(density)}
      >
        <Goal aria-hidden="true" className={iconClass} />
        <FormattedMessage id="recent.fact.goals" values={{ count: facts.goals }} />
      </Link>
    ),
  ].filter((link) => link !== null)
}

/**
 * The phase as worded: a day past its time that was never closed is not
 * "Encerrada" but still waiting to be recorded.
 */
export function phaseValues(item: RecentItem) {
  const unrecorded =
    item.kind === 'session' && item.phase === 'history' && item.session.status !== 'finished'
  return { kind: item.kind, phase: unrecorded ? 'unrecorded' : item.phase }
}

function testIdOf(item: RecentItem) {
  return `recent-${item.kind}-${item.kind === 'session' ? item.session.id : item.competition.id}`
}

function titleClass(density: Density) {
  return cn(
    'group flex min-w-0 flex-1 flex-col rounded-lg focus-visible:outline-2 focus-visible:outline-action',
    density === 'page' ? 'min-h-11 py-1' : 'min-h-10 py-1',
  )
}

function factClass(density: Density) {
  return cn(
    'inline-flex max-w-full min-w-0 items-center gap-1 rounded text-text-muted underline decoration-border underline-offset-4 hover:text-text hover:decoration-current focus-visible:outline-2 focus-visible:outline-action',
    density === 'page' ? 'min-h-11 text-sm md:min-h-8' : 'min-h-7 text-xs',
  )
}

function factIconClass(density: Density) {
  return cn('shrink-0', density === 'page' ? 'size-4' : 'size-3.5')
}

function Title({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-start gap-1 font-semibold group-hover:underline">
      {/* Wraps instead of cutting: the day and the hour are what the row is for. */}
      <span className="min-w-0 break-words">{children}</span>
      <ChevronRight
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-text-muted group-hover:text-text"
      />
    </span>
  )
}

/** The reference's shape: the day and hour in bold, what else is known muted below. */
function SessionHead({ item, prefix }: { item: RecentSession; prefix: ReactNode }) {
  const format = useFormat()
  const { session } = item
  return (
    <>
      <Title>
        <FormattedMessage
          id="recent.when"
          values={{
            day: format.shortDay(session.startsAt),
            time: format.time(session.startsAt),
          }}
        />
      </Title>
      {session.name === undefined && prefix === null ? null : (
        <span className="line-clamp-2 text-sm text-text-muted">
          {prefix}
          {prefix !== null && session.name !== undefined ? dot : null}
          {session.name}
        </span>
      )}
    </>
  )
}

/** A championship by its name, then its next game (or last, once over). */
function CompetitionHead({ item, prefix }: { item: RecentCompetition; prefix: ReactNode }) {
  const intl = useIntl()
  const format = useFormat()
  const { next, last } = item
  const shown = next ?? last
  const when =
    shown === undefined
      ? intl.formatMessage({ id: 'recent.competition.undated' })
      : intl.formatMessage(
          { id: next === undefined ? 'recent.competition.last' : 'recent.competition.next' },
          {
            when: intl.formatMessage(
              { id: 'recent.when' },
              { day: format.shortDay(shown), time: format.time(shown) },
            ),
          },
        )
  return (
    <>
      <Title>{item.competition.name}</Title>
      <span className="line-clamp-2 text-sm text-text-muted">
        {prefix}
        {prefix === null ? null : dot}
        {when}
      </span>
    </>
  )
}
