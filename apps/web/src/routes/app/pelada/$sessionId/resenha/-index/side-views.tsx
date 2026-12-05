import {
  participantsOf,
  sideStart,
  type LineMedia,
  type MatchEvent,
  type MatchEventId,
  type MatchId,
  type PlayerId,
  type Session,
  type TeamId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { useOpenSide } from '../../../../-shared/player-peek'
import { PlayerRow } from '../../../../-shared/player-row'
import { Section } from '../../../../-shared/screen'
import { SideView } from '../../../../-shared/side-view'
import { MatchRow } from '../../-shared/match-row'
import { TeamLink, useTeamPages } from '../../-shared/team-link'
import { useSessionAccess } from '../../-shared/use-session-access'
import { useSessionDay } from '../../-shared/use-session-day'
import { Scoreboard } from '../../../../-shared/match/scoreboard'
import { Timeline } from '../../../../-shared/match/timeline'
import { sideName } from '@/lib/team-label'

/*
 * What the resenha opens beside itself: a match, or a team as it played that
 * day. Each reads its own data, and only while it is shown.
 */

/**
 * Opens a match or a team of the day beside the resenha; `undefined` outside
 * the shell and for a visitor.
 */
export function useResenhaSide(session: Session) {
  const openSide = useOpenSide()
  /* Lineups and lances are for whoever was there or is in the group, as on the match's page. */
  const access = useSessionAccess(session)
  if (openSide === undefined || access === 'visitor') return undefined
  const open = openSide
  function match(matchId: MatchId): void {
    open(`match:${matchId}`, (close) => (
      <MatchSide session={session} matchId={matchId} onClose={close} />
    ))
  }
  function team(teamId: TeamId): void {
    open(`team:${teamId}`, (close) => (
      <TeamSide session={session} teamId={teamId} onClose={close} />
    ))
  }
  return { match, team }
}

export type ResenhaSide = NonNullable<ReturnType<typeof useResenhaSide>>

function MatchSide({
  session,
  matchId,
  onClose,
}: {
  session: Session
  matchId: MatchId
  onClose: () => void
}) {
  const intl = useIntl()
  const day = useSessionDay(session)
  const pages = useTeamPages(session)
  const index = day.play.matches.findIndex((row) => row.id === matchId)
  const match = day.play.matches[index]
  const events = match ? (day.play.eventsByMatch.get(match.id) ?? []) : []
  const home = match ? sideStart(match, events, 'home') : undefined
  const away = match ? sideStart(match, events, 'away') : undefined
  if (!match || !home || !away) return null
  const label = intl.formatMessage({ id: 'recap.side.match.open' })
  return (
    <SideView
      title={intl.formatMessage({ id: 'match.title' }, { number: index + 1 })}
      onClose={onClose}
      testId="recap-match-side"
      footer={
        <Link
          to="/app/pelada/$sessionId/partidas/$matchId"
          params={{ sessionId: session.id, matchId: match.id }}
          data-testid="recap-match-page"
          className={buttonClass({ variant: 'secondary', fullWidth: true })}
        >
          <ExternalLink aria-hidden="true" className="size-4" />
          {label}
        </Link>
      }
    >
      <div className="flex flex-col gap-4">
        <Scoreboard
          match={match}
          events={events}
          home={home}
          away={away}
          squad={day.squad}
          wrap={(team, content, className) => (
            <TeamLink sessionId={session.id} teamId={team.id} pages={pages} className={className}>
              {content}
            </TeamLink>
          )}
        />
        <Timeline
          match={match}
          events={events}
          squad={day.squad}
          session={session}
          editable={false}
          mediaByLine={noMedia}
        />
      </div>
    </SideView>
  )
}

/** The side view leaves photos and videos to the match's page. */
const noMedia: ReadonlyMap<MatchEventId, readonly LineMedia[]> = new Map()

/**
 * A team as it played that day: its record, its matches and who wore it.
 * Read from the matches' own sides, never from the session's teams as they are now.
 */
function TeamSide({
  session,
  teamId,
  onClose,
}: {
  session: Session
  teamId: TeamId
  onClose: () => void
}) {
  const intl = useIntl()
  const day = useSessionDay(session)
  const pages = useTeamPages(session)
  const side = useResenhaSide(session)
  const { play, squad } = day
  const row = play.table.rows.find((item) => item.teamId === teamId)
  const sheet = play.table.teams.get(teamId)
  const played = play.matches.flatMap((match, index) =>
    match.status === 'finished' && (match.homeTeamId === teamId || match.awayTeamId === teamId)
      ? [{ match, number: index + 1 }]
      : [],
  )
  /* Everyone who played for the team in any of its matches, most games first. */
  const games = new Map<PlayerId, number>()
  for (const { match } of played) {
    const events: readonly MatchEvent[] = play.eventsByMatch.get(match.id) ?? []
    const who = participantsOf(match, events)
    for (const playerId of match.homeTeamId === teamId ? who.home : who.away) {
      games.set(playerId, (games.get(playerId) ?? 0) + 1)
    }
  }
  const people = [...games]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .flatMap(([playerId, count]) => {
      const person = squad.byId.get(playerId)
      return person ? [{ person, count }] : []
    })
  if (!sheet) return null
  const label = intl.formatMessage({ id: 'recap.side.team.page' })
  return (
    <SideView
      title={sideName(intl, sheet)}
      kicker={intl.formatMessage({ id: 'recap.side.team.kicker' })}
      onClose={onClose}
      testId="recap-team-side"
      {...(pages(teamId)
        ? {
            footer: (
              <Link
                to="/app/pelada/$sessionId/times/$teamId"
                params={{ sessionId: session.id, teamId }}
                data-testid="recap-team-page"
                className={buttonClass({ variant: 'secondary', fullWidth: true })}
              >
                <ExternalLink aria-hidden="true" className="size-4" />
                {label}
              </Link>
            ),
          }
        : {})}
    >
      <div className="flex flex-col gap-6">
        {row ? (
          <p className="text-sm text-text-muted" data-testid="recap-team-record">
            <FormattedMessage
              id="recap.side.team.record"
              values={{
                played: row.played,
                won: row.won,
                drawn: row.drawn,
                lost: row.lost,
                goalsFor: row.goalsFor,
                goalsAgainst: row.goalsAgainst,
              }}
            />
          </p>
        ) : null}
        {played.length === 0 ? null : (
          <Section title={intl.formatMessage({ id: 'recap.side.team.matches' })}>
            <ol className="divide-y divide-border">
              {played.map(({ match, number }) => (
                <li key={match.id} className="flex">
                  <MatchRow
                    match={match}
                    number={number}
                    events={play.eventsByMatch.get(match.id) ?? []}
                    open={{
                      sessionId: session.id,
                      testId: `recap-team-match-${String(number)}`,
                      ...(side === undefined
                        ? {}
                        : {
                            onOpen: () => {
                              side.match(match.id)
                            },
                          }),
                    }}
                  />
                </li>
              ))}
            </ol>
          </Section>
        )}
        {people.length === 0 ? null : (
          <Section title={intl.formatMessage({ id: 'recap.side.team.players' })}>
            <ul className="divide-y divide-border">
              {people.map(({ person, count }) => (
                <PlayerRow
                  key={person.id}
                  player={person.player}
                  detail={<FormattedMessage id="recap.games" values={{ count }} />}
                />
              ))}
            </ul>
          </Section>
        )}
      </div>
    </SideView>
  )
}
