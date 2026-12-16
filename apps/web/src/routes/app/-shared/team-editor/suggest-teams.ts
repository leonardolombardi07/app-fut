import {
  maxBoardTeams,
  arrangeLineup,
  defaultFormation,
  defaultFormationOf,
  formationsAtDefault,
  resizeTeam,
  balanceTeams,
  bondOf,
  closenessOf,
  squadOf,
  type BalanceWeights,
  type BalancerInput,
  type BoardTeam,
  type Bonds,
  type PlayerId,
  type TeamId,
  type TeamSetup,
} from '@repo/domain'
import { type IntlShape } from 'react-intl'
import { newTeamLook } from '../team-board/team-actions'
import { type Squad } from '../use-squad'

/**
 * Points of average difference one very close pair is worth at the middle of
 * the affinity slider, which multiplies it.
 */
const closeFriends = 1.5

/** Pairs kept apart always; pairs who get on, preferred as much as `affinity` says. */
export function balanceRules(
  bonds: Bonds,
  poolIds: readonly PlayerId[],
  affinity: number,
): Pick<BalancerInput, 'keepApart' | 'prefer'> {
  const keepApart: [PlayerId, PlayerId][] = []
  const prefer: { pair: [PlayerId, PlayerId]; weight: number }[] = []
  poolIds.forEach((a, index) => {
    for (const b of poolIds.slice(index + 1)) {
      const bond = bondOf(bonds, a, b)
      if (bond.tie === 'apart') keepApart.push([a, b])
      else if (affinity > 0) {
        const closeness = closenessOf(bond)
        if (closeness > 0) prefer.push({ pair: [a, b], weight: closeness * closeFriends })
      }
    }
  })
  return { keepApart, prefer }
}

export function suggestTeams(input: {
  intl: IntlShape
  squad: Squad
  bonds: Bonds
  setup: TeamSetup
  weights: BalanceWeights
  variant: number
  /** Ids to wear, in order, so the same teams keep their identity across suggestions. */
  teamIds: readonly TeamId[]
  /** Teams that exist keep their names and colours. */
  current: readonly BoardTeam[]
}): BoardTeam[] {
  const { squad, setup, current, intl } = input
  if (squad.pool.length < 4) return []
  const count = Math.min(setup.teamCount, maxBoardTeams)
  /* A team that exists is taken to the size first: kept per size, it brings that size's formations. */
  const atSize = current.map((team) => resizeTeam(team, setup.size))
  /* Each team is fitted to the formation it will line up in. */
  const lineupShapes = Array.from({ length: count }, (_, index) => {
    const before = atSize[index]
    return before ? defaultFormationOf(before) : defaultFormation(setup.size)
  })
  const result = balanceTeams({
    players: squad.pool,
    teamCount: count,
    variant: input.variant,
    formations: lineupShapes,
    weights: input.weights,
    ...(setup.kind === 'rotation' ? { teamSize: setup.size } : {}),
    ...balanceRules(input.bonds, squad.poolIds, input.weights.affinity),
  })
  const teams: BoardTeam[] = []
  const unused = input.teamIds.filter((id) => !current.some((team) => team.id === id))
  result.teams.forEach((balanced, index) => {
    const before = current[index]
    const id = before?.id ?? unused[index]
    if (id === undefined) return
    const look = newTeamLook(intl, [...current, ...teams])
    const name = before ? before.name : look.name
    const colours = before ? before.colours : look.colours
    const lineup = arrangeLineup(
      balanced.playerIds.flatMap((playerId) => squad.byId.get(playerId) ?? []),
      setup.size,
      lineupShapes[index],
    )
    /* A fresh arrangement lines up in the team's default formation; the others are kept. */
    const sized = atSize[index]
    const formations =
      sized?.lineup.slots.length === lineup.slots.length ? formationsAtDefault(sized) : undefined
    teams.push({
      id,
      ...(name === undefined ? {} : { name }),
      ...(colours === undefined ? {} : { colours }),
      ...(before?.avatar === undefined ? {} : { avatar: before.avatar }),
      lineup,
      order: index,
      cardOrder: squadOf(lineup),
      ...(formations === undefined ? {} : { formations }),
    })
  })
  return teams
}
