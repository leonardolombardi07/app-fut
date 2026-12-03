import {
  balances as balancesOf,
  calendarDay,
  defaultLedgerSettings,
  ledgerAccess,
  paidCharges,
  plainTextOf,
  squadOf,
  type Markdown,
  type Session,
  type SessionId,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useId, useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { TeamBadge } from '@/components/ui/team-badge'
import { MarkdownText } from '@/components/ui/markdown'
import { useGroup, useLedger, useStanding, useViewer, teamPicture } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { Tile } from '../../../-shared/ledger/balances'
import { entriesIn, noFilters, type Filters } from '../../../-shared/ledger/filters'
import { visibleTo } from '../../../-shared/ledger/model'
import { viewTotals } from '../../../-shared/ledger/totals'
import { MatchRow } from '../-shared/match-row'
import { pickableMatches } from '../-shared/recording/match-picker-sheet'
import { TeamLink, type TeamPages } from '../-shared/team-link'
import { type SessionPlay } from '../-shared/use-session-play'

/*
 * The overview's cards: a glance at each area of the pelada and the way into
 * it. Each reads the same projection as its area, so the two never disagree.
 */

const shownMatches = 4

const areas = {
  matches: '/app/pelada/$sessionId/partidas',
  teams: '/app/pelada/$sessionId/times',
  stats: '/app/pelada/$sessionId/estatisticas',
  ledger: '/app/pelada/$sessionId/caixa',
} as const

/** The way from a card into its area: a whole row to tap, at the card's foot. */
export function AreaLink({
  area,
  sessionId,
  children,
}: {
  area: keyof typeof areas
  sessionId: SessionId
  children: ReactNode
}) {
  return (
    <Link
      to={areas[area]}
      params={{ sessionId }}
      data-testid={`overview-${area}`}
      className="-mx-2 -mb-2 flex min-h-11 items-center justify-between gap-2 rounded-xl px-2 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
    >
      {children}
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
    </Link>
  )
}

function CardTitle({ id }: { id: MessageKey }) {
  return (
    <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
      <FormattedMessage id={id} />
    </h2>
  )
}

/*
 * Past about this many characters a write-up starts folded: in full it is as
 * tall as a screen or more, and the grid row it sits in would leave a gap
 * under the cards beside it. Counted on the text, so no measuring is needed.
 */
const foldedFrom = 480

/** What the organizers wrote about the day: the story of how it went, or what to know before it. */
export function AboutCard({ description }: { description: Markdown }) {
  const bodyId = useId()
  const foldable = plainTextOf(description).length > foldedFrom
  const [open, setOpen] = useState(false)
  const folded = foldable && !open
  return (
    <Card className="flex flex-col gap-3" data-testid="session-about">
      <CardTitle id="session.about.title" />
      <MarkdownText
        id={bodyId}
        source={description}
        className={cn('max-w-prose', folded && 'max-h-80 overflow-hidden mask-b-from-60%')}
      />
      {foldable ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          data-testid="session-about-toggle"
          className="-mx-2 -mb-2 flex min-h-11 items-center justify-between gap-2 rounded-xl px-2 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          onClick={() => {
            setOpen(!open)
          }}
        >
          <FormattedMessage id={open ? 'session.about.less' : 'session.about.more'} />
          <ChevronDown
            aria-hidden="true"
            className={cn('size-5 shrink-0 text-text-muted', open && 'rotate-180')}
          />
        </button>
      ) : null}
    </Card>
  )
}

/**
 * The match rolling now, then the most recent, each with the number it has in
 * the day. A day of one match shows it large, as the game of the day, with no
 * way on to a list that holds nothing more.
 */
export function LatestMatchesCard({
  sessionId,
  play,
  pages,
}: {
  sessionId: SessionId
  play: SessionPlay
  pages: TeamPages
}) {
  const latest = useMemo(() => pickableMatches(play.matches).slice(0, shownMatches), [play.matches])
  if (latest.length === 0) return null
  const only = play.matches.length === 1
  return (
    <Card className="flex flex-col gap-1" data-testid="latest-matches">
      <CardTitle id={only ? 'session.latest.only' : 'session.latest.title'} />
      <ol>
        {latest.map(({ match, number }) => (
          <li key={match.id} className="flex border-b border-border last:border-b-0">
            <MatchRow
              match={match}
              number={number}
              events={play.eventsByMatch.get(match.id) ?? []}
              open={{ sessionId, testId: `latest-match-${String(number)}` }}
              pages={pages}
              featured={only}
            />
          </li>
        ))}
      </ol>
      {only ? null : (
        <AreaLink area="matches" sessionId={sessionId}>
          <FormattedMessage id="session.latest.all" values={{ count: play.matches.length }} />
        </AreaLink>
      )}
    </Card>
  )
}

/** The teams as they stand now: who wears what, and how many each has. Each leads to its page. */
export function TeamsCard({
  sessionId,
  play,
  pages,
}: {
  sessionId: SessionId
  play: SessionPlay
  pages: TeamPages
}) {
  if (play.teams.length === 0) return null
  /* One match between the only two teams: its card already shows both. */
  if (play.matches.length === 1 && play.teams.length <= 2) return null
  return (
    <Card className="flex flex-col gap-3" data-testid="overview-teams-card">
      <CardTitle id="hub.teams" />
      <ul className="-mx-2 grid grid-cols-2 gap-x-2 gap-y-1">
        {play.teams.map((team) => (
          <li key={team.id} className="flex min-w-0">
            <TeamLink
              sessionId={sessionId}
              teamId={team.id}
              pages={pages}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-2 py-1 hover:bg-surface-muted hover:no-underline"
            >
              <TeamBadge
                colours={team.colours}
                picture={teamPicture(team)}
                name={team.name}
                size="sm"
              />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{team.name}</span>
                <span className="block text-xs text-text-muted">
                  <FormattedMessage
                    id="board.team.count"
                    values={{ count: squadOf(team.lineup).length }}
                  />
                </span>
              </span>
            </TeamLink>
          </li>
        ))}
      </ul>
      <AreaLink area="teams" sessionId={sessionId}>
        <FormattedMessage id="session.card.teams" />
      </AreaLink>
    </Card>
  )
}

/**
 * The pelada's money at a glance, under the caixa's own rules: the numbers
 * count only what this person may see, and who still owes is for who sees
 * everyone. Base register only.
 */
export function LedgerCard({ session }: { session: Session }) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer().playerId
  const group = useGroup(session.groupId)
  const ledger = useLedger(session.groupId)
  const { standing } = useStanding(session.groupId, viewer)
  const access = ledgerAccess(standing, group?.ledger ?? defaultLedgerSettings)
  const timeZone = intl.timeZone ?? 'America/Sao_Paulo'
  const inView = useMemo(() => {
    const filters: Filters = { ...noFilters, scope: { kind: 'session', id: session.id } }
    return entriesIn(ledger, filters, (instant) => calendarDay(Date.parse(instant), timeZone))
  }, [ledger, session.id, timeZone])
  const paid = useMemo(() => paidCharges(ledger), [ledger])

  if (access.sees === 'none') return null
  const seen = inView.filter(visibleTo(viewer, access))
  const totals = viewTotals(seen, balancesOf(inView), paid)
  const seesBalances = access.sees === 'everything'

  return (
    <Card className="flex flex-col gap-3" data-testid="overview-ledger-card">
      <CardTitle id="embedded.ledger" />
      {seen.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="embedded.ledger.empty" />
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Tile
            label={intl.formatMessage({ id: 'embedded.ledger.spent' })}
            value={format.money(totals.spent)}
          />
          {totals.sharers === 0 ? null : (
            <Tile
              label={intl.formatMessage({ id: 'embedded.ledger.perHead' })}
              value={format.money(Math.round(totals.shared / totals.sharers))}
              hint={intl.formatMessage(
                { id: 'embedded.ledger.perHead.detail' },
                { count: totals.sharers },
              )}
            />
          )}
          {seesBalances ? (
            <Tile
              label={intl.formatMessage({ id: 'embedded.ledger.pending' })}
              value={format.money(totals.pending)}
              tone={totals.pending > 0 ? 'warning' : 'positive'}
            />
          ) : null}
        </div>
      )}
      <AreaLink area="ledger" sessionId={session.id}>
        <FormattedMessage id="session.card.ledger" />
      </AreaLink>
    </Card>
  )
}
