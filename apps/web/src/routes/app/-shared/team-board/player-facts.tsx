import { groupValue, groupsFor, squadOf, type Bonds, type TeamSheet } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { useFormat } from '@/lib/format'
import { space } from '@/lib/punctuation'
import { ScoreBar } from '../skill/score-bar'
import { type SquadPlayer } from '../use-squad'
import { relationOf } from './board-state'
import { useTeamName } from '@/lib/team-label'

/**
 * What is known about a player while deciding where they go: the main groups,
 * and who they are close to in each team.
 */
export function PlayerFacts({
  person,
  teams,
  bonds,
}: {
  person: SquadPlayer
  teams: readonly TeamSheet[]
  bonds: Bonds
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const format = useFormat()
  const friends = teams.flatMap((team) => {
    const count = squadOf(team.lineup).filter(
      (id) => id !== person.id && relationOf(bonds, person.id, id) === 'friend',
    ).length
    return count === 0 ? [] : [{ team, count }]
  })
  return (
    <>
      <dl className="flex max-w-md justify-between gap-3">
        {groupsFor(person.position).map((group) => {
          const score = groupValue(person.attributes, group)
          return (
            <div key={group} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <dt className="text-xs text-text-muted">
                <FormattedMessage id={`attribute.short.${group}`} />
              </dt>
              <dd className="font-semibold tabular-nums">{format.score(score)}</dd>
              <div className="w-full">
                <ScoreBar value={score} />
              </div>
            </div>
          )
        })}
      </dl>
      {friends.length === 0 ? null : (
        <p className="mt-1 text-xs" data-testid="selection-friends">
          <FormattedMessage id="board.selected.friends" />
          {space}
          {intl.formatList(
            friends.map(({ team, count }) =>
              intl.formatMessage(
                { id: 'board.selected.friendsIn' },
                { team: teamName(team), count },
              ),
            ),
            { type: 'conjunction' },
          )}
        </p>
      )}
    </>
  )
}
