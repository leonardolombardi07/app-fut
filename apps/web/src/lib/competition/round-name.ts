import {
  roundNameOf,
  type ChampionshipView,
  type KnockoutRoundKey,
  type Match,
  type RoundName,
  type StageState,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { type IntlShape } from 'react-intl'

const knockoutKeys = {
  final: 'bracket.round.final',
  semifinal: 'bracket.round.semi',
  quarterfinal: 'bracket.round.quarter',
  roundOf16: 'bracket.round.sixteen',
  roundOf32: 'bracket.round.thirtyTwo',
} as const satisfies Record<KnockoutRoundKey, MessageKey>

/**
 * A round's name as people read it: "Final", "Quartas de final", "Rodada 3".
 * `inPart`: shown under its part of a double elimination already, so the
 * upper bracket's rounds leave out "Chave principal".
 */
export function roundText(
  intl: IntlShape,
  name: RoundName,
  options: { inPart?: boolean } = {},
): string {
  switch (name.kind) {
    case 'round':
      return intl.formatMessage({ id: 'competition.round' }, { round: name.round })
    case 'knockout':
      return intl.formatMessage({ id: knockoutKeys[name.key] })
    case 'third':
      return intl.formatMessage({ id: 'bracket.round.third' })
    case 'playoff':
      return name.rounds === 1
        ? intl.formatMessage({ id: 'bracket.round.playoff' })
        : intl.formatMessage({ id: 'bracket.round.playoffRound' }, { round: name.round })
    case 'upper': {
      if (options.inPart === true) {
        return name.key === undefined
          ? intl.formatMessage({ id: 'bracket.round.number' }, { round: name.round })
          : intl.formatMessage({ id: knockoutKeys[name.key] })
      }
      return name.key === undefined
        ? intl.formatMessage({ id: 'bracket.upper.roundNumber' }, { round: name.round })
        : intl.formatMessage(
            { id: 'bracket.upper.round' },
            { round: intl.formatMessage({ id: knockoutKeys[name.key] }) },
          )
    }
    case 'lower':
      return intl.formatMessage({ id: 'bracket.lower.round' }, { round: name.round })
    case 'grandFinal':
      return intl.formatMessage({
        id: name.replay ? 'bracket.grandFinal.reset' : 'bracket.grandFinal',
      })
  }
}

/** How many teams a stage has, for naming its rounds: none known yet counts as none. */
export function stageTeams(state: StageState | undefined): number {
  return state?.entrants?.length ?? 0
}

/** The name of a championship game's round, from the stage it is in. */
export function gameRoundName(view: ChampionshipView, match: Match): RoundName | undefined {
  if (match.context.kind !== 'competition') return undefined
  const { stageId, round, tie, bracket } = match.context
  const state = view.stages.find((row) => row.stage.id === stageId)
  if (state === undefined) return { kind: 'round', round }
  return roundNameOf(state.stage, stageTeams(state), { round, tie, bracket })
}

/** A championship game's round as people read it. */
export function gameRoundText(
  intl: IntlShape,
  view: ChampionshipView,
  match: Match,
): string | undefined {
  const name = gameRoundName(view, match)
  return name === undefined ? undefined : roundText(intl, name)
}

/** A key that tells rounds apart where their names differ: the third-place game from the final. */
export function roundKey(name: RoundName | undefined, round: number): string {
  if (name === undefined) return String(round)
  switch (name.kind) {
    case 'third':
      return `${String(round)}-third`
    case 'lower':
      return `lower-${String(round)}`
    case 'grandFinal':
      return `final-${String(round)}`
    case 'round':
    case 'knockout':
    case 'playoff':
    case 'upper':
      return String(round)
  }
}
