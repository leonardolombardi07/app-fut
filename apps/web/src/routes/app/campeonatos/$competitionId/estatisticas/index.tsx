import { GroupId } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { useGroups, useMemberships, usePlayers, useViewer } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { absoluteUrl } from '@/lib/share'
import { ScopedStats } from '../../../-shared/stats/scoped-stats'
import { ScopedStatsTab } from '../../../-shared/stats/scoped-stats-tab'
import { YouSearch } from '../../../-shared/stats/you-search'
import { youSubjectParam } from '../../../-shared/stats/you-picker'
import { youViewParam } from '../../../-shared/stats/you-view'
import { useCompetitionStats } from '../../../-shared/stats/use-subject-stats'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { pageHead } from '@/lib/head'

const Search = YouSearch.extend({ aba: ScopedStatsTab.optional().catch(undefined) })

export const Route = createFileRoute('/app/campeonatos/$competitionId/estatisticas/')({
  head: () => pageHead({ title: 'meta.competition.stats.title' }),
  validateSearch: Search,
  component: StatsScreen,
})

function StatsScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="stats">
      {(championship) => <Stats championship={championship} />}
    </ChampionshipScreen>
  )
}

/** An open championship has no group: nobody matches. */
const noGroup = GroupId.parse('none')

/**
 * The championship's statistics: the group's statistics screen narrowed to
 * its games. Scorers and discipline keep their own areas; this one is the
 * rest (records, highlights, rankings and the full table).
 */
function Stats({ championship }: { championship: Championship }) {
  const intl = useIntl()
  const navigate = Route.useNavigate()
  const { aba, ver, jogador } = Route.useSearch()
  const { competition } = championship
  const viewer = useViewer()
  const players = usePlayers()
  const group = useGroups().find((row) => row.id === competition.groupId)
  const groupMemberships = useMemberships(competition.groupId ?? noGroup)
  /* How the group files its people is for its people: others see the championship only. */
  const inGroup = groupMemberships.some((row) => row.playerId === viewer.playerId)
  const memberships = inGroup ? groupMemberships : []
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

  return (
    <ScopedStats
      stats={stats}
      input={input}
      you={{
        view: ver ?? 'resumo',
        onViewChange: (next) => {
          void navigate({
            search: (previous) => ({ ...previous, ver: youViewParam(next) }),
            replace: true,
            resetScroll: false,
          })
        },
        player: jogador,
        onPlayerChange: (next) => {
          void navigate({
            search: (previous) => ({
              ...previous,
              jogador: youSubjectParam(next, viewer.playerId),
            }),
            replace: true,
            resetScroll: false,
          })
        },
      }}
      players={players}
      memberships={memberships}
      viewerId={viewer.playerId}
      teamSize={competition.playersPerTeam}
      range={range}
      tab={aba ?? 'geral'}
      onTabChange={(next) => {
        void navigate({
          search: (previous) => ({
            ...previous,
            aba: next === 'geral' ? undefined : next,
            ver: next === 'voce' ? previous.ver : undefined,
            jogador: next === 'voce' ? previous.jogador : undefined,
          }),
          replace: true,
          resetScroll: false,
        })
      }}
      origin={{
        groupName: group?.name ?? competition.name,
        periodLabel: competition.name,
        url: absoluteUrl(`/app/campeonatos/${competition.id}/estatisticas`),
      }}
      empty={
        <EmptyState
          title={intl.formatMessage({ id: 'embedded.stats.competition.empty' })}
          description={intl.formatMessage({ id: 'embedded.stats.competition.emptyHint' })}
        />
      }
    />
  )
}
