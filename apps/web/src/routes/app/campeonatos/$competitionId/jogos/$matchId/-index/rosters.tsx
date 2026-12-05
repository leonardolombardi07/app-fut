import { squadOf, type PlayerId, type TeamSheet } from '@repo/domain'
import { FormattedMessage } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { PlayerAvatar } from '../../../../../-shared/player-avatar'
import { PlayerLink } from '../../../../../-shared/player-peek'
import { nameOf, type Squad } from '../../../../../-shared/use-squad'
import { useTeamName } from '@/lib/team-label'

/**
 * Each side's people as a list, faces first, the reforcos marked: what a
 * game shows before its lineups exist. Side by side where there is room.
 */
export function Rosters({
  sides,
  squad,
  marked,
}: {
  sides: readonly TeamSheet[]
  squad: Squad
  marked: (sheet: TeamSheet) => ReadonlySet<PlayerId>
}) {
  const teamName = useTeamName()
  return (
    <div className="grid grid-cols-1 gap-3 @xl/game:grid-cols-2" data-testid="game-rosters">
      {sides.map((sheet) => {
        const reinforcing = marked(sheet)
        const people = squadOf(sheet.lineup)
        return (
          <section key={sheet.id} className="min-w-0 rounded-2xl border border-border p-3">
            <h3 className="flex items-center gap-2 font-semibold">
              <TeamBadge
                colours={sheet.colours}
                picture={teamPicture(sheet)}
                name={teamName(sheet)}
                size="sm"
              />
              <span className="truncate">{teamName(sheet)}</span>
            </h3>
            <ul className="mt-2 flex flex-col">
              {people.map((playerId) => {
                const person = squad.byId.get(playerId)
                return (
                  <li key={playerId} className="flex min-h-11 items-center gap-2">
                    {person ? <PlayerAvatar player={person.player} size="sm" /> : null}
                    <PlayerLink
                      playerId={playerId}
                      className="min-w-0 truncate underline-offset-4 hover:underline"
                    >
                      {nameOf(squad, playerId)}
                    </PlayerLink>
                    {reinforcing.has(playerId) ? (
                      <Badge>
                        <FormattedMessage id="reinforcement.badge" />
                      </Badge>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
