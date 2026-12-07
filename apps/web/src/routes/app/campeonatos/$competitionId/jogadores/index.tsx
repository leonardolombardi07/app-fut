import {
  CompetitionId,
  GroupId,
  teamRoster,
  type Competition,
  type PlayerId,
  type ReviewAbout,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import {
  useCompetition,
  useGroupInsights,
  useGroups,
  useMemberships,
  usePlayers,
  useStanding,
  useViewer,
} from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { pageHead } from '@/lib/head'
import { useTeamName } from '@/lib/team-label'
import { Numbers } from '../../../-shared/players/numbers'
import { Players } from '../../../-shared/players/players'
import {
  type PeopleSection,
  type PlayersMember,
  type PlayersPerson,
  type PlayersPlace,
  type PlayersRouting,
} from '../../../-shared/players/scope'
import { ScopedPlayersSearch, type PlayersAddress } from '../../../-shared/players/search'
import { useAboutHistory, useTableReview } from '../../../-shared/reviews/eligibility'
import { useCompetitionStats } from '../../../-shared/stats/use-subject-stats'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { Discipline } from './-index/discipline'
import { Scorers } from './-index/scorers'

export const Route = createFileRoute('/app/campeonatos/$competitionId/jogadores/')({
  head: () => pageHead({ title: 'meta.competition.players.title' }),
  validateSearch: ScopedPlayersSearch,
  component: PlayersScreen,
})

/** An open championship has no group: nobody matches. */
const noGroup = GroupId.parse('none')

function PlayersScreen() {
  const { competitionId } = Route.useParams()
  const viewer = useViewer()
  const competition = useCompetition(CompetitionId.parse(competitionId))
  const inGroup = useMemberships(competition?.groupId ?? noGroup).some(
    (row) => row.playerId === viewer.playerId,
  )
  /*
   * The hub's Jogadores tab opens Elenco for the group's people and the
   * numbers for anyone else (`championship-hub.tsx`): the area named here is
   * the one its tab marks as open.
   */
  return (
    <ChampionshipScreen competitionId={competitionId} area={inGroup ? 'players' : 'stats'}>
      {(championship, manages) => (
        <ChampionshipPlayers championship={championship} manages={manages} />
      )}
    </ChampionshipScreen>
  )
}

/*
 * The group's Jogadores, scoped to one championship (C16.19): everyone on
 * its teams and what its games made of them, under the same tabs. The
 * group's people see the attribute table; anyone else (an open championship
 * has no group) sees names by team and numbers, never how the group rates
 * its people. Its scorers and discipline are content of its Rankings.
 */
function ChampionshipPlayers({
  championship,
  manages,
}: {
  championship: Championship
  manages: boolean
}) {
  const { groupId } = championship.competition
  return groupId === undefined ? (
    <Scoped championship={championship} manages={manages} member={undefined} />
  ) : (
    <InGroup championship={championship} manages={manages} groupId={groupId} />
  )
}

function InGroup({
  championship,
  manages,
  groupId,
}: {
  championship: Championship
  manages: boolean
  groupId: GroupId
}) {
  const viewer = useViewer()
  const { standing } = useStanding(groupId, viewer.playerId)
  return standing === 'outsider' ? (
    <Scoped championship={championship} manages={manages} member={undefined} />
  ) : (
    <Member championship={championship} manages={manages} groupId={groupId} />
  )
}

function Member({
  championship,
  manages,
  groupId,
}: {
  championship: Championship
  manages: boolean
  groupId: GroupId
}) {
  const viewer = useViewer()
  const { standing, can } = useStanding(groupId, viewer.playerId)
  const insights = useGroupInsights(groupId)
  const memberships = useMemberships(groupId)
  const competitionId = championship.competition.id
  /* Reviews from here are about this championship, unless the reviewer says otherwise. */
  const about = useMemo<ReviewAbout>(
    () => ({ kind: 'competition', competitionId }),
    [competitionId],
  )
  const history = useAboutHistory(groupId, insights)
  const review = useTableReview(groupId, insights, about, history)
  const member = useMemo(
    (): PlayersMember | undefined =>
      standing === 'outsider'
        ? undefined
        : { groupId, insights, standing, can, memberships, review },
    [groupId, insights, standing, can, memberships, review],
  )
  return <Scoped championship={championship} manages={manages} member={member} />
}

function Scoped({
  championship,
  manages,
  member,
}: {
  championship: Championship
  manages: boolean
  member: PlayersMember | undefined
}) {
  const intl = useIntl()
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  const teamName = useTeamName()
  const players = usePlayers()
  const { competition } = championship
  const group = useGroups().find((row) => row.id === competition.groupId)
  const { stats, input } = useCompetitionStats(
    competition,
    championship.matches,
    championship.events,
  )
  /* The days the games span, for the calendar and the bars. */
  const range = useMemo(() => {
    const dated = stats.days.flatMap((day) => (day.startsAt === null ? [] : [day.startsAt]))
    const first = dated[0]
    const last = dated.at(-1)
    return first === undefined || last === undefined
      ? undefined
      : { from: new Date(first), to: new Date(last) }
  }, [stats.days])
  const { people, sections, among } = usePeople(competition, member, teamName, players)

  const place: PlayersPlace = {
    scope: 'competition',
    group,
    ownerName: group?.name ?? competition.name,
    path: `/app/campeonatos/${competition.id}/jogadores`,
    member,
    memberships: member?.memberships ?? [],
    people,
    sections,
    tiesAmong: among,
    noPeople: <EmptyState title={intl.formatMessage({ id: 'competition.players.empty' })} />,
  }
  function onSearch(next: Partial<PlayersAddress>): void {
    void navigate({
      search: (previous) => ({ ...previous, ...next }),
      replace: true,
      resetScroll: false,
    })
  }
  const routing: PlayersRouting = { search, onSearch }
  const played = stats.totals.matches > 0 || stats.totals.goals > 0 || stats.players.size > 0

  return (
    <Players
      place={place}
      routing={routing}
      numbers={({ tab, items }) => (
        <Numbers
          place={place}
          routing={routing}
          tab={tab}
          items={items}
          data={{ stats, input, range, oneDay: false }}
          label={competition.name}
          blank={
            played ? undefined : (
              <EmptyState
                title={intl.formatMessage({ id: 'embedded.stats.competition.empty' })}
                description={intl.formatMessage({ id: 'embedded.stats.competition.emptyHint' })}
              />
            )
          }
          teamSize={competition.playersPerTeam}
          overallHint="stats.overall.pelada"
          extras={{
            rankingsLead: <Scorers championship={championship} />,
            rankingsTail: <Discipline championship={championship} manages={manages} />,
          }}
        />
      )}
    />
  )
}

/**
 * Everyone on a team of the championship, once each, with their membership
 * for the group's people; and for anyone else, the same people by team.
 */
function usePeople(
  competition: Competition,
  member: PlayersMember | undefined,
  teamName: ReturnType<typeof useTeamName>,
  players: ReturnType<typeof usePlayers>,
): {
  people: readonly PlayersPerson[]
  sections: readonly PeopleSection[]
  among: ReadonlySet<PlayerId>
} {
  const { teams } = competition
  const memberships = member?.memberships
  return useMemo(() => {
    const byPlayer = new Map((memberships ?? []).map((row) => [row.playerId, row]))
    function personOf(id: PlayerId): PlayersPerson[] {
      const player = players.get(id)
      return player ? [{ player, membership: byPlayer.get(id) }] : []
    }
    const ids = new Set<PlayerId>(teams.flatMap(teamRoster))
    return {
      people: [...ids].flatMap(personOf),
      sections: teams.map((team) => ({
        key: team.id,
        title: teamName(team),
        people: teamRoster(team).flatMap(personOf),
      })),
      among: ids,
    }
  }, [teams, players, memberships, teamName])
}
