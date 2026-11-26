import {
  Kit,
  arrangeLineup,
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
  type TeamSheet,
} from '@repo/domain'
import { type IntlShape } from 'react-intl'
import { type Squad } from '../../../../-shared/use-squad'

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

/** The first bib nobody is wearing. */
export function freeKit(teams: readonly Pick<TeamSheet, 'kit'>[]): Kit | undefined {
  return Kit.options.find((kit) => !teams.some((team) => team.kit === kit))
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
  /** Teams that exist keep their names and bibs. */
  current: readonly BoardTeam[]
}): BoardTeam[] {
  const { squad, setup, current, intl } = input
  if (squad.pool.length < 4) return []
  const count = Math.min(setup.teamCount, Kit.options.length)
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
    const kit = before?.kit ?? freeKit([...current, ...teams]) ?? freeKit(teams)
    if (id === undefined || kit === undefined) return
    const lineup = arrangeLineup(
      balanced.playerIds.flatMap((playerId) => squad.byId.get(playerId) ?? []),
      setup.size,
      before?.lineup.formation,
    )
    teams.push({
      id,
      kit,
      name: before?.name ?? intl.formatMessage({ id: `kit.${kit}` }),
      lineup,
      order: index,
      cardOrder: squadOf(lineup),
    })
  })
  return teams
}
