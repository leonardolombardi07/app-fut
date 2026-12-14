import { competitionPlayers, teamRoster, type Competition, type CompetitionId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import {
  changeCompetitionPlayers,
  coreSubject,
  cupSubject,
  useCompetition,
  usePlayers,
} from '@/lib/data'
import { useTeamName } from '@/lib/team-label'
import { useOpenSide } from '../../../-shared/player-peek'
import { PlayerRow } from '../../../-shared/player-row'
import { Section } from '../../../-shared/screen'
import { SideView } from '../../../-shared/side-view'
import { PlayersField } from '../../-shared/entrants'
import { useManages } from './championship-hub'

/*
 * Who plays a championship, in the side panel: from the header, its teams'
 * rosters and whoever waits for a team; from the Times board, only those who
 * wait (the board shows the rosters). Each kind under one key; it reads the
 * championship itself, so nothing it shows comes from the opener.
 */

/** Whoever waits for a team. Does nothing outside the signed-in shell. */
export function useOpenSignedUp(competitionId: CompetitionId): () => void {
  const openSide = useOpenSide()
  return function open() {
    openSide?.(`signed-up:${competitionId}`, (close) => (
      <PlayersSide competitionId={competitionId} rosters={false} onClose={close} />
    ))
  }
}

/** Everyone who plays it, as the pelada's list of who comes. `undefined` outside the shell. */
export function useOpenPlayers(competitionId: CompetitionId): (() => void) | undefined {
  const openSide = useOpenSide()
  if (openSide === undefined) return undefined
  const open = openSide
  return function openPlayers() {
    open(`players:${competitionId}`, (close) => (
      <PlayersSide competitionId={competitionId} rosters onClose={close} />
    ))
  }
}

function PlayersSide({
  competitionId,
  rosters,
  onClose,
}: {
  competitionId: CompetitionId
  rosters: boolean
  onClose: () => void
}) {
  const competition = useCompetition(competitionId)
  if (competition === undefined) return null
  return <Players competition={competition} rosters={rosters} onClose={onClose} />
}

/**
 * Each pick is saved at once; someone on a team leaves it on the board first.
 * Whoever does not run the championship, or one with no group to pick from,
 * sees the list.
 */
function Players({
  competition,
  rosters,
  onClose,
}: {
  competition: Competition
  rosters: boolean
  onClose: () => void
}) {
  const intl = useIntl()
  const players = usePlayers([
    cupSubject(competition.id),
    ...(competition.groupId === undefined ? [] : [coreSubject(competition.groupId)]),
  ])
  const teamName = useTeamName()
  const manages = useManages(competition) && competition.status !== 'finished'
  const rostered = new Set(competition.teams.flatMap(teamRoster))
  const waiting = competitionPlayers(competition).filter((id) => !rostered.has(id))
  const { groupId } = competition
  const teams = rosters ? competition.teams.filter((team) => teamRoster(team).length > 0) : []
  const nobody = teams.length === 0 && waiting.length === 0

  const waitingList =
    manages && groupId !== undefined ? (
      <PlayersField
        groupId={groupId}
        players={waiting}
        taken={rostered}
        hintId="championship.signUp.hint"
        onChange={(next) => {
          const now = new Set(next)
          const before = new Set(waiting)
          void changeCompetitionPlayers({
            competitionId: competition.id,
            add: next.filter((id) => !before.has(id)),
            remove: waiting.filter((id) => !now.has(id)),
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
    )

  if (!rosters) {
    return (
      <SideView
        title={intl.formatMessage({ id: 'championship.signUp.title' })}
        kicker={competition.name}
        onClose={onClose}
        testId="championship-sign-up-side"
        column
      >
        <p className="mb-3 text-sm text-text-muted">
          <FormattedMessage
            id="championship.signUp.description"
            values={{ count: rostered.size }}
          />
        </p>
        <div className="@container">{waitingList}</div>
      </SideView>
    )
  }

  return (
    <SideView
      title={intl.formatMessage({ id: 'championship.players.title' })}
      kicker={competition.name}
      onClose={onClose}
      testId="championship-players-side"
      column
      footer={
        <Link
          to="/app/campeonatos/$competitionId/jogadores"
          params={{ competitionId: competition.id }}
          data-testid="championship-players-area"
          className={buttonClass({ variant: 'secondary', fullWidth: true })}
          onClick={onClose}
        >
          <FormattedMessage id="championship.players.area" />
        </Link>
      }
    >
      <div className="@container flex flex-col gap-6">
        {nobody && !(manages && groupId !== undefined) ? (
          <EmptyState title={intl.formatMessage({ id: 'championship.players.none' })} />
        ) : null}
        {teams.map((team) => (
          <Section key={team.id} title={teamName(team)}>
            <ul className="divide-y divide-border">
              {teamRoster(team).flatMap((id) => {
                const player = players.get(id)
                return player ? [<PlayerRow key={id} player={player} />] : []
              })}
            </ul>
          </Section>
        ))}
        {/* An organizer signs people up here, so the section stays for them when empty. */}
        {waiting.length > 0 || (manages && groupId !== undefined) ? (
          <Section title={intl.formatMessage({ id: 'championship.signUp.title' })}>
            {waitingList}
          </Section>
        ) : null}
      </div>
    </SideView>
  )
}
