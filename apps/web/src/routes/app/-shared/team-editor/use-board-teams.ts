import { maxBoardTeams, type BoardTeam, type Bonds, type TeamSetup } from '@repo/domain'
import { useMemo, useState } from 'react'
import { useIntl } from 'react-intl'
import { newTeamId } from '@/lib/data'
import { type Squad } from '../use-squad'
import { balanceWeightsOf, useGenerateWeights } from './generate-weights'
import { suggestTeams } from './suggest-teams'

/**
 * With no teams saved and `suggest` on, it shows a suggestion, stored by "use
 * these" or by its first change. A wrapper calls it before the hooks that
 * need the teams shown (who a column can add).
 */
export function useBoardTeams({
  saved,
  squad,
  bonds,
  setups,
  suggest,
  ties = false,
}: {
  saved: BoardTeam[]
  squad: Squad
  bonds: Bonds
  setups: readonly TeamSetup[]
  /** Whether an empty board shows a suggestion. */
  suggest: boolean
  /** Whether the viewer sees ties: without, affinities weigh nothing in that suggestion. */
  ties?: boolean
}) {
  const intl = useIntl()
  const [weights, setWeights] = useGenerateWeights()
  const [variant, setVariant] = useState(0)
  const [setupKind, setSetupKind] = useState<TeamSetup['kind']>('bench')
  /* Ids for suggested teams, so they are the same team from render to render. */
  const [teamIds] = useState(() => Array.from({ length: maxBoardTeams }, () => newTeamId()))
  const setup = setups.find((option) => option.kind === setupKind) ?? setups[0]

  const suggesting = suggest && saved.length === 0
  const suggestion = useMemo(
    () =>
      suggesting && setup
        ? suggestTeams({
            intl,
            squad,
            bonds,
            setup,
            weights: balanceWeightsOf(weights, ties),
            variant,
            teamIds,
            current: [],
          })
        : undefined,
    [suggesting, setup, intl, squad, bonds, weights, ties, variant, teamIds],
  )
  const teams: BoardTeam[] = suggestion ?? saved

  /**
   * Another option than the last, made from the teams there are. `ties`:
   * whether the one asking sees ties, so affinities may count.
   */
  function generate(ties: boolean): BoardTeam[] | undefined {
    if (!setup) return undefined
    const nextVariant = variant + 1
    setVariant(nextVariant)
    return suggestTeams({
      intl,
      squad,
      bonds,
      setup,
      weights: balanceWeightsOf(weights, ties),
      variant: nextVariant,
      /* Ids no team has: deleting and adding must not bring one back twice. */
      teamIds: Array.from({ length: maxBoardTeams }, () => newTeamId()),
      current: teams,
    })
  }

  return {
    teams,
    unsaved: suggestion !== undefined && suggestion.length > 0,
    suggesting,
    setups,
    setup,
    setSetupKind,
    weights,
    setWeights,
    generate,
  }
}

export type BoardTeams = ReturnType<typeof useBoardTeams>
