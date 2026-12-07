import { CompetitionId, currentPhase, phasesOf } from '@repo/domain'
import { useMemo, type ReactNode } from 'react'
import { useCompetition } from '@/lib/data'
import { useChampionship, type Championship } from '@/lib/competition/use-championship'
import { NotFound } from '../../../-shared/not-found'
import { ChampionshipHub, useManages, type ChampionshipArea } from './championship-hub'
import { TeamNamesProvider } from '../../../-shared/team-names'
import { TeamLinksStanding } from './team-link'

/**
 * One area of a championship: the frame, and the championship computed once
 * for everything in it.
 */
export function ChampionshipScreen({
  competitionId,
  area,
  fill = false,
  deep = false,
  children,
}: {
  /** As the URL has it: the layout route parsed it already. */
  competitionId: string
  area: ChampionshipArea
  fill?: boolean
  /** A page under an area (a game): its back arrow returns to the area, not out of the championship. */
  deep?: boolean
  children: (championship: Championship, manages: boolean) => ReactNode
}) {
  const competition = useCompetition(CompetitionId.parse(competitionId))
  if (!competition) return <NotFound />
  return (
    <Loaded competition={competition} area={area} fill={fill} deep={deep}>
      {children}
    </Loaded>
  )
}

function Loaded({
  competition,
  area,
  fill,
  deep,
  children,
}: {
  competition: NonNullable<ReturnType<typeof useCompetition>>
  area: ChampionshipArea
  fill: boolean
  deep: boolean
  children: (championship: Championship, manages: boolean) => ReactNode
}) {
  const championship = useChampionship(competition)
  const manages = useManages(competition)
  const { view, matches } = championship
  /* The standings tab opens the phase being played, whichever its view. */
  const standings = useMemo(() => currentPhase(phasesOf(view, matches))?.shape, [view, matches])
  const hub = (
    <ChampionshipHub
      competition={competition}
      area={area}
      standings={standings}
      fill={fill}
      deep={deep}
    >
      {children(championship, manages)}
    </ChampionshipHub>
  )
  return (
    <TeamNamesProvider place={{ kind: 'competition', competition }}>
      {competition.groupId === undefined ? (
        hub
      ) : (
        <TeamLinksStanding groupId={competition.groupId}>{hub}</TeamLinksStanding>
      )}
    </TeamNamesProvider>
  )
}
