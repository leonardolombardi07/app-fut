import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { ChevronRight, Trophy } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { SoccerBall } from '@/components/icons/soccer-ball'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/cn'
import { useVenues } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { type RecentCompetition, type RecentItem, type RecentSession } from './recent'

/*
 * Each kind's quick links, by address: the four areas people open most.
 * Listed here rather than taken from the hubs, which would pull those screens
 * into whatever shows a row (the rail's cards among them).
 */
const sessionLinks = [
  { id: 'overview', label: 'recent.link.overview', to: '/app/pelada/$sessionId' },
  { id: 'matches', label: 'recent.link.matches', to: '/app/pelada/$sessionId/partidas' },
  { id: 'teams', label: 'recent.link.teams', to: '/app/pelada/$sessionId/times' },
  { id: 'players', label: 'recent.link.players', to: '/app/pelada/$sessionId/jogadores' },
] as const satisfies readonly { id: string; label: MessageKey; to: string }[]

/* A championship has no players' page: its table is what people look up next. */
const competitionLinks = [
  { id: 'overview', label: 'recent.link.overview', to: '/app/campeonatos/$competitionId' },
  { id: 'games', label: 'recent.link.games', to: '/app/campeonatos/$competitionId/jogos' },
  { id: 'teams', label: 'recent.link.teams', to: '/app/campeonatos/$competitionId/times' },
  { id: 'table', label: 'recent.link.table', to: '/app/campeonatos/$competitionId/tabela' },
] as const satisfies readonly { id: string; label: MessageKey; to: string }[]

/**
 * `page` on a screen, where a finger may be the pointer (44px targets, links
 * that scroll sideways); `menu` in a rail card, where it is a mouse.
 */
type Density = 'page' | 'menu'

const chipClass: Record<Density, string> = {
  page: 'min-h-11 px-3 text-sm md:min-h-9',
  menu: 'min-h-8 px-2 text-xs',
}

/**
 * One pelada or championship: when, what it is and where it stands, leading
 * to its overview, with its most used areas one tap further. The row and its
 * quick links are siblings, never a link inside a link.
 */
export function RecentRow({
  item,
  density = 'page',
  children,
}: {
  item: RecentItem
  density?: Density
  /** Below the links: what the row asks of the person, for the pelada the home leads with. */
  children?: ReactNode
}) {
  const phase = <FormattedMessage id="recent.phase" values={phaseValues(item)} />
  /* A card is narrow: the phase leads the muted line instead of taking the date's room. */
  const prefix =
    density === 'menu' ? (
      <>
        <span className={cn(item.phase === 'ongoing' && 'font-semibold text-positive')}>
          {phase}
        </span>
        {dot}
      </>
    ) : null
  const head =
    item.kind === 'session' ? (
      <SessionHead item={item} prefix={prefix} />
    ) : (
      <CompetitionHead item={item} prefix={prefix} />
    )
  const tone = item.phase === 'ongoing' ? 'positive' : 'neutral'
  const testId = testIdOf(item)
  return (
    <div className="flex flex-col gap-2" data-testid={testId}>
      <div className="flex items-start gap-1">
        {item.kind === 'session' ? (
          <Link
            to="/app/pelada/$sessionId"
            params={{ sessionId: item.session.id }}
            className={rowClass(density)}
          >
            {head}
          </Link>
        ) : (
          <Link
            to="/app/campeonatos/$competitionId"
            params={{ competitionId: item.competition.id }}
            className={rowClass(density)}
          >
            {head}
          </Link>
        )}
        {density === 'page' ? (
          <Badge tone={tone} className="mt-2.5 shrink-0">
            {phase}
          </Badge>
        ) : null}
      </div>
      <QuickLinks item={item} density={density} className="pl-8" />
      {children}
    </div>
  )
}

/** The kind's most used areas, straight from a row or from the pelada the home leads with. */
export function QuickLinks({
  item,
  density = 'page',
  className,
}: {
  item: RecentItem
  density?: Density
  className?: string
}) {
  const intl = useIntl()
  const format = useFormat()
  const testId = testIdOf(item)
  /* Names the links for screen readers, which reach them as their own list. */
  const name = item.kind === 'session' ? format.day(item.session.startsAt) : item.competition.name
  return (
    <nav
      aria-label={intl.formatMessage({ id: 'recent.links' }, { name })}
      className={cn(
        'flex gap-1.5',
        density === 'page'
          ? 'scroll-strip -mr-4 overflow-x-auto pr-4 md:mr-0 md:flex-wrap md:pr-0'
          : 'flex-wrap',
        className,
      )}
    >
      {item.kind === 'session'
        ? sessionLinks.map((link) => (
            <Link
              key={link.id}
              to={link.to}
              params={{ sessionId: item.session.id }}
              data-testid={`${testId}-${link.id}`}
              className={cn(chipBase, chipClass[density])}
            >
              <FormattedMessage id={link.label} />
            </Link>
          ))
        : competitionLinks.map((link) => (
            <Link
              key={link.id}
              to={link.to}
              params={{ competitionId: item.competition.id }}
              data-testid={`${testId}-${link.id}`}
              className={cn(chipBase, chipClass[density])}
            >
              <FormattedMessage id={link.label} />
            </Link>
          ))}
    </nav>
  )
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

const chipBase =
  'inline-flex shrink-0 items-center rounded-full border border-border font-semibold whitespace-nowrap hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

function rowClass(density: Density) {
  return cn(
    'group flex min-w-0 flex-1 items-start gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-action',
    density === 'page' ? 'min-h-11 py-1' : 'min-h-10 px-0 py-1 hover:bg-surface-muted',
  )
}

const iconClass = 'mt-0.5 size-5 shrink-0 text-text-muted'

/** The reference's shape: the day and hour in bold, what else is known muted below. */
function SessionHead({ item, prefix }: { item: RecentSession; prefix: ReactNode }) {
  const format = useFormat()
  const venues = useVenues()
  const { session } = item
  const venue = venues.find((each) => each.id === session.venueId)
  const meta = [session.name, venue?.name].filter((part) => part !== undefined).join(dot)
  return (
    <>
      <SoccerBall aria-hidden="true" className={iconClass} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-1 font-semibold">
          <span className="truncate">
            <FormattedMessage
              id="recent.when"
              values={{
                day: format.shortDay(session.startsAt),
                time: format.time(session.startsAt),
              }}
            />
          </span>
          <ChevronRight
            aria-hidden="true"
            className="size-4 shrink-0 text-text-muted group-hover:text-text"
          />
        </span>
        {meta === '' && prefix === null ? null : (
          <span className="line-clamp-2 text-sm text-text-muted">
            {prefix}
            {meta}
          </span>
        )}
      </span>
    </>
  )
}

/** A championship by its name, then its next game (or last, once over) and how far along. */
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
  const progress = intl.formatMessage(
    { id: 'recent.competition.played' },
    { played: item.played, total: item.total },
  )
  return (
    <>
      <Trophy aria-hidden="true" className={iconClass} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-1 font-semibold">
          <span className="truncate">{item.competition.name}</span>
          <ChevronRight
            aria-hidden="true"
            className="size-4 shrink-0 text-text-muted group-hover:text-text"
          />
        </span>
        <span className="line-clamp-2 text-sm text-text-muted">
          {prefix}
          {when}
          {item.total === 0 ? null : dot}
          {item.total === 0 ? null : progress}
        </span>
      </span>
    </>
  )
}
