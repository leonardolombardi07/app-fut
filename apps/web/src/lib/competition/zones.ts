import { zonesOf, type Competition, type StageId } from '@repo/domain'
import { useCallback } from 'react'
import { useIntl } from 'react-intl'
import { useCompetitions, useSeriesList } from '@/lib/data'
import { type Zone } from './standings-table'

type SeriesPlace = Competition['series']

/**
 * Both in the same season of the same series, or both outside any. At module
 * scope because React Compiler cannot yet lower `?.` inside `&&` in a hook.
 */
function sameSeason(a: SeriesPlace, b: SeriesPlace): boolean {
  return a?.seriesId === b?.seriesId && a?.season === b?.season
}

/**
 * Where the places of a table lead, as the table shows them: the stage that
 * takes them ("1 to 4: Mata-mata"), or going up or down a division. Read from
 * the domain's `zonesOf`; only the words are added here.
 */
export function useZonesFor(competition: Competition): (stageId: StageId) => Zone[] {
  const intl = useIntl()
  const seriesList = useSeriesList()
  const competitions = useCompetitions()
  return useCallback(
    (stageId: StageId) => {
      const place = competition.series
      const series = seriesList.find((row) => row.id === place?.seriesId)
      const divisions = competitions.filter((row) => sameSeason(row.series, place)).length
      const context =
        series && place
          ? { movement: series.movement, divisions, teams: competition.teams.length }
          : undefined
      return zonesOf(competition, stageId, context).map((zone) => {
        const label =
          zone.kind === 'promotion'
            ? intl.formatMessage({ id: 'zone.promotion' })
            : zone.kind === 'relegation'
              ? intl.formatMessage({ id: 'zone.relegation' })
              : (competition.stages.find((stage) => stage.id === zone.stageId)?.name ?? '')
        return { from: zone.from, to: zone.to, tone: zone.tone, label }
      })
    },
    [competition, competitions, intl, seriesList],
  )
}
