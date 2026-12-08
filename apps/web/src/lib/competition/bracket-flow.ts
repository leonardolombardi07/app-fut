import {
  roundNameOf,
  type BracketPlan,
  type BracketStage,
  type Entry,
  type EntrySlot,
  type SideSource,
  type Stage,
  type TeamId,
  type TieRef,
} from '@repo/domain'
import { useIntl } from 'react-intl'
import { roundText } from './round-name'

/*
 * The words for how a championship flows: where a stage's teams come from and
 * where each tie's winner and loser go. The shapes come from the domain
 * (`entrySlotsOf`, `bracketPlanOf`, `stageDestinations`); this only names them.
 */

/** "A" for the first group, as everywhere. */
function letter(group: number): string {
  return String.fromCharCode(65 + group)
}

/** Names the places an entry takes from an earlier stage: "1º e 2º de cada grupo de Grupos". */
export function useEntryText(stages: readonly Stage[]): (entry: Entry) => string {
  const intl = useIntl()
  function stageName(id: string): string {
    return stages.find((stage) => stage.id === id)?.name ?? ''
  }
  return function entryText(entry) {
    switch (entry.kind) {
      case 'registered':
        return intl.formatMessage({ id: 'phase.from.registered' })
      case 'table':
        return entry.from === entry.to
          ? intl.formatMessage(
              { id: 'phase.from.tablePlace' },
              { place: entry.from, stage: stageName(entry.stageId) },
            )
          : intl.formatMessage(
              { id: 'phase.from.table' },
              { from: entry.from, to: entry.to, stage: stageName(entry.stageId) },
            )
      case 'groupPlaces':
        return intl.formatMessage(
          { id: 'phase.from.groupPlaces' },
          {
            places: intl.formatList(
              [...entry.places]
                .sort((a, b) => a - b)
                .map((place) => intl.formatMessage({ id: 'phase.from.place' }, { place })),
              { type: 'conjunction' },
            ),
            stage: stageName(entry.stageId),
          },
        )
      case 'bestOfPlace':
        return intl.formatMessage(
          { id: 'phase.from.bestOfPlace' },
          { count: entry.count, place: entry.place, stage: stageName(entry.stageId) },
        )
      case 'winners':
        return intl.formatMessage({ id: 'phase.from.winners' }, { stage: stageName(entry.stageId) })
    }
  }
}

export type BracketFlow = {
  /** Who fills a side nobody is known in yet: "1º do Grupo A", "Vencedor: Semifinal 1". */
  side: (source: SideSource) => string
  /** A tie by name: "Quartas de final 2", "Final". */
  tie: (ref: TieRef) => string
  /** A round's heading, under its part of the bracket: "Semifinal". */
  round: (ref: TieRef) => string
}

/** The names of a bracket's ties and of where each side comes from. */
export function useBracketFlow({
  stage,
  plan,
  teams,
  stages,
  teamName,
}: {
  stage: BracketStage
  plan: BracketPlan
  /** How many teams the bracket is drawn for. */
  teams: number
  /** Every stage of the championship, to name the ones a place comes from. */
  stages: readonly Stage[]
  teamName: (teamId: TeamId) => string
}): BracketFlow {
  const intl = useIntl()
  function stageName(id: string): string {
    return stages.find((row) => row.id === id)?.name ?? ''
  }
  function nameOf(ref: TieRef) {
    return roundNameOf(stage, teams, {
      round: ref.round,
      tie: ref.index,
      bracket: ref.part === 'knockout' ? undefined : ref.part,
    })
  }
  function tie(ref: TieRef): string {
    const round = roundText(intl, nameOf(ref))
    const ties = plan.parts.find((part) => part.part === ref.part)?.rounds[ref.round - 1] ?? []
    const regular = ties.filter((row) => !row.third)
    const own = ties.find((row) => row.index === ref.index && row.round === ref.round)
    return own?.third === true || regular.length <= 1
      ? round
      : intl.formatMessage({ id: 'bracket.tie' }, { round, number: ref.index + 1 })
  }
  function slot(entry: EntrySlot): string {
    switch (entry.kind) {
      case 'registered':
        return teamName(entry.teamId)
      case 'place':
        return intl.formatMessage(
          { id: 'bracket.from.place' },
          { place: entry.place, stage: stageName(entry.stageId) },
        )
      case 'groupPlace':
        return intl.formatMessage(
          { id: 'bracket.from.groupPlace' },
          { place: entry.place, letter: letter(entry.group) },
        )
      case 'bestOfPlace':
        return intl.formatMessage(
          { id: 'bracket.from.bestOfPlace' },
          { rank: entry.rank, place: entry.place },
        )
      case 'winner':
        return intl.formatMessage(
          { id: 'bracket.from.stageWinner' },
          { number: entry.tie + 1, stage: stageName(entry.stageId) },
        )
    }
  }
  return {
    tie,
    round: (ref) => roundText(intl, nameOf(ref), { inPart: true }),
    side: (source) => {
      switch (source.kind) {
        case 'entry':
          return slot(source.slot)
        case 'winner':
          return intl.formatMessage({ id: 'bracket.from.winner' }, { tie: tie(source.of) })
        case 'loser':
          return intl.formatMessage({ id: 'bracket.from.loser' }, { tie: tie(source.of) })
        case 'bye':
          return intl.formatMessage({ id: 'bracket.nobody' })
      }
    },
  }
}
