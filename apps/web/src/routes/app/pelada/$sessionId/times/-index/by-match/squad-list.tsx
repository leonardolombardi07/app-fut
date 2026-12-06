import { squadOf, type PlayerId, type TeamSheet, type TeamStoryRow } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { teamPicture } from '@/lib/data'
import { useTeamName } from '@/lib/team-label'
import { PlayerAvatar } from '../../../../../-shared/player-avatar'
import { PlayerLink } from '../../../../../-shared/player-peek'
import { nameOf, type Squad } from '../../../../../-shared/use-squad'

/** One person of a squad: face and name, leading to them beside the screen. */
export function Person({
  playerId,
  squad,
  joined = false,
  lender,
}: {
  playerId: PlayerId
  squad: Squad
  /** Was not in this shirt's match before: ringed. */
  joined?: boolean
  /** Their own team, when they wore another's shirt: its badge is their mark. */
  lender?: TeamSheet | undefined
}) {
  const teamName = useTeamName()
  const person = squad.byId.get(playerId)
  return (
    <li className="flex min-h-8 min-w-0 items-center gap-1.5 text-sm">
      <PlayerLink
        playerId={playerId}
        className="flex min-w-0 items-center gap-1.5 rounded-lg underline-offset-4 hover:underline"
      >
        {person === undefined ? null : (
          <PlayerAvatar
            player={person.player}
            size="sm"
            zoomable={false}
            className={cn(joined && 'ring-2 ring-positive')}
          />
        )}
        <span className="min-w-0 truncate">{nameOf(squad, playerId)}</span>
      </PlayerLink>
      {joined ? (
        <span className="sr-only">
          <FormattedMessage id="teamsDay.joined" />
        </span>
      ) : null}
      {lender === undefined ? null : (
        <span className="shrink-0" data-testid={`teams-day-lent-${playerId}`}>
          <TeamBadge
            colours={lender.colours}
            picture={teamPicture(lender)}
            name={teamName(lender)}
            size="sm"
          />
          <span className="sr-only">
            <FormattedMessage id="nextMatch.fromTeam" values={{ team: teamName(lender) }} />
          </span>
        </span>
      )}
    </li>
  )
}

/**
 * Who wore a shirt in one match: each person with their face, whoever came in
 * since the shirt's match before ringed, whoever is of another team with that
 * team's badge, and who left on a muted line under them. With `fold`, a squad
 * that did not change is one line that opens the names.
 */
export function SquadList({
  row,
  squad,
  teams,
  fold = false,
}: {
  row: TeamStoryRow
  squad: Squad
  /** The board's teams: where someone lent comes from. */
  teams: readonly TeamSheet[]
  fold?: boolean
}) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  if (row.squad.length === 0) {
    return (
      <p className="text-sm text-text-muted" data-testid={`teams-day-none-${row.match.id}`}>
        <FormattedMessage id="teamsDay.noLineup" />
      </p>
    )
  }
  if (fold && row.same && !open) {
    return (
      <button
        type="button"
        aria-expanded={false}
        data-testid={`teams-day-same-${row.match.id}-${row.side}`}
        onClick={() => {
          setOpen(true)
        }}
        className="flex min-h-9 items-center rounded-lg text-left text-sm text-text-muted underline-offset-4 hover:underline"
      >
        <FormattedMessage id="teamsDay.same" values={{ count: row.squad.length }} />
        <span className="sr-only">
          <FormattedMessage id="teamsDay.same.show" />
        </span>
      </button>
    )
  }
  const joined = new Set(row.joined)
  const marked = new Set(row.reinforcements)
  function lenderOf(playerId: PlayerId): TeamSheet | undefined {
    if (!marked.has(playerId)) return undefined
    return teams.find((team) => team.id !== row.sheet.id && squadOf(team.lineup).includes(playerId))
  }
  return (
    <div className="flex min-w-0 flex-col">
      <ul className="flex min-w-0 flex-col">
        {row.squad.map((playerId) => (
          <Person
            key={playerId}
            playerId={playerId}
            squad={squad}
            joined={joined.has(playerId)}
            lender={lenderOf(playerId)}
          />
        ))}
      </ul>
      {row.left.length === 0 ? null : (
        <p
          className="mt-1 text-xs text-text-muted"
          data-testid={`teams-day-left-${row.match.id}-${row.side}`}
        >
          <FormattedMessage
            id="teamsDay.left"
            values={{
              count: row.left.length,
              names: intl.formatList(
                row.left.map((id) => nameOf(squad, id)),
                { type: 'conjunction' },
              ),
            }}
          />
        </p>
      )}
    </div>
  )
}
