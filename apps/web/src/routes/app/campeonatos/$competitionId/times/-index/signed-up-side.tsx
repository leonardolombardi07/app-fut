import {
  competitionPlayers,
  teamRoster,
  type Competition,
  type CompetitionId,
  type GroupId,
} from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { changeCompetitionPlayers, useCompetition, usePlayers } from '@/lib/data'
import { useOpenSide } from '../../../../-shared/player-peek'
import { PlayerRow } from '../../../../-shared/player-row'
import { SideView } from '../../../../-shared/side-view'
import { PlayersField } from '../../../-shared/entrants'
import { useManages } from '../../-shared/championship-hub'

/*
 * One panel under one key; it reads the championship itself, so nothing it
 * shows comes from the opener.
 */

/** Does nothing outside the signed-in shell. */
export function useOpenSignedUp(competitionId: CompetitionId): () => void {
  const openSide = useOpenSide()
  return function open() {
    openSide?.(`signed-up:${competitionId}`, (close) => (
      <SignedUpSide competitionId={competitionId} onClose={close} />
    ))
  }
}

function SignedUpSide({
  competitionId,
  onClose,
}: {
  competitionId: CompetitionId
  onClose: () => void
}) {
  const competition = useCompetition(competitionId)
  if (competition?.groupId === undefined) return null
  return <SignedUp competition={competition} groupId={competition.groupId} onClose={onClose} />
}

/**
 * Each pick is saved at once; someone on a team leaves it on the board first.
 * Whoever does not run the championship sees the list.
 */
function SignedUp({
  competition,
  groupId,
  onClose,
}: {
  competition: Competition
  groupId: GroupId
  onClose: () => void
}) {
  const intl = useIntl()
  const players = usePlayers()
  const manages = useManages(competition) && competition.status !== 'finished'
  const rostered = new Set(competition.teams.flatMap(teamRoster))
  const waiting = competitionPlayers(competition).filter((id) => !rostered.has(id))
  return (
    <SideView
      title={intl.formatMessage({ id: 'championship.signUp.title' })}
      kicker={competition.name}
      onClose={onClose}
      testId="championship-sign-up-side"
      column
    >
      <p className="mb-3 text-sm text-text-muted">
        <FormattedMessage id="championship.signUp.description" values={{ count: rostered.size }} />
      </p>
      {manages ? (
        <PlayersField
          groupId={groupId}
          players={waiting}
          taken={rostered}
          hintId="championship.signUp.hint"
          onChange={(next) => {
            const now = new Set(next)
            const before = new Set(waiting)
            const add = next.filter((id) => !before.has(id))
            const remove = waiting.filter((id) => !now.has(id))
            void changeCompetitionPlayers({
              competitionId: competition.id,
              add,
              remove,
            })
          }}
        />
      ) : waiting.length === 0 ? (
        <EmptyState title={intl.formatMessage({ id: 'championship.signUp.none' })} />
      ) : (
        <ul className="divide-y divide-border">
          {waiting.flatMap((id) => {
            const player = players.get(id)
            return player ? [<PlayerRow key={id} player={player} />] : []
          })}
        </ul>
      )}
    </SideView>
  )
}
