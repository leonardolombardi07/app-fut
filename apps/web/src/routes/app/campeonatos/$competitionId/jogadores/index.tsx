import {
  competitionPlayers,
  type GroupId,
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
  coreSubject,
  cupSubject,
  useAskGroupFormAndBonds,
  useGroupForm,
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
import { championshipAbout, useLinkedReview } from '../../../-shared/reviews/eligibility'
import { useCompetitionStats } from '../../../-shared/stats/use-subject-stats'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { Discipline } from './-index/discipline'
import { Scorers } from './-index/scorers'

export const Route = createFileRoute('/app/campeonatos/$competitionId/jogadores/')({
  head: () => pageHead({ title: 'meta.competition.players.title' }),
  validateSearch: ScopedPlayersSearch,
  component: PlayersScreen,
})

function PlayersScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="players">
      {(championship, manages) => (
        <ChampionshipPlayers championship={championship} manages={manages} />
      )}
    </ChampionshipScreen>
  )
}

/**
 * Anyone outside the group sees names by team and numbers, never how the
 * group rates its people.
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
  /* Both asked at once: the form, then the bonds the review gate reads, wait for one round trip. */
  useAskGroupFormAndBonds(groupId)
  const viewer = useViewer()
  const { standing, can } = useStanding(groupId, viewer.playerId)
  /* The players' numbers: the group's served form, read once here and passed down. */
  const insights = useGroupForm(groupId)
  const memberships = useMemberships(groupId)
  const competitionId = championship.competition.id
  /* Reviews from here are about this championship, unless the reviewer says otherwise. */
  const about = useMemo<ReviewAbout>(
    () => ({ kind: 'competition', competitionId }),
    [competitionId],
  )
  const known = useMemo(() => championshipAbout(championship), [championship])
  const review = useLinkedReview(groupId, about, known)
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
  const players = usePlayers([
    cupSubject(championship.competition.id),
    ...(championship.competition.groupId === undefined
      ? []
      : [coreSubject(championship.competition.groupId)]),
  ])
  const { competition } = championship
  const group = useGroups().find((row) => row.id === competition.groupId)
  const { stats, input } = useCompetitionStats(
    competition,
    championship.matches,
    championship.events,
  )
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
    subjects: [
      cupSubject(competition.id),
      ...(competition.groupId === undefined ? [] : [coreSubject(competition.groupId)]),
    ],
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
          data={{ stats, days: { kind: 'input', input }, range, oneDay: false }}
          label={competition.name}
          blank={
            played ? undefined : (
              <EmptyState
                title={intl.formatMessage({ id: 'stats.empty.title' })}
                description={intl.formatMessage({ id: 'stats.empty.hint' })}
              />
            )
          }
          teamSize={competition.playersPerTeam}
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
 * Who plays it: everyone signed up, on a team or not (`competitionPlayers`),
 * never the rosters alone, or a new championship would list nobody. The
 * sections are its teams, then whoever still waits for one, as on its board.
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
  const intl = useIntl()
  const { teams } = competition
  const signedUp = competition.players
  const memberships = member?.memberships
  return useMemo(() => {
    const byPlayer = new Map((memberships ?? []).map((row) => [row.playerId, row]))
    function personOf(id: PlayerId): PlayersPerson[] {
      const player = players.get(id)
      return player ? [{ player, membership: byPlayer.get(id) }] : []
    }
    const ids = competitionPlayers(
      signedUp === undefined ? { teams } : { players: signedUp, teams },
    )
    const rostered = new Set(teams.flatMap(teamRoster))
    const waiting = ids.filter((id) => !rostered.has(id))
    return {
      people: ids.flatMap(personOf),
      sections: [
        ...teams.map((team) => ({
          key: team.id,
          title: teamName(team),
          people: teamRoster(team).flatMap(personOf),
        })),
        ...(waiting.length === 0
          ? []
          : [
              {
                key: 'waiting',
                title: intl.formatMessage({ id: 'championship.signUp.title' }),
                people: waiting.flatMap(personOf),
              },
            ]),
      ],
      among: new Set(ids),
    }
  }, [teams, signedUp, players, memberships, teamName, intl])
}
