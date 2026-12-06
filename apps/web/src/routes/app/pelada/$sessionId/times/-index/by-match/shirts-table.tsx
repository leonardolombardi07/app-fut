import {
  matchResultOf,
  type DayShirt,
  type DayTeams,
  type PlayerId,
  type PreviewSide,
  type Side,
  type TeamStoryRow,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { scoreText, unknownValue, versus } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { nameOf, type Squad } from '../../../../../-shared/use-squad'
import { type ResenhaSide } from '../../../-shared/side-views'
import { type TeamPages } from '../../../-shared/team-link'
import { type SessionDay } from '../../../-shared/use-session-day'
import { ShirtName } from './match-card'
import { Person, SquadList } from './squad-list'

/** The next match as it stands, and who is outside: only what is known now. */
export type Upcoming = {
  shown: Record<Side, PreviewSide>
  /** Outside while the match being played lasts, in the order of the line. */
  outsideNow: readonly PlayerId[]
  /** Outside the next match as it stands, in the order of the line. */
  outsideNext: readonly PlayerId[]
  /** Opens the next match. Absent: only read. */
  onOpen?: (() => void) | undefined
}

const cell = 'border-b border-border px-3 py-2 align-top'
const head = 'border-b border-border bg-surface px-3 py-2 text-left align-top font-normal'

/** One side of the next match, in the heading of its column. */
function NextSide({ side }: { side: PreviewSide }) {
  const teamName = useTeamName()
  if (side.kind === 'winner') return <FormattedMessage id="nextMatch.winner" />
  return <>{teamName(side.sheet)}</>
}

/** A shirt's cell under "Próxima": its people as they stand, or that it waits for a result. */
function NextCell({
  shirt,
  upcoming,
  squad,
}: {
  shirt: DayShirt
  upcoming: Upcoming
  squad: Squad
}) {
  const sides = [upcoming.shown.home, upcoming.shown.away]
  const playing = sides.find((side) => side.kind === 'team' && side.sheet.id === shirt.teamId)
  if (playing?.kind === 'team') {
    const { slots, bench } = playing.sheet.lineup
    const people = [...slots.filter((id) => id !== null), ...bench]
    if (people.length === 0) {
      return (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="teamsDay.noLineup" />
        </p>
      )
    }
    const open = slots.filter((id) => id === null).length
    return (
      <ul className="flex flex-col">
        {people.map((playerId) => (
          <Person key={playerId} playerId={playerId} squad={squad} />
        ))}
        {Array.from({ length: open }, (_, index) => (
          <li
            key={`open-${index}`}
            className="my-0.5 flex min-h-7 items-center rounded-lg border border-dashed border-border px-2 text-xs text-text-muted"
          >
            <FormattedMessage id="teamsDay.next.place" />
          </li>
        ))}
      </ul>
    )
  }
  const waits = sides.some(
    (side) => side.kind === 'winner' && side.of.some((team) => team.id === shirt.teamId),
  )
  return waits ? (
    <p className="text-sm text-text-muted">
      <FormattedMessage id="teamsDay.next.ifWins" />
    </p>
  ) : (
    <Dash />
  )
}

function Dash() {
  return (
    <p className="text-sm text-text-muted">
      <span aria-hidden="true">{unknownValue}</span>
      <span className="sr-only">
        <FormattedMessage id="teamsDay.notPlayed" />
      </span>
    </p>
  )
}

/**
 * Shirts down, matches across: a team's day reads along its row and a match
 * down its column. The first column stays while the table scrolls sideways.
 * "De fora" is filled only under the match being played and the next one:
 * who waited during a past match is not known, and is not guessed.
 */
export function ShirtsTable({
  teams,
  shirts,
  day,
  squad,
  pages,
  side,
  upcoming,
  menu,
}: {
  teams: DayTeams
  /** The rows: every shirt, or the one filtered to. */
  shirts: readonly DayShirt[]
  day: SessionDay
  squad: Squad
  pages: TeamPages
  side: ResenhaSide | undefined
  upcoming: Upcoming | undefined
  menu: (story: TeamStoryRow) => ReactNode
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { session, play } = day
  const live = teams.matches.find((row) => row.match.status === 'live')
  const outsideRow =
    upcoming !== undefined &&
    (upcoming.outsideNext.length > 0 || (live !== undefined && upcoming.outsideNow.length > 0))

  function names(ids: readonly PlayerId[]): string {
    return intl.formatList(
      ids.map((id) => nameOf(squad, id)),
      { type: 'unit', style: 'narrow' },
    )
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-border" data-testid="teams-day-table">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th scope="col" className={`${head} sticky left-0 z-10 w-36 min-w-36`}>
              <span className="sr-only">
                <FormattedMessage id="teamsDay.shirts" />
              </span>
            </th>
            {teams.matches.map(({ match, events, number, home, away }) => (
              <th key={match.id} scope="col" className={`${head} min-w-44`}>
                <Link
                  to="/app/pelada/$sessionId/partidas/$matchId"
                  params={{ sessionId: session.id, matchId: match.id }}
                  data-testid={`teams-day-col-${match.id}`}
                  className="-m-1 flex flex-col gap-0.5 rounded-lg p-1 hover:bg-surface-muted"
                >
                  <span className="text-xs font-semibold tracking-wide text-text-muted uppercase">
                    <FormattedMessage id="match.title" values={{ number }} />
                  </span>
                  <span className="flex items-center gap-1.5">
                    {home === undefined ? null : (
                      <TeamBadge
                        colours={home.sheet.colours}
                        picture={teamPicture(home.sheet)}
                        name={teamName(home.sheet)}
                        size="sm"
                      />
                    )}
                    <span className="font-display text-xl leading-none">
                      {scoreText(matchResultOf(match, events).score)}
                    </span>
                    {away === undefined ? null : (
                      <TeamBadge
                        colours={away.sheet.colours}
                        picture={teamPicture(away.sheet)}
                        name={teamName(away.sheet)}
                        size="sm"
                      />
                    )}
                  </span>
                  {match.status === 'live' ? (
                    <span className="text-xs font-semibold text-positive">
                      <FormattedMessage id="teamsDay.live" />
                    </span>
                  ) : null}
                </Link>
              </th>
            ))}
            {upcoming === undefined ? null : (
              <th scope="col" className={`${head} min-w-44`} data-testid="teams-day-col-next">
                {upcoming.onOpen === undefined ? (
                  <NextHeading upcoming={upcoming} />
                ) : (
                  <button
                    type="button"
                    data-testid="teams-day-next-open"
                    onClick={upcoming.onOpen}
                    className="-m-1 block w-full rounded-lg p-1 text-left hover:bg-surface-muted"
                  >
                    <NextHeading upcoming={upcoming} />
                  </button>
                )}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {shirts.map((shirt) => {
            const record = play.table.rows.find((row) => row.teamId === shirt.teamId)
            const last = shirt.matches.at(-1)
            return (
              <tr key={shirt.teamId} data-testid={`teams-day-shirt-${shirt.teamId}`}>
                <th scope="row" className={`${head} sticky left-0 z-10 w-36 min-w-36`}>
                  <span className="flex items-start gap-1">
                    <span className="min-w-0 flex-1">
                      <ShirtName
                        sheet={shirt.sheet}
                        sessionId={session.id}
                        pages={pages}
                        side={shirt.matches.length === 0 ? undefined : side}
                      />
                    </span>
                    {shirt.team === undefined && last !== undefined ? menu(last) : null}
                  </span>
                  <span className="mt-1 block text-xs text-text-muted">
                    <FormattedMessage
                      id="teamsDay.shirt.games"
                      values={{ count: shirt.matches.length }}
                    />
                  </span>
                  {record === undefined || record.played === 0 ? null : (
                    <span className="block text-xs text-text-muted tabular-nums">
                      <FormattedMessage
                        id="teamsDay.shirt.record"
                        values={{ won: record.won, drawn: record.drawn, lost: record.lost }}
                      />
                    </span>
                  )}
                </th>
                {teams.matches.map(({ match }) => {
                  const story = shirt.matches.find((row) => row.match.id === match.id)
                  return (
                    <td key={match.id} className={cell}>
                      {story === undefined ? (
                        <Dash />
                      ) : (
                        <SquadList row={story} squad={squad} teams={play.teams} fold />
                      )}
                    </td>
                  )
                })}
                {upcoming === undefined ? null : (
                  <td className={cell}>
                    <NextCell shirt={shirt} upcoming={upcoming} squad={squad} />
                  </td>
                )}
              </tr>
            )
          })}
          {outsideRow ? (
            <tr data-testid="teams-day-outside">
              <th scope="row" className={`${head} sticky left-0 z-10 w-36 min-w-36`}>
                <span className="text-xs font-semibold tracking-wide text-text-muted uppercase">
                  <FormattedMessage id="nextMatch.outside" />
                </span>
              </th>
              {teams.matches.map(({ match }) => (
                <td key={match.id} className={`${cell} text-text-muted`}>
                  {match.status === 'live' ? names(upcoming.outsideNow) : null}
                </td>
              ))}
              <td className={`${cell} text-text-muted`}>{names(upcoming.outsideNext)}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  )
}

function NextHeading({ upcoming }: { upcoming: Upcoming }) {
  return (
    <span className="flex flex-col gap-0.5">
      <span className="text-xs font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="teamsDay.next" />
      </span>
      <span className="font-semibold">
        <NextSide side={upcoming.shown.home} /> {versus} <NextSide side={upcoming.shown.away} />
      </span>
    </span>
  )
}
