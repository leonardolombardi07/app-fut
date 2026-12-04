import { maxBoardTeams, type BoardTeam, type Bonds, type TeamSetup } from '@repo/domain'
import { useMemo, useState } from 'react'
import { useIntl } from 'react-intl'
import { newTeamId } from '@/lib/data'
import { type Squad } from '../use-squad'
import { suggestTeams, type Friendship } from './suggest-teams'

/**
 * The teams a board shows and how they would be made automatically. With no
 * teams saved and `suggest` on, it shows a suggestion, stored by "use these"
 * or by its first change. A wrapper calls it before the hooks that need the
 * teams shown (who a column can add), then hands the result to `BoardEditor`.
 */
export function useBoardTeams({
  saved,
  squad,
  bonds,
  setups,
  suggest,
}: {
  saved: BoardTeam[]
  squad: Squad
  bonds: Bonds
  /** The ways the teams may be made: a day's choices, or a championship's one. */
  setups: readonly TeamSetup[]
  /** Whether an empty board shows a suggestion: an organizer's, on a day still to play. */
  suggest: boolean
}) {
  const intl = useIntl()
  const [friendship, setFriendship] = useState<Friendship>('mixed')
  const [variant, setVariant] = useState(0)
  const [setupKind, setSetupKind] = useState<TeamSetup['kind']>('bench')
  /* Ids for suggested teams, so they are the same team from render to render. */
  const [teamIds] = useState(() => Array.from({ length: maxBoardTeams }, () => newTeamId()))
  const setup = setups.find((option) => option.kind === setupKind) ?? setups[0]

  const suggesting = suggest && saved.length === 0
  const suggestion = useMemo(
    () =>
      suggesting && setup
        ? suggestTeams({ intl, squad, bonds, setup, friendship, variant, teamIds, current: [] })
        : undefined,
    [suggesting, setup, intl, squad, bonds, friendship, variant, teamIds],
  )
  const teams: BoardTeam[] = suggestion ?? saved

  /** Another option than the last, made from the teams there are. */
  function generate(): BoardTeam[] | undefined {
    if (!setup) return undefined
    /* Every press is another option, not the same answer again. */
    const nextVariant = variant + 1
    setVariant(nextVariant)
    return suggestTeams({
      intl,
      squad,
      bonds,
      setup,
      friendship,
      variant: nextVariant,
      /* Ids no team has: deleting and adding must not bring one back twice. */
      teamIds: Array.from({ length: maxBoardTeams }, () => newTeamId()),
      current: teams,
    })
  }

  return {
    teams,
    /** A suggestion is showing that nothing stored yet. */
    unsaved: suggestion !== undefined && suggestion.length > 0,
    suggesting,
    setups,
    setup,
    setSetupKind,
    friendship,
    setFriendship,
    generate,
  }
}

export type BoardTeams = ReturnType<typeof useBoardTeams>
