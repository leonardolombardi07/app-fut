import { MatchId, scoreOf, sideStart, type Match, type Session } from '@repo/domain'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Palette, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { KitBadge } from '@/components/ui/kit-badge'
import { Segmented } from '@/components/ui/segmented'
import { discardMatch, useGroup, useSession } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { minuteText, scoreText } from '@/lib/punctuation'
import { NotFound } from '../../../../-shared/not-found'
import { Screen } from '../../../../-shared/screen'
import { nameOf, type Squad } from '../../../../-shared/use-squad'
import { useSessionAccess } from '../../-shared/use-session-access'
import { TeamLink, useTeamPages } from '../../-shared/team-link'
import { useSessionDay } from '../../-shared/use-session-day'
import { LookIcon, lookLabel } from '../-shared/event-look'
import { marksBySide, type PlayerMarks } from '../-shared/marks'
import { Lineups } from './-index/lineups'
import { MatchColoursSheet } from './-index/match-colours'
import { MatchNumbers } from './-index/match-numbers'
import { Timeline } from './-index/timeline'

export const Route = createFileRoute('/app/pelada/$sessionId/partidas/$matchId/')({
  params: { parse: (raw) => ({ matchId: MatchId.parse(raw.matchId) }) },
  component: MatchScreen,
})

const views = ['timeline', 'lineups', 'numbers'] as const
type View = (typeof views)[number]

function MatchScreen() {
  const { sessionId, matchId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return <GuardedMatch session={session} matchId={matchId} />
}

function GuardedMatch({ session, matchId }: { session: Session; matchId: Match['id'] }) {
  const access = useSessionAccess(session)
  return access === 'visitor' ? (
    <NotFound />
  ) : (
    <MatchDetail session={session} matchId={matchId} member={access === 'member'} />
  )
}

/**
 * What each player of one side did, as icons with their minutes: goals, own
 * goals (under the side they counted for), cards in their colours, who came
 * on and off, and the moments they led.
 */
function SideSummary({
  marks,
  squad,
  align = 'start',
}: {
  marks: readonly PlayerMarks[]
  squad: Squad
  align?: 'start' | 'end'
}) {
  const intl = useIntl()
  return (
    <ul
      className={cn('flex min-w-0 flex-1 flex-col gap-1 text-sm', align === 'end' && 'items-end')}
      data-testid="side-summary"
    >
      {marks.map(({ playerId, marks: done }) => (
        <li
          key={playerId}
          className={cn(
            'flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5',
            align === 'end' && 'flex-row-reverse',
          )}
        >
          <span className="font-semibold break-words">{nameOf(squad, playerId)}</span>
          {done.map((mark) => (
            <span key={mark.key} className="inline-flex items-center gap-0.5 text-text-muted">
              <LookIcon look={mark.look} size="sm" />
              <span className="sr-only">{lookLabel(intl, mark.look)}</span>
              {mark.minute === undefined ? null : (
                <span className="text-xs tabular-nums">{minuteText(mark.minute)}</span>
              )}
            </span>
          ))}
        </li>
      ))}
    </ul>
  )
}

function MatchDetail({
  session,
  matchId,
  member,
}: {
  session: Session
  matchId: Match['id']
  member: boolean
}) {
  const intl = useIntl()
  const group = useGroup(session.groupId)
  const format = useFormat()
  const navigate = useNavigate()
  const day = useSessionDay(session)
  const [view, setView] = useState<View>('timeline')
  const [colouring, setColouring] = useState(false)
  const teamPages = useTeamPages(session)

  const index = day.play.matches.findIndex((row) => row.id === matchId)
  const match = day.play.matches[index]
  if (!match) return <NotFound />
  const events = day.play.eventsByMatch.get(match.id) ?? []
  const home = sideStart(match, events, 'home')
  const away = sideStart(match, events, 'away')
  if (!home || !away) return <NotFound />
  const editable = day.can('board.operate')
  const marks = marksBySide(match, events)

  return (
    <Screen
      group={group}
      title={intl.formatMessage({ id: 'match.title' }, { number: index + 1 })}
      kicker={
        match.startedAt === undefined
          ? format.date(session.startsAt)
          : intl.formatMessage(
              { id: 'session.when' },
              { day: format.date(match.startedAt), time: format.time(match.startedAt) },
            )
      }
      back={{ to: '/app/pelada/$sessionId/partidas', params: { sessionId: session.id } }}
      {...(editable
        ? {
            actions: (
              <>
                <IconButton
                  label={intl.formatMessage({ id: 'match.colours' })}
                  data-testid="match-colours"
                  onClick={() => {
                    setColouring(true)
                  }}
                >
                  <Palette aria-hidden="true" />
                </IconButton>
                <IconButton
                  label={intl.formatMessage({ id: 'match.discard' })}
                  data-testid="match-discard"
                  onClick={() => {
                    /* No question first: it is undone from the notice, or any time after. */
                    void discardMatch({ matchId: match.id }).then((discarded) => {
                      if (!discarded) return
                      void navigate({
                        to: '/app/pelada/$sessionId/partidas',
                        params: { sessionId: session.id },
                      })
                    })
                  }}
                >
                  <Trash2 aria-hidden="true" />
                </IconButton>
              </>
            ),
          }
        : {})}
    >
      <section
        aria-label={intl.formatMessage({ id: 'match.score' })}
        className="flex flex-col gap-3 rounded-2xl border border-border p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <TeamLink
            sessionId={session.id}
            teamId={home.id}
            pages={teamPages}
            className="flex min-w-0 flex-1 flex-col items-center gap-1 p-1"
          >
            <KitBadge kit={home.kit} colours={home.colours} name={home.name} size="lg" />
            <span className="w-full truncate text-center font-semibold">{home.name}</span>
          </TeamLink>
          <span className="font-display text-6xl leading-none" data-testid="match-score">
            {scoreText(scoreOf(match, events))}
          </span>
          <TeamLink
            sessionId={session.id}
            teamId={away.id}
            pages={teamPages}
            className="flex min-w-0 flex-1 flex-col items-center gap-1 p-1"
          >
            <KitBadge kit={away.kit} colours={away.colours} name={away.name} size="lg" />
            <span className="w-full truncate text-center font-semibold">{away.name}</span>
          </TeamLink>
        </div>
        <div className="flex justify-between gap-4">
          <SideSummary marks={marks.home} squad={day.squad} />
          <SideSummary marks={marks.away} squad={day.squad} align="end" />
        </div>
        {match.status === 'live' ? (
          <p className="text-center text-sm font-semibold text-positive">
            <FormattedMessage id="matches.live" />
          </p>
        ) : null}
      </section>

      <Segmented
        label={intl.formatMessage({ id: 'match.view' })}
        value={view}
        onValueChange={setView}
        options={views.map((value) => ({
          value,
          label: intl.formatMessage({ id: `match.view.${value}` }),
        }))}
      />

      {view === 'timeline' ? (
        <Timeline match={match} events={events} day={day} editable={editable} />
      ) : null}
      {view === 'lineups' ? (
        <Lineups match={match} events={events} day={day} editable={editable} member={member} />
      ) : null}
      {view === 'numbers' ? <MatchNumbers match={match} events={events} /> : null}
      {editable ? (
        <MatchColoursSheet
          open={colouring}
          onOpenChange={setColouring}
          match={match}
          home={home}
          away={away}
          teams={day.play.teams}
        />
      ) : null}
    </Screen>
  )
}
