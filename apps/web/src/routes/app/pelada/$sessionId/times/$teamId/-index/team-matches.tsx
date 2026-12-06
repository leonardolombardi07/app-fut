import {
  reinforcementsOf,
  matchResultOf,
  sideStart,
  teamStory,
  type BoardTeam,
  type PlayerId,
  type TeamStoryRow,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { FieldHelp } from '@/components/ui/field'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { ResultNote } from '@/lib/match-result'
import { dot, scoreText, versus } from '@/lib/punctuation'
import { PlayerAvatar } from '../../../../../-shared/player-avatar'
import { nameOf, type Squad } from '../../../../../-shared/use-squad'
import { type SessionDay } from '../../../-shared/use-session-day'
import { useTeamName } from '@/lib/team-label'

type Row = {
  match: TeamStoryRow['match']
  number: number
  events: TeamStoryRow['events']
  home: NonNullable<ReturnType<typeof sideStart>>
  away: NonNullable<ReturnType<typeof sideStart>>
}

/** One match as a row that opens it: its number, both shirts and the score. */
function MatchLink({ row, sessionId }: { row: Row; sessionId: SessionDay['session']['id'] }) {
  const teamName = useTeamName()
  const { match, number, events, home, away } = row
  const result = matchResultOf(match, events)
  return (
    <Link
      to="/app/pelada/$sessionId/partidas/$matchId"
      params={{ sessionId, matchId: match.id }}
      className="flex min-h-12 items-center gap-2 text-sm hover:bg-surface-muted"
    >
      <span className="w-20 shrink-0 text-text-muted">
        <FormattedMessage id="match.title" values={{ number }} />
      </span>
      <TeamBadge
        colours={home.colours}
        picture={teamPicture(home)}
        name={teamName(home)}
        size="sm"
      />
      <span className="sr-only">{teamName(home)}</span>
      <span className="font-display text-xl">
        {match.status === 'scheduled' ? versus : scoreText(result.score)}
      </span>
      <TeamBadge
        colours={away.colours}
        picture={teamPicture(away)}
        name={teamName(away)}
        size="sm"
      />
      <span className="sr-only">{teamName(away)}</span>
      {match.status === 'scheduled' ? null : (
        <ResultNote
          result={result}
          names={{ home: teamName(home), away: teamName(away) }}
          className="min-w-0 truncate"
        />
      )}
    </Link>
  )
}

/** Who wore the shirt in one match, a reforco marked as one. */
function People({ row, squad }: { row: TeamStoryRow; squad: Squad }) {
  const intl = useIntl()
  if (row.squad.length === 0) {
    return (
      <p className="text-sm text-text-muted">
        <FormattedMessage id="dayLine.story.none" />
      </p>
    )
  }
  const marked = new Set(row.reinforcements)
  /* The team's own people first, the reforcos after them. */
  const ordered = [
    ...row.squad.filter((id) => !marked.has(id)),
    ...row.squad.filter((id) => marked.has(id)),
  ]
  function names(ids: readonly PlayerId[]): string {
    return intl.formatList(
      ids.map((id) => nameOf(squad, id)),
      { type: 'conjunction' },
    )
  }
  return (
    <div className="flex flex-col gap-1.5">
      <ul className="flex flex-wrap gap-x-3 gap-y-1.5">
        {ordered.map((playerId) => {
          const person = squad.byId.get(playerId)
          return (
            <li key={playerId} className="flex min-w-0 items-center gap-1.5 text-sm">
              {person === undefined ? null : (
                <PlayerAvatar player={person.player} size="sm" zoomable={false} />
              )}
              <span className="truncate">{nameOf(squad, playerId)}</span>
              {marked.has(playerId) ? (
                <Badge tone="neutral">
                  <FormattedMessage id="nextMatch.reinforcement" />
                </Badge>
              ) : null}
            </li>
          )
        })}
      </ul>
      {row.joined.length === 0 && row.left.length === 0 ? null : (
        <p className="text-xs text-text-muted" data-testid={`team-story-change-${row.match.id}`}>
          {row.joined.length === 0 ? null : (
            <FormattedMessage
              id="dayLine.story.joined"
              values={{ count: row.joined.length, names: names(row.joined) }}
            />
          )}
          {row.joined.length === 0 || row.left.length === 0 ? null : dot}
          {row.left.length === 0 ? null : (
            <FormattedMessage
              id="dayLine.story.left"
              values={{ count: row.left.length, names: names(row.left) }}
            />
          )}
        </p>
      )}
    </div>
  )
}

/**
 * What the team played today. When its people changed between its matches,
 * or someone not of the team played for it, the list becomes its day: who
 * wore the shirt in each match, who was a reforco and who came and went
 * (dynamic-teams.md 3.4). A team that kept its people reads as it always did.
 */
export function TeamMatches({ team, day }: { team: BoardTeam; day: SessionDay }) {
  const intl = useIntl()
  const { play, squad } = day
  const rows = useMemo(
    () =>
      play.matches.flatMap((match, index): Row[] => {
        if (match.homeTeamId !== team.id && match.awayTeamId !== team.id) return []
        const events = play.eventsByMatch.get(match.id) ?? []
        const home = sideStart(match, events, 'home')
        const away = sideStart(match, events, 'away')
        return home && away ? [{ match, number: index + 1, events, home, away }] : []
      }),
    [play.matches, play.eventsByMatch, team.id],
  )
  const story = useMemo(() => {
    /* Every match of the day, so each row's number is its number in the day. */
    const all = teamStory(
      play.matches.map((match) => ({ match, events: play.eventsByMatch.get(match.id) ?? [] })),
      team.id,
    )
    /* A reforco the board itself gives the team for the day changes nothing about it. */
    const own = new Set(reinforcementsOf(team))
    const changed = all.some(
      (row) =>
        row.joined.length > 0 ||
        row.left.length > 0 ||
        row.reinforcements.some((id) => !own.has(id)),
    )
    return changed ? new Map(all.map((row) => [row.match.id, row])) : undefined
  }, [play.matches, play.eventsByMatch, team])

  if (rows.length === 0) {
    return (
      <p className="text-sm text-text-muted" data-testid="team-matches">
        <FormattedMessage id="team.matches.none" />
      </p>
    )
  }
  if (story === undefined) {
    return (
      <ul className="max-w-xl divide-y divide-border" data-testid="team-matches">
        {rows.map((row) => (
          <li key={row.match.id}>
            <MatchLink row={row} sessionId={day.session.id} />
          </li>
        ))}
      </ul>
    )
  }
  const title = intl.formatMessage({ id: 'dayLine.story.title' })
  return (
    <section className="flex max-w-3xl flex-col gap-2" data-testid="team-story">
      <div className="flex items-center gap-1">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">{title}</h2>
        <FieldHelp label={title} help={intl.formatMessage({ id: 'dayLine.story.hint' })} />
      </div>
      <ol className="divide-y divide-border" data-testid="team-matches">
        {rows.map((row) => {
          const told = story.get(row.match.id)
          return (
            <li key={row.match.id} className="flex flex-col gap-1 pb-3">
              <MatchLink row={row} sessionId={day.session.id} />
              {told === undefined ? null : <People row={told} squad={squad} />}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
