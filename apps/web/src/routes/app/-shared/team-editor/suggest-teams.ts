import {
  maxBoardTeams,
  arrangeLineup,
  defaultFormationOf,
  formationsAtDefault,
  balanceTeams,
  bondOf,
  closenessOf,
  squadOf,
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

/** How much friendship may cost in balance. The organizer's call. */
export const friendships = ['balance', 'mixed', 'friends'] as const
export type Friendship = (typeof friendships)[number]

/** Points of average difference that one very close pair is worth. */
const friendshipWeight: Record<Friendship, number> = { balance: 0, mixed: 1.5, friends: 10 }

/** What the organizer's ties and the chosen friendship mean to the balancer. */
export function balanceRules(
  bonds: Bonds,
  poolIds: readonly PlayerId[],
  friendship: Friendship,
): Pick<BalancerInput, 'keepApart' | 'prefer'> {
  const keepApart: [PlayerId, PlayerId][] = []
  const prefer: { pair: [PlayerId, PlayerId]; weight: number }[] = []
  const weight = friendshipWeight[friendship]
  poolIds.forEach((a, index) => {
    for (const b of poolIds.slice(index + 1)) {
      const bond = bondOf(bonds, a, b)
      if (bond.tie === 'apart') keepApart.push([a, b])
      else if (weight > 0) {
        const closeness = closenessOf(bond)
        if (closeness > 0) prefer.push({ pair: [a, b], weight: closeness * weight })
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
  friendship: Friendship
  variant: number
  /** Ids to wear, in order, so the same teams keep their identity across suggestions. */
  teamIds: readonly TeamId[]
  /** Teams that exist keep their names and colours. */
  current: readonly BoardTeam[]
}): BoardTeam[] {
  const { squad, setup, current, intl } = input
  if (squad.pool.length < 4) return []
  const count = Math.min(setup.teamCount, maxBoardTeams)
  const result = balanceTeams({
    players: squad.pool,
    teamCount: count,
    variant: input.variant,
    ...(setup.kind === 'rotation' ? { teamSize: setup.size } : {}),
    ...balanceRules(input.bonds, squad.poolIds, input.friendship),
  })
  const teams: BoardTeam[] = []
  const unused = input.teamIds.filter((id) => !current.some((team) => team.id === id))
  result.teams.forEach((balanced, index) => {
    const before = current[index]
    const id = before?.id ?? unused[index]
    if (id === undefined) return
    const look = newTeamLook(intl, [...current, ...teams])
    /* A team kept keeps its name, or its lack of one. */
    const name = before ? before.name : look.name
    const colours = before ? before.colours : look.colours
    const lineup = arrangeLineup(
      balanced.playerIds.flatMap((playerId) => squad.byId.get(playerId) ?? []),
      setup.size,
      before ? defaultFormationOf(before) : undefined,
    )
    /* A fresh arrangement lines up in the team's default formation; the others are kept. */
    const formations =
      before?.lineup.slots.length === lineup.slots.length ? formationsAtDefault(before) : undefined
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
