import { rowAt } from './address'
import { type Competition } from './competition'
import { type ResourceName, type Row } from './contract'
import { type Player } from './player'
import { type Venue } from './venue'

/*
 * What a visitor without a session may read: one championship, named by its
 * id or its address, and only what its public page shows. Everything else
 * reads as empty, so the page's code needs no second path. The one whitelist
 * for every way in: the visitor's lists and the public named queries
 * (`queries.ts`) are both made of `publicRows` and nothing else.
 *
 * A group's championship is public only once its organizer publishes it,
 * by giving it an address (`setCompetitionAddress`), not by being created:
 * until then, and again once the address is taken away, no way in finds it,
 * not its id nor an address it had (the owner, 2026-12-11). An open
 * championship belongs to no group and is public from the start.
 */

/** The only resources a visitor's read may bring anything from. */
export const publicResources = [
  'competitions',
  'series',
  'matches',
  'matchEvents',
  'rulings',
  'venues',
  'players',
] as const satisfies readonly ResourceName[]

export type PublicResource = (typeof publicResources)[number]

/** Reads a resource without what was deleted. */
export type Visible = <Name extends ResourceName>(name: Name) => Row<Name>[]

export function isPublicResource(name: string): name is PublicResource {
  return (publicResources as readonly string[]).includes(name)
}

/** Whether a championship's page is public: an open one always, a group's once published. */
export function isPublished(competition: Pick<Competition, 'groupId' | 'slug'>): boolean {
  return competition.groupId === undefined || competition.slug !== undefined
}

/**
 * The published championship an id, its address or an address it had names,
 * if it is in sight. The id first, so an address that is another
 * championship's id never wins over it.
 */
export function competitionAt(visible: Visible, address: string): Competition | undefined {
  const found = rowAt(visible('competitions'), address)?.row
  return found !== undefined && isPublished(found) ? found : undefined
}

/** Every text anywhere inside `value`. */
function texts(value: unknown, found: Set<string>): void {
  if (typeof value === 'string') found.add(value)
  else if (Array.isArray(value)) for (const item of value) texts(item, found)
  else if (typeof value === 'object' && value !== null) {
    for (const inner of Object.values(value)) texts(inner, found)
  }
}

/** A venue as a stranger may see it: where it is, never who runs it or what it charges. */
function publicVenue(venue: Venue): Venue {
  const rest = { ...venue }
  /* Who added a place is not a stranger's to know. */
  delete rest.addedBy
  return { ...rest, contact: {}, staff: [], rates: [], claim: { kind: 'unclaimed' } }
}

/**
 * A player as a stranger may see them: a name, and nothing to reach them by.
 * No picture, contact, code, age or anything else: no Person is named and
 * their age band is `withheld`, so nothing tells whether they have an account
 * or their age (a profile is offered to claim only inside its group). Whoever wants to bring them into a group finds them by
 * person search (`reachOf`), which reads the stored row, never this one.
 */
function publicPlayer(player: Player): Player {
  return {
    id: player.id,
    firstName: player.firstName,
    ...(player.lastName === undefined ? {} : { lastName: player.lastName }),
    ...(player.nickname === undefined ? {} : { nickname: player.nickname }),
    ageBand: 'withheld',
  }
}

/** The rows of `resource` a visitor to this championship's page gets. */
export function publicRows(visible: Visible, address: string, resource: PublicResource): unknown[] {
  const competition = competitionAt(visible, address)
  if (!competition) return []
  if (resource === 'competitions') return [competition]
  const matches = visible('matches').filter(
    (row) => row.context.kind === 'competition' && row.context.competitionId === competition.id,
  )
  if (resource === 'matches') return matches
  const matchIds = new Set<string>(matches.map((row) => row.id))
  const events = visible('matchEvents').filter((row) => matchIds.has(row.matchId))
  if (resource === 'matchEvents') return events
  const rulings = visible('rulings').filter((row) => row.competitionId === competition.id)
  if (resource === 'rulings') return rulings
  /* Whatever the championship, its games and its rulings name, and nothing else. */
  const named = new Set<string>()
  /* Not its addresses: chosen freely, one could spell another row's id and name it. */
  const unaddressed = { ...competition }
  delete unaddressed.slug
  delete unaddressed.formerSlugs
  texts([unaddressed, matches, events, rulings], named)
  if (resource === 'series') return visible('series').filter((row) => named.has(row.id))
  if (resource === 'venues') {
    return visible('venues')
      .filter((row) => named.has(row.id))
      .map(publicVenue)
  }
  return visible('players')
    .filter((row) => named.has(row.id))
    .map(publicPlayer)
}
