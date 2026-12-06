import {
  maxBoardTeams,
  mayAddTeams,
  registrationOpen,
  type GroupId,
  type TeamSetup,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { FieldHelp } from '@/components/ui/field'
import { useNow } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { BoardEditor } from '../../../-shared/team-editor/board-editor'
import { useBoardTeams } from '../../../-shared/team-editor/use-board-teams'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { pageHead } from '@/lib/head'
import { useChampionshipTeams } from './-shared/use-championship-teams'
import { useChampionshipAdding } from './-index/adding'
import { useOpenSignedUp } from './-index/signed-up-side'
import { TeamNamesProvider } from '../../../-shared/team-names'

export const Route = createFileRoute('/app/campeonatos/$competitionId/times/')({
  head: () => pageHead({ title: 'meta.competition.teams.title' }),
  component: TeamsScreen,
})

function TeamsScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="teams" fill>
      {(championship, manages) =>
        championship.competition.groupId === undefined ? null : (
          <Teams
            championship={championship}
            manages={manages}
            groupId={championship.competition.groupId}
          />
        )
      }
    </ChampionshipScreen>
  )
}

/**
 * A championship's teams on the pelada's board, Quadro and Campo, with the
 * people signed up waiting first. Moving someone never changes a game
 * already played: each game kept who played when it started.
 */
function Teams({
  championship,
  manages,
  groupId,
}: {
  championship: Championship
  manages: boolean
  groupId: GroupId
}) {
  const intl = useIntl()
  const at = useNow()
  const data = useChampionshipTeams(championship, groupId, manages)
  const { competition, squad, editable } = data
  const openSignedUp = useOpenSignedUp(competition.id)

  /*
   * Made automatically, the signed-up are shared among the teams there are,
   * at the championship's size: a championship's teams are set by its format,
   * and a new player joins one only while registration is open. Once a game
   * is played, rosters change one move at a time, never all at once.
   */
  const count = data.teams.length
  const generates =
    editable &&
    registrationOpen(competition, at) &&
    !championship.matches.some((match) => championship.played(match)) &&
    count >= 2 &&
    count <= maxBoardTeams
  const setups = useMemo(
    (): TeamSetup[] =>
      generates && squad.pool.length >= 4
        ? [
            {
              kind: 'bench',
              teamCount: count,
              size: competition.playersPerTeam,
              bench: Math.max(0, squad.pool.length - count * competition.playersPerTeam),
              waiting: 0,
            },
          ]
        : [],
    [generates, squad.pool.length, count, competition.playersPerTeam],
  )
  const board = useBoardTeams({
    saved: data.teams,
    squad,
    bonds: data.bonds,
    setups,
    suggest: false,
  })
  const adding = useChampionshipAdding(data, board.teams, (edit) => void data.commit(edit))

  return (
    <div className="flex flex-col gap-3 md:flex-1">
      <h2 className="sr-only">
        <FormattedMessage id="championship.area.teams" />
      </h2>
      <TeamNamesProvider place={{ kind: 'competition', competition, board: board.teams }}>
        <BoardEditor
          place={data.place}
          groupId={groupId}
          board={board}
          squad={squad}
          bonds={data.bonds}
          insights={data.insights}
          playersPerTeam={competition.playersPerTeam}
          editable={editable}
          commit={data.commit}
          mayAddTeams={mayAddTeams(competition, {
            firstStageComplete: championship.view.stages[0]?.complete ?? false,
            now: at,
          })}
          generates={generates}
          generateAbout={
            <p className="text-sm text-text-muted">
              <FormattedMessage
                id="championship.teams.generate.about"
                values={{ count, size: competition.playersPerTeam }}
              />
            </p>
          }
          adding={adding}
          onParticipants={openSignedUp}
          ties={{ view: data.can('ties.view'), edit: data.can('ties.edit') }}
          checksGone={false}
          emptyText={{ title: 'championship.teams.few', hint: 'championship.teams.few.hint' }}
          waitingOrderLabel="board.waiting.order.signedUp"
          fill
          floatingActions
          help={
            editable ? (
              /* The "?" has a negative margin of its own, for a label's line: here it stands alone. */
              <span className="inline-flex size-9 items-center justify-center">
                <FieldHelp
                  label={intl.formatMessage({ id: 'championship.area.teams' })}
                  help={intl.formatMessage({ id: 'championship.teams.hint' })}
                />
              </span>
            ) : undefined
          }
        />
      </TeamNamesProvider>
    </div>
  )
}
