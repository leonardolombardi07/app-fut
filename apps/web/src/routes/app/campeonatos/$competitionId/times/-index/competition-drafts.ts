import {
  competitionDraftProblem,
  emptyLineup,
  teamRoster,
  maxCompetitionTeams,
  mayAddTeams,
  type BoardTeam,
  type DraftUseProblem,
  type TeamSetup,
} from '@repo/domain'
import { useMemo } from 'react'
import { useIntl, type IntlShape } from 'react-intl'
import { competitionTeams, editCompetitionTeams, useNow } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { competitionTeamNameById } from '@/lib/team-label'
import { type DraftBoard, type DraftUse } from '../../../../-shared/team-editor/drafts/draft-editor'
import { type ChampionshipTeams } from '../-shared/use-championship-teams'

/**
 * A championship's drafts, as the shared draft board takes them: the
 * championship's board, and using a draft through `editCompetitionTeams`.
 * Games already played never change, since each kept who played when it
 * started; a draft is refused only for what the championship itself would
 * refuse (`competitionDraftProblem`), and the banner says which.
 */
export function useCompetitionDrafts(
  championship: Championship,
  data: ChampionshipTeams,
  onParticipants: () => void,
): { board: DraftBoard; use: DraftUse } {
  const intl = useIntl()
  const now = useNow()
  const { competition, squad } = data
  const state = {
    firstStageComplete: championship.view.stages[0]?.complete ?? false,
    now,
  }
  /*
   * A sketch is made freely, at the championship's size and with as many
   * teams as it has: whether it can be used is said on its banner.
   */
  const count = Math.max(2, data.teams.length)
  const setups = useMemo(
    (): TeamSetup[] =>
      squad.pool.length >= 4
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
    [squad.pool.length, count, competition.playersPerTeam],
  )
  const played = championship.matches.some((match) => championship.played(match))
  const stays = useMemo(() => new Set(data.teams.flatMap(teamRoster)), [data.teams])
  /* A blank sketch keeps the championship's teams, empty: the same teams, so it can be used. */
  const blank = useMemo(
    () =>
      data.teams.map((team) => ({
        ...team,
        lineup: emptyLineup(competition.playersPerTeam),
        cardOrder: [],
      })),
    [data.teams, competition.playersPerTeam],
  )

  /** What using these teams would do beyond the rosters: games kept, teams leaving. */
  function notes(teams: readonly BoardTeam[]): string[] {
    const kept = new Set(teams.map((team) => team.id))
    const leaving = data.teams.filter((team) => !kept.has(team.id))
    return [
      ...(played ? [intl.formatMessage({ id: 'drafts.championship.use.played' })] : []),
      ...(leaving.length > 0
        ? [
            intl.formatMessage(
              { id: 'drafts.championship.use.leaving' },
              {
                count: leaving.length,
                names: intl.formatList(
                  leaving.map((team) => competitionTeamNameById(intl, competition, team.id)),
                  { type: 'conjunction' },
                ),
              },
            ),
          ]
        : []),
    ]
  }

  function blockedBy(teams: readonly BoardTeam[]): string | undefined {
    const problem = competitionDraftProblem(teams, {
      competition,
      matches: championship.matches,
      played: championship.played,
      rulings: championship.rulings,
      firstStageComplete: state.firstStageComplete,
      now,
    })
    return problem === undefined ? undefined : problemText(intl, competition, problem)
  }

  return {
    board: {
      context: { kind: 'competition', competitionId: competition.id },
      place: data.place,
      groupId: data.groupId,
      squad,
      bonds: data.bonds,
      insights: data.insights,
      playersPerTeam: competition.playersPerTeam,
      stays,
      /* As on the championship's board: a roster keeps whoever left the group. */
      checksGone: false,
      blank,
      mayAddTeams: mayAddTeams(competition, state),
      setups,
      generateAbout: intl.formatMessage(
        { id: 'championship.teams.generate.about' },
        { count, size: competition.playersPerTeam },
      ),
      ties: { view: data.can('ties.view'), edit: data.can('ties.edit') },
      onParticipants,
      emptyText: { title: 'championship.teams.few', hint: 'championship.teams.few.hint' },
      waitingOrderLabel: 'board.waiting.order.signedUp',
      names: (teams) => ({ kind: 'competition', competition, board: teams }),
    },
    use: {
      current: data.teams,
      blockedBy,
      notes,
      apply: (teams: BoardTeam[]) =>
        editCompetitionTeams({
          competitionId: competition.id,
          before: competitionTeams(competition.id),
          after: teams,
        }),
    },
  }
}

/** Why a draft cannot become the championship's teams, in words. */
function problemText(
  intl: IntlShape,
  competition: ChampionshipTeams['competition'],
  problem: DraftUseProblem,
): string {
  switch (problem.kind) {
    case 'stays':
      return intl.formatMessage(
        { id: 'drafts.blocked.stays' },
        {
          count: problem.teamIds.length,
          names: intl.formatList(
            problem.teamIds.map((id) => competitionTeamNameById(intl, competition, id)),
            { type: 'conjunction' },
          ),
        },
      )
    case 'noNewTeams':
      return intl.formatMessage({ id: 'drafts.blocked.noNewTeams' })
    case 'size':
      return intl.formatMessage({ id: 'drafts.blocked.size' }, { size: competition.playersPerTeam })
    case 'tooManyTeams':
      return intl.formatMessage({ id: 'drafts.blocked.tooManyTeams' }, { max: maxCompetitionTeams })
    case 'closed':
      return intl.formatMessage({ id: 'drafts.blocked.closed' })
    case 'tooManyPlayers':
      return intl.formatMessage({ id: 'drafts.blocked.tooManyPlayers' })
    case 'duplicateTeam':
    case 'duplicatePlayer':
      return intl.formatMessage({ id: 'drafts.blocked.duplicate' })
  }
}
