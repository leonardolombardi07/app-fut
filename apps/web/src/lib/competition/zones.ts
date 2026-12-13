import { zonesOf, type Competition, type Series, type StageId } from '@repo/domain'
import { useCallback } from 'react'
import { useIntl } from 'react-intl'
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
 * Read from the domain's `zonesOf`; only the words are added here.
 * `season`: the league's championships the caller has (`useSeriesCompetitions`,
 * or a public page's answer), so the divisions of this one's season are
 * counted; `series`, the league it plays in (if any), for its movement.
 */
export function useZonesFor(
  competition: Competition,
  season: readonly Competition[],
  series: Series | undefined,
): (stageId: StageId) => Zone[] {
  const intl = useIntl()
  const competitions = season
  return useCallback(
    (stageId: StageId) => {
      const place = competition.series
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
    [competition, competitions, intl, series],
  )
}
