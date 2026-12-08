import { type ChampionshipView, type KnockoutTie, type MatchId } from '@repo/domain'

export function tiesOf(view: Pick<ChampionshipView, 'stages'>): KnockoutTie[] {
  return view.stages.flatMap((state) => [
    ...state.bracket.flat(),
    ...state.lower.flat(),
    ...state.grandFinal,
  ])
}

export function tieOf(
  view: Pick<ChampionshipView, 'stages'>,
  matchId: MatchId,
): KnockoutTie | undefined {
  return tiesOf(view).find((tie) => tie.legs.some((leg) => leg?.id === matchId))
}

/** Only when the game is the tie's last leg. */
export function tieSettledBy(
  view: Pick<ChampionshipView, 'stages'>,
  matchId: MatchId,
): KnockoutTie | undefined {
  const tie = tieOf(view, matchId)
  return tie?.legs.at(-1)?.id === matchId ? tie : undefined
}

/** Each tie by the game that settles it: one pass, not one per row. */
export function settledTies(
  view: Pick<ChampionshipView, 'stages'>,
): ReadonlyMap<MatchId, KnockoutTie> {
  const byLast = new Map<MatchId, KnockoutTie>()
  for (const tie of tiesOf(view)) {
    const last = tie.legs.at(-1)
    if (last) byLast.set(last.id, tie)
  }
  return byLast
}
